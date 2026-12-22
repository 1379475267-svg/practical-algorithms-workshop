import { ensure, fieldInt, record } from '../common/check.ts'
import { checkHeader, csvText, readRows } from '../common/csv.ts'
import { LIMITS, validateOrder } from './engine.ts'
import type { Item, Offcut, Order, Result } from './engine.ts'

export function stockSample(name:'frame'|'exact'|'large'='frame'):Order {
  const base:Order={
    title:'移动展示架',material:'2020 铝型材',raw:3000,price:4800,kerf:3,trim:10,keep:300,flush:false,
    parts:[{name:'立柱',mm:1310,count:4},{name:'长横梁',mm:860,count:4},{name:'背撑',mm:645,count:2},{name:'短梁',mm:370,count:2}],
    offcuts:[{id:'A-17',mm:1590},{id:'B-04',mm:1070}]
  }
  if(name==='exact') return {...base,title:'端面配对验证',material:'试样 • 方条',raw:2000,kerf:4,trim:0,flush:true,
    parts:[{name:'边梁',mm:1180,count:2},{name:'纵梁',mm:816,count:2}],offcuts:[]}
  if(name==='large') return {...base,title:'实验室多组装配架',raw:6000,price:9600,
    parts:[...base.parts.map(p=>({...p,count:p.count*3})),{name:'固定杆',mm:705,count:6},{name:'支脚',mm:460,count:8}],
    offcuts:[...base.offcuts,{id:'B-06',mm:1860},{id:'C-10',mm:950}]}
  return base
}

const headers=['类型','名称或编号','毫米','数量']
export function orderCSV(o:Order) {
  return csvText([headers,...o.parts.map(p=>['零件',p.name,p.mm,p.count]),
    ...o.offcuts.map(b=>['余料',b.id,b.mm,1])])
}
export function listsFromCSV(text:string):{parts:Item[],offcuts:Offcut[]} {
  const [h,...rows]=readRows(text,LIMITS.parts+LIMITS.offcuts)
  checkHeader(h,headers)
  const parts:Item[]=[], offcuts:Offcut[]=[]
  rows.forEach((r,i)=>{
    const line='第 '+(i+2)+' 行'
    ensure(r.length===4,line+'应有四列')
    const mm=fieldInt(r[2],1,LIMITS.maxMM,line+'长度')
    if(r[0]==='零件') parts.push({name:r[1],mm,count:fieldInt(r[3],1,LIMITS.count,line+'数量')})
    else {
      ensure(r[0]==='余料',line+'类型应为「零件」或「余料」')
      ensure(r[3]==='1',line+'每根余料拥有单独编号，数量应为 1')
      offcuts.push({id:r[1],mm})
    }
  })
  return {parts,offcuts}
}
export function importOrder(text:string,previous:Order):Order {
  if(!text.trimStart().startsWith('{')) return validateOrder({...previous,title:'导入的下料单',...listsFromCSV(text)})
  let obj:unknown
  try { obj=JSON.parse(text) } catch { throw new Error('请检查 JSON 括号和引号') }
  const r=record(obj)
  ensure(r.version==='stock/1','请选择余尺导出的下料任务')
  return validateOrder(r.order)
}

export function cutCSV(o:Order,result:Result) {
  return csvText([['任务','规格','材料来源','编号','整根毫米','修边总量','零件序号','零件','净长毫米','本段锯缝','本根尾料','尾料处理'],
    ...result.bars.flatMap(b=>b.pieces.map((id,i)=>[o.title,o.material,b.old?'库存':'新料',b.id,b.mm,b.trim,i+1,
      o.parts[id].name,o.parts[id].mm,i<b.cuts?o.kerf:0,i===b.pieces.length-1?b.tail:null,
      i===b.pieces.length-1?(b.reuse?'留用':b.tail?'短废段':'无余量'):'']))])
}
export function inventoryCSV(lots:Offcut[]) {
  return csvText([headers,...lots.map(b=>['余料',b.id,b.mm,1])])
}
export function money(cents:number):string {
  return (cents/100).toLocaleString('zh-CN',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2})
}
