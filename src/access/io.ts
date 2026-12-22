import {checkHeader,csvText,readRows} from '../common/csv.ts'
import {ensure,fieldInt,record,whole} from '../common/check.ts'
import type {Bundle,Campus,Goal,Link,Need,Place,Portfolio} from './engine.ts'
import {limits,maxBudget,parseCampus,states,trace,works} from './engine.ts'

export type Session={campus:Campus;budget:number;target:Goal;custom:number|null;selected:number}
export const snapshot=(p:Session)=>({version:'lianbu-1',...p})
export const initialSession=(campus:Campus,budget=12000):Session=>({campus,budget,target:'trips',custom:null,selected:0})
export const mark=(i:number)=>String.fromCharCode(65+i)
export const codes=(p:Portfolio,b:Bundle)=>p.actions.flatMap((_,i)=>b.mask&(1<<i)?[mark(i)]:[]).join(' + ')||'维持现状'
const head=['类型','地点或起点','终点','横坐标','纵坐标','路长米','通行状态','核验日','改造元','说明或条件','每日人次','上限米','评估日','有效天数','预算元']
export function table(p:Session){
  const s=p.campus
  return csvText([head,['片区',s.name,'','','','','','','',s.profile,'','',s.asOf,s.days,p.budget],
    ...s.nodes.map(q=>['地点',q.name,'',q.x,q.y,'','','','','','','','','','']),
    ...s.links.map(e=>['路段',s.nodes[e.a].name,s.nodes[e.b].name,'','',e.metres,states[e.state],e.checked,e.cost,e.note,'','','','','']),
    ...s.needs.map(t=>['需求',s.nodes[t.from].name,s.nodes[t.to].name,'','','','','','','',t.trips,t.limit,'','',''])])
}
export function readPlan(text:string):Session{
  const raw=text.replace(/^\ufeff/,'')
  if(raw.trimStart().startsWith('{')){
    const o=record(JSON.parse(raw))
    ensure(o.version==='lianbu-1','请选择连步完整文件')
    const s=parseCampus(o.campus)
    const count=s.links.filter(e=>e.cost>0).length
    ensure(o.target==='trips'||o.target==='pairs','目标应为人次或需求数')
    return {campus:s,budget:whole(o.budget,0,maxBudget,'预算'),target:o.target,
      custom:o.custom===null?null:whole(o.custom,0,2**count-1,'试选编号'),selected:whole(o.selected,0,s.needs.length-1,'选中的需求')}
  }
  const [header,...rows]=readRows(raw,limits.nodes+limits.links+limits.needs+1)
  checkHeader(header,head)
  const nodes:Place[]=[],links:Link[]=[],needs:Need[]=[]
  for(const [i,r] of rows.entries()){
    ensure(r.length===head.length,'第 '+(i+2)+' 行列数有误，空列也要保留')
    ensure(['片区','地点','路段','需求'].includes(r[0]),'第 '+(i+2)+' 行类型无法识别')
    if(r[0]==='地点')nodes.push({name:r[1],x:fieldInt(r[3],6,94,'横坐标'),y:fieldInt(r[4],8,92,'纵坐标')})
  }
  const base=rows.filter(r=>r[0]==='片区')
  ensure(base.length===1,'需要且只能有一行片区信息')
  const m=base[0]
  const ref=(v:string)=>{const i=nodes.findIndex(p=>p.name===v);ensure(i>=0,'找不到地点「'+v+'」');return i}
  for(const r of rows){
    if(r[0]==='路段'){
      const state=(Object.keys(states) as Link['state'][]).find(k=>states[k]===r[6])
      ensure(state,'通行状态应为已核可通、有障碍或待核验')
      links.push({a:ref(r[1]),b:ref(r[2]),metres:fieldInt(r[5],1,50000,'路长'),state,
        checked:r[7],cost:fieldInt(r[8]||'0',0,5000000,'改造费用'),note:r[9]})
    }
    if(r[0]==='需求')needs.push({from:ref(r[1]),to:ref(r[2]),trips:fieldInt(r[10],1,100000,'每日人次'),limit:fieldInt(r[11]||'0',0,1000000,'距离上限')})
  }
  return initialSession(parseCampus({name:m[1],profile:m[9],asOf:m[12],days:fieldInt(m[13],1,3650,'有效天数'),nodes,links,needs}),fieldInt(m[14],0,maxBudget,'预算'))
}
export function resultCSV(p:Session,db:Portfolio,b:Bundle){
  const s=p.campus
  const status=(v:number|null,t:Need)=>v==null?'未连通':works(v,t)?'满足':'超距'
  return csvText([['片区','评估日','核验条件','预算元','优先目标','方案','估算元','已选路段','起点','终点','人次','上限米','现状米','现状','模拟米','模拟','模拟路径'],
    ...s.needs.map((t,i)=>[s.name,s.asOf,s.profile,p.budget,p.target==='trips'?'人次':'需求数',codes(db,b),b.cost,
      b.ids.map(j=>s.links[j].note).join(' / '),s.nodes[t.from].name,s.nodes[t.to].name,t.trips,t.limit||'不限',
      db.now.lengths[i],status(db.now.lengths[i],t),b.lengths[i],status(b.lengths[i],t),
      trace(s,b,t.from,t.to)?.nodes.map(j=>s.nodes[j].name).join(' → ')??''])])
}
export function alternativesCSV(db:Portfolio,budget:number,target:Goal,ranked:Bundle[]){
  return csvText([['预算元','优先目标','排序','改造段','估算元','满足人次','新增人次','满足需求条数','已满足出行总人米'],
    ...ranked.map((b,i)=>[budget,target==='trips'?'人次':'需求数',i+1,codes(db,b),b.cost,b.served,b.served-db.now.served,b.pairs,b.walk])])
}
