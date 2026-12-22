import { ensure, label, list, record, sum, tupleCompare, whole } from '../common/check.ts'
import { patternPlan } from './patterns.ts'

/** Millimetres only. One profile and one new-bar size per work order. */
export type Item = {name: string, mm: number, count: number}
export type Offcut = {id: string, mm: number}
export type Order = {
  title:string; material:string; raw:number; price:number; trim:number; kerf:number;
  keep:number; flush:boolean; parts:Item[]; offcuts:Offcut[]; turnover?:boolean
}
export type Stick = {id:string; old:boolean; mm:number; load:number; pieces:number[]}
export type Layout = Stick & {tail:number; cuts:number; reuse:boolean; trim:number; dust:number}
export type Result = {
  bars: Layout[]; fresh: number; loss: number; cuts:number; kept:number; length:number;
  product:number; key:number[]; untouched:Offcut[]; sawLoss:number; trimLoss:number; scrap:number;excess:number
}
export type Report = {best:Result; greedy:Result; noReuse:Result | null; nodes:number; proven:boolean; bound:number; method:'pattern'|'branch'}

export const LIMITS = {parts:25, count:180, offcuts:96, maxMM:100000, defaultNodes:180000}

export function validateOrder(input: unknown): Order {
  const obj = record(input,'任务')
  const raw = whole(obj.raw, 10, LIMITS.maxMM, '原料长度')
  const kerf = whole(obj.kerf, 0, Math.min(100,raw-1), '锯缝')
  const trim = whole(obj.trim, 0, raw-1, '每根修边总量')
  const keep = whole(obj.keep, 1, raw, '留用下限')
  const price = whole(obj.price, 0, 100000000, '整根单价（分）')
  ensure(typeof obj.flush==='boolean','请检查端面设置')
  ensure(obj.turnover===undefined||typeof obj.turnover==='boolean','请检查周转模式')
  const offcuts = list(obj.offcuts,0,LIMITS.offcuts,'现有余料').map(x=>{
    const b=record(x,'余料')
    return {id:label(b.id,'余料编号',20),mm:whole(b.mm,1,raw,'余料长度')}
  })
  ensure(new Set(offcuts.map(b=>b.id)).size===offcuts.length,'每根余料需使用唯一编号')
  const parts = list(obj.parts,1,LIMITS.parts,'零件规格').map(x=>{
    const p=record(x,'零件')
    return {name:label(p.name,'零件名称',20),mm:whole(p.mm,1,raw,'零件净长'),count:whole(p.count,1,LIMITS.count,'零件数量')}
  })
  ensure(sum(parts.map(p=>p.count))<=LIMITS.count, '单次最多排 ' + LIMITS.count + ' 件，请拆成多个任务')
  ensure(new Set(parts.map(p=>p.name)).size===parts.length,'零件名称需要唯一，相同零件请合并数量')
  return {title:label(obj.title,'任务名',28),material:label(obj.material,'材料规格',28),raw,kerf,trim,keep,
    price,flush:obj.flush,parts,offcuts,...(obj.turnover?{turnover:true}:{})}
}

export const pieceCount = (o:Order) => sum(o.parts.map(p=>p.count))
export const usable = (o:Order, mm:number) => mm-o.trim
export const bonus = (o:Order) => o.flush ? o.kerf : 0
export function remaining(o:Order,b:Stick) {return usable(o,b.mm)-b.load}
export function fits(o:Order,mm:number,load:number) {
  const spare=usable(o,mm)-load
  return spare >= 0 || (o.flush && spare===-o.kerf)
}
const openBar = (mm:number,id:string,old:boolean):Stick=>({mm,id,old,load:0,pieces:[]})
function layout(o:Order,b:Stick):Layout {
  // If the last part reaches a usable factory end, its final cut can be omitted.
  const exactEnd=o.flush && remaining(o,b)===-o.kerf
  const cuts=b.pieces.length-Number(exactEnd)
  const tail=exactEnd ? 0 : remaining(o,b)
  return {...b,pieces:b.pieces.slice(),cuts,tail,reuse:tail>=o.keep,trim:o.trim,dust:cuts*o.kerf}
}
function summarize(o:Order, work:Stick[]):Result {
  const bars=work.filter(b=>b.pieces.length).map(b=>layout(o,b))
  const untouched=work.filter(b=>b.old && b.pieces.length===0).map(b=>({id:b.id,mm:b.mm}))
  const fresh=bars.filter(b=>!b.old).length
  const length=sum(bars.map(b=>b.mm))
  const product=sum(o.parts.map(p=>p.mm*p.count))
  const cuts=sum(bars.map(b=>b.cuts))
  const kept=sum(bars.filter(b=>b.reuse).map(b=>b.tail))
  const sawLoss=cuts*o.kerf
  const trimLoss=o.trim*bars.length
  const scrap=sum(bars.filter(b=>!b.reuse).map(b=>b.tail))
  const loss=sawLoss+trimLoss+scrap
  const longest=Math.max(0,...untouched.map(b=>b.mm),...bars.filter(b=>b.reuse).map(b=>b.tail))
  // After minimizing purchases, favor end stock usable above the retention threshold.
  // Credit applies to new tails and uncut original stock equally. No future order is consulted.
  const excess=sum(untouched.map(b=>Math.max(0,b.mm-o.keep)))+sum(bars.map(b=>Math.max(0,b.tail-o.keep)))
  return {bars,fresh,loss,kept,cuts,length,product,untouched,sawLoss,trimLoss,scrap,excess,
    key:[fresh,...(o.turnover?[excess?-excess:0]:[]),loss,bars.length,-longest]}
}

/** A conservative volume bound. Extra end credit on *every* bar only increases capacity. */
function purchaseBound(o:Order, needed:number, free:number) {
  return Math.max(0, Math.ceil((needed-free)/(usable(o,o.raw)+bonus(o))))
}

export function optimize(input: Order, maxNodes=LIMITS.defaultNodes, allowPatterns=true): Report {
  const o=validateOrder(input)
  whole(maxNodes, 0, 2000000, '搜索节点数')
  const weight=o.parts.map(p=>p.mm+o.kerf)
  const items=o.parts.flatMap((p,i)=>Array<number>(p.count).fill(i)).sort((a,b)=>weight[b]-weight[a] || a-b)
  const suffix=Array<number>(items.length+1).fill(0)
  for(let i=items.length-1;i>=0;i--) suffix[i]=suffix[i+1]+weight[items[i]]
  const scraps=o.offcuts.slice().sort((a,b)=>a.mm-b.mm).map(b=>openBar(b.mm,b.id,true))
  const emptyCapacity=(b:Stick)=>Math.max(0,remaining(o,b)+bonus(o))
  const capacity=sum(scraps.map(emptyCapacity))
  const bound=purchaseBound(o,suffix[0],capacity)
  // An item that cannot fit fresh stock can only use an exact shorter factory end.
  for(const p of o.parts) {
    if (!fits(o,o.raw,p.mm+o.kerf)) {
      const need=sum(o.parts.filter(v=>v.mm===p.mm).map(v=>v.count))
      const count=scraps.filter(b=>fits(o,b.mm,p.mm+o.kerf)).length
      ensure(count>=need,'「'+p.name+'」无法排入现有材料，请核对净长、锯缝、修边和端面设置')
    }
  }
  const stockNames:string[]=[]
  const names=new Set(o.offcuts.map(b=>b.id))
  for(let n=1;stockNames.length<items.length;n++){
    const id='新料 '+String(n).padStart(2,'0')
    if(!names.has(id))stockNames.push(id)
  }
  const stockName=(n:number)=>stockNames[n-1]
  const add=(b:Stick,id:number)=>{b.pieces.push(id);b.load+=weight[id]}
  const remove=(b:Stick,id:number)=>{b.pieces.pop();b.load-=weight[id]}

  // First-fit decreasing, shortest reusable bars first. Also run without inventory as a reference.
  function heuristic(reuse:boolean):Result|null {
    const bins=reuse?scraps.map(b=>openBar(b.mm,b.id,true)):[]
    let count=0
    for(const id of items) {
      let bin=bins.find(b=>fits(o,b.mm,b.load+weight[id]))
      if(!bin){
        if(!fits(o,o.raw,weight[id])) return null
        bin=openBar(o.raw,stockName(++count),false)
        bins.push(bin)
      }
      add(bin,id)
    }
    return summarize(o,bins)
  }
  const greedy=heuristic(true), noReuse=heuristic(false)
  ensure(greedy,'材料不足，部分零件无法排入，请调整端面或库存')
  // Stock that cannot hold any part is retained but does not multiply the state space.
  const viable=scraps.filter(b=>weight.some(w=>fits(o,b.mm,w)))
  const pattern=allowPatterns?patternPlan(o,viable.map(b=>b.mm),maxNodes):null
  if(pattern){
    const layout=scraps.slice()
    for(const place of pattern.place){
      let bar=viable[place.oldIndex]
      if(place.oldIndex<0){
        bar=openBar(o.raw,stockName(layout.length-scraps.length+1),false)
        layout.push(bar)
      }
      for(const i of place.pieces)add(bar,i)
    }
    const best=summarize(o,layout)
    audit(o,best)
    ensure(tupleCompare(best.key,greedy.key)<=0,'排料校验未通过')
    return {best,greedy,noReuse,nodes:pattern.visited,proven:true,bound,method:'pattern'}
  }
  let best=greedy
  let nodes=0,stopped=false
  const bins=scraps.slice()
  const seen=new Set<string>()
  /** At a common level the unassigned multiset is fixed. Equal type/length/load/count
   * vectors have identical future placements and objective values; physical IDs are interchangeable. */
  function walk(depth:number, fresh:number, free:number) {
    if(stopped) return
    if(nodes>=maxNodes){stopped=true;return}
    nodes++
    if(fresh+purchaseBound(o,suffix[depth],free)>best.fresh) return
    if(depth===items.length){
      const result=summarize(o,bins)
      if(tupleCompare(result.key,best.key)<0) best=result
      return
    }
    if (depth>=3 && bins.length<=30 && seen.size<35000) {
      const code=depth+'|'+bins.map(b=>Number(b.old)+'/'+b.mm+'/'+b.load+'/'+b.pieces.length).sort().join('|')
      if(seen.has(code)) return
      seen.add(code)
    }
    const id=items[depth], w=weight[id]
    const tried=new Set<string>()
    for(const b of bins) {
      if(!fits(o,b.mm,b.load+w)) continue
      const state=Number(b.old)+'/'+b.mm+'/'+b.load+'/'+b.pieces.length
      if(tried.has(state)) continue
      tried.add(state)
      add(b,id)
      walk(depth+1,fresh,free-w)
      remove(b,id)
      if(stopped) return
    }
    if(fresh<best.fresh && fits(o,o.raw,w)){
      const next=openBar(o.raw,stockName(fresh+1),false)
      bins.push(next);add(next,id)
      walk(depth+1,fresh+1,free+emptyCapacity(next))
      bins.pop()
    }
  }
  walk(0,0,capacity)
  audit(o,best)
  return {best,greedy,noReuse,nodes,proven:!stopped,bound,method:'branch'}
}

/** Independent material balance; never present a partial layout as a valid output. */
export function audit(o:Order,result:Result) {
  const count=o.parts.map(()=>0)
  const ids=[...result.untouched,...result.bars].map(b=>b.id)
  ensure(new Set(ids).size===ids.length,'单根材料编号重复')
  const stock=new Map(o.offcuts.map(x=>[x.id,x.mm]))
  for(const b of result.bars){
    if(b.old){
      ensure(stock.get(b.id)===b.mm,'余料被重复使用或长度不符')
      stock.delete(b.id)
    } else ensure(b.mm===o.raw,'新料长度有误')
    const net=sum(b.pieces.map(i=>{count[i]++;return o.parts[i].mm}))
    ensure(b.tail>=0 && b.trim===o.trim && b.dust===o.kerf*b.cuts && net+b.tail+b.trim+b.dust===b.mm,'单根长度不守恒')
    ensure(b.cuts===b.pieces.length || (o.flush&&b.tail===0&&b.cuts===b.pieces.length-1),'切口数不正确')
    ensure(b.reuse===(b.tail>=o.keep),'余量分类错误')
  }
  ensure(o.parts.every((p,i)=>count[i]===p.count),'零件数量不守恒')
  ensure(result.length===result.product+result.loss+result.kept,'总长度不守恒')
  ensure(stock.size===result.untouched.length && result.untouched.every(x=>stock.get(x.id)===x.mm),'未用库存不匹配')
  return true
}

export function restock(o:Order, plan:Result, batch:number):Offcut[] {
  audit(o,plan)
  const next=plan.untouched.slice()
  const codes=new Set(o.offcuts.map(b=>b.id))
  let idx=1
  for (const b of plan.bars.filter(b=>b.reuse)) {
    let code=''
    do { code='R'+String(batch).padStart(2,'0')+'-'+String(idx++).padStart(2,'0') } while(codes.has(code))
    codes.add(code)
    next.push({id:code,mm:b.tail})
  }
  ensure(next.length<=LIMITS.offcuts,'结果超过 '+LIMITS.offcuts+' 根余料，请导出本单后分批管理库存')
  return next
}
