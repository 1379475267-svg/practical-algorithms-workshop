import {ensure, label, list, record, whole} from '../common/check.ts'
import {csvText, MAX_FILE} from '../common/csv.ts'
import { LIMITS, audit, optimize, restock, validateOrder } from './engine.ts'
import type {Result,Order,Offcut} from './engine.ts'
import {importOrder} from './io.ts'

/** A posting is an explicit user operation, separate from the simulated plan. */
export type Receipt={source:string; id:string; planned:number; measured:number}
export type Entry={batch:number; title:string; material:string; turnover?:boolean; fresh:number; price:number; spent:Offcut[]; receipts:Receipt[]; inventory:Offcut[]}
export type Job={order:Order; ledger:Entry[]; posted:boolean}
export const freshJob=(order:Order):Job=>({order,ledger:[],posted:false})

export function propose(o:Order,s:Result,batch:number):Receipt[]{
  const newLots=restock(o,s,batch).slice(s.untouched.length)
  return s.bars.filter(b=>b.reuse).map((b,i)=>({
    source:b.id, id:newLots[i].id, planned:b.tail, measured:b.tail
  }))
}

export function post(job:Job,s:Result,rows:Receipt[]):Job{
  ensure(!job.posted,'本单已登记，请勿重复入库')
  ensure(job.ledger.length<100,'单个文件最多登记 100 批，请导出并新建任务')
  const o=job.order, batch=job.ledger.length+1
  audit(o,s)
  const proposed=propose(o,s,batch)
  ensure(rows.length===proposed.length,'待入库条数有误')
  const receipts=rows.map((r,i)=>{
    const item=proposed[i]
    const measured=whole(r.measured,0,o.raw,'实测长度')
    // Larger differences need review, not automatic inventory inflation.
    ensure(measured<=item.planned,'实测超过计划尾长，请复核材料、零件和锯缝后重新排料')
    return {...item,measured}
  })
  const inventory=[...s.untouched,...receipts.filter(r=>r.measured>=o.keep).map(r=>({id:r.id,mm:r.measured}))]
  const entry={batch,title:o.title,material:o.material,...(o.turnover?{turnover:true}:{}),fresh:s.fresh,price:o.price,receipts,inventory,
    spent:s.bars.filter(b=>b.old).map(b=>({id:b.id,mm:b.mm}))}
  const next={order:o,posted:true,ledger:[...job.ledger,entry]}
  ensure(new TextEncoder().encode(JSON.stringify({version:'stock/2',...next})).length<=MAX_FILE,
    '此次登记将超过任务文件容量，请先导出现有台账，再用本单需求和库存新建任务')
  return next
}

export function undo(job:Job):Job{
  ensure(job.posted && job.ledger.length,'仅可撤销尚未转到下一单的登记')
  return {...job,ledger:job.ledger.slice(0,-1),posted:false}
}
export const inventory=(job:Job)=>job.posted?job.ledger.at(-1)!.inventory:job.order.offcuts
export const startNext=(job:Job):Order=>({...job.order,title:'下料单 '+(job.ledger.length+1),
  parts:[{name:'新零件',mm:500,count:1}],offcuts:inventory(job)})

function readEntry(obj:unknown,index:number):Entry{
  const e=record(obj,'历史登记')
  const lots=(x:unknown)=>list(x,0,LIMITS.offcuts,'余料').map(v=>{
    const a=record(v,'余料')
    return {id:label(a.id,'编号',20),mm:whole(a.mm,1,LIMITS.maxMM,'余长')}
  })
  const receipts=list(e.receipts,0,LIMITS.offcuts,'入库').map(v=>{
    const a=record(v,'入库记录')
    const planned=whole(a.planned,1,LIMITS.maxMM,'计划长度')
    return {source:label(a.source,'来源',20),id:label(a.id,'编号',20),planned,measured:whole(a.measured,0,planned,'实测长度')}
  })
  ensure(e.turnover===undefined||typeof e.turnover==='boolean','登记记录中的周转模式有误')
  return {title:label(e.title,'任务名',28),material:label(e.material,'规格',28),batch:whole(e.batch,index+1,index+1,'批次'),...(e.turnover?{turnover:true}:{}),
    price:whole(e.price,0,100000000,'单价'),fresh:whole(e.fresh,0,LIMITS.count,'新料数'),spent:lots(e.spent),inventory:lots(e.inventory),receipts}
}

export function readJob(text:string,o:Order):Job{
  const open=()=>{
    const order=importOrder(text,o)
    optimize(order,0)
    return freshJob(order)
  }
  if(!text.trimStart().startsWith('{'))return open()
  let raw:unknown
  try{raw=JSON.parse(text)}catch{throw new Error('JSON 格式有误')}
  const v=record(raw)
  if(v.version==='stock/1')return open()
  ensure(v.version==='stock/2','请选择余尺导出的任务文件')
  const order=validateOrder(v.order)
  // A valid shape may still be uncuttable after kerf and trim. Keep such files out of UI state.
  optimize(order,0)
  const ledger=list(v.ledger,0,100,'登记记录').map(readEntry)
  ensure(typeof v.posted==='boolean','缺少登记状态')
  if(v.posted){
    const last=ledger.at(-1)
    ensure(last && last.title===order.title && last.material===order.material,'本单与末次登记信息不匹配')
    ensure(!!last.turnover===!!order.turnover,'本单与末次登记的优化方式不匹配')
    validateOrder({...order,offcuts:last.inventory})
    const inputs=new Map(order.offcuts.map(b=>[b.id,b.mm]))
    for(const b of last.spent){ensure(inputs.get(b.id)===b.mm,'出库记录与用料不符');inputs.delete(b.id)}
    for(const b of last.receipts)if(b.measured>=order.keep){
      ensure(!inputs.has(b.id),'入库编号与已有库存重复');inputs.set(b.id,b.measured)
    }
    ensure(inputs.size===last.inventory.length && last.inventory.every(b=>inputs.get(b.id)===b.mm),'登记后的库存不守恒')
    const planned=optimize(order).best
    const used=planned.bars.filter(b=>b.old)
    const expected=propose(order,planned,last.batch)
    ensure(last.fresh===planned.fresh&&last.price===order.price&&used.length===last.spent.length&&
      used.every(b=>last.spent.some(v=>v.id===b.id&&v.mm===b.mm)),'末次出库或新料记录与本单排料结果不符')
    ensure(last.receipts.length===expected.length&&expected.every((v,i)=>{
      const r=last.receipts[i]
      return r.source===v.source&&r.id===v.id&&r.planned===v.planned
    }),'末次留用记录与本单排料结果不符')
  }
  return {order,ledger,posted:v.posted}
}

export function historyCSV(ledger:Entry[]){
  const rows:(string|number)[][]=[['批次','任务名','材料规格','优化方式','类型','编号或来源','计划毫米','实测毫米','入库编号','购入根数','单根元']]
  for(const e of ledger){
    const header=[e.batch,e.title,e.material,e.turnover?'连续周转':'单笔节料']
    rows.push([...header,'新料','','','','',e.fresh,e.price/100])
    for(const b of e.spent) rows.push([...header,'出库',b.id,b.mm,'','','',''])
    for(const r of e.receipts) {
      const stored=e.inventory.some(b=>b.id===r.id)
      rows.push([...header,stored?'留用':'未留用',r.source,r.planned,r.measured,stored?r.id:'','',''])
    }
  }
  return csvText(rows)
}
