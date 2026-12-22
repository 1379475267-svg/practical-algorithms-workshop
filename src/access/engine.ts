import {ensure,label,list,record,sum,tupleCompare,whole} from '../common/check.ts'
export type Place={name:string;x:number;y:number}
export const states={pass:'已核可通',block:'有障碍',unknown:'待核验'}
export type Link={a:number;b:number;metres:number;state:keyof typeof states;note:string;checked:string;cost:number}
export type Need={from:number;to:number;trips:number;limit:number}
export type Campus={name:string;profile:string;asOf:string;days:number;nodes:Place[];links:Link[];needs:Need[]}
export type Goal='trips'|'pairs'
export type Bundle={mask:number;cost:number;served:number;pairs:number;walk:number;lengths:(number|null)[];ids:number[]}
export type Route={metres:number;nodes:number[];edgeIds:number[]}
type Matrix=Float64Array
export const maxBudget=100000000
export const limits={nodes:22,links:56,needs:36,actions:12}
export const fnum=(x:number)=>x.toLocaleString('zh-CN')
export const dayNumber=(s:string)=>Date.parse(s+'T00:00:00Z')/86400000
export function dateKey(s:unknown):string{
  ensure(typeof s==='string'&&/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(s)&&isFinite(dayNumber(s))&&new Date(dayNumber(s)*86400000).toISOString().slice(0,10)===s,'日期格式应为有效的 YYYY-MM-DD')
  return s
}
export function stale(s:Campus,e:Link) {
  return e.state==='pass' && (!e.checked||dayNumber(s.asOf)-dayNumber(e.checked)>s.days)
}
export const unknown=(s:Campus,e:Link)=>e.state==='unknown'||stale(s,e)
export const available=(s:Campus,e:Link)=>e.state==='pass'&&!stale(s,e)
export const candidate=(e:Link)=>e.state==='block'&&e.cost>0
export const segment=(s:Campus,e:Link)=>s.nodes[e.a].name+' — '+s.nodes[e.b].name
export const needName=(s:Campus,t:Need)=>s.nodes[t.from].name+' → '+s.nodes[t.to].name
export const works=(m:number|null,t:Need)=>m!==null && (t.limit===0||m<=t.limit)
export const totalTrips=(s:Campus)=>sum(s.needs.map(t=>t.trips))
export function parseCampus(raw:unknown):Campus{
  const o=record(raw,'片区')
  const asOf=dateKey(o.asOf)
  const nodes=list(o.nodes,2,limits.nodes,'地点').map((x,i)=>{
    const v=record(x,'地点')
    return {name:label(v.name,'地点 '+(i+1),14),x:whole(v.x,6,94,'横向位置'),y:whole(v.y,8,92,'纵向位置')}
  })
  ensure(new Set(nodes.map(n=>n.name)).size===nodes.length,'请为各地点使用不同名称')
  ensure(new Set(nodes.map(n=>n.x+'-'+n.y)).size===nodes.length,'两个地点坐标完全相同，请调开示意位置')
  const id=(x:unknown)=>whole(x,0,nodes.length-1,'地点序号')
  const links=list(o.links,1,limits.links,'路段').map((x,i)=>{
    const v=record(x,'路段'), a=id(v.a),b=id(v.b)
    const title='路段 '+(i+1)
    ensure(a!==b,title+' 的起点和终点相同')
    ensure(typeof v.state==='string'&&Object.hasOwn(states,v.state),title+' 状态无效')
    const state=v.state as Link['state']
    const checked=v.checked===''?'':dateKey(v.checked)
    ensure(!checked||checked<=asOf,title+' 的核验日晚于评估日')
    ensure(state!=='pass'||checked,title+' 标为可通时请记录核验日期')
    const cost=whole(v.cost,0,5000000,title+' 估价（元）')
    ensure(!cost||state==='block',title+' 只有确认的障碍段可设置改造费用')
    return {a,b,state,metres:whole(v.metres,1,50000,title+' 米数'),cost,checked,note:label(v.note,title+' 记录',60)}
  })
  ensure(links.filter(candidate).length<=limits.actions,'最多同时比较 12 个已估价的障碍段')
  ensure(new Set(links.map(e=>Math.min(e.a,e.b)+'-'+Math.max(e.a,e.b))).size===links.length,
    '同一对地点只录入一条双向路段。平行路线可增加中间地点。')
  const needs=list(o.needs,1,limits.needs,'通行需求').map((x,i)=>{
    const d=record(x,'需求'),from=id(d.from),to=id(d.to)
    ensure(from!==to,'第 '+(i+1)+' 条需求起终点相同')
    return {from,to,trips:whole(d.trips,1,100000,'每日人次'),limit:whole(d.limit,0,1000000,'距离上限')}
  })
  return {name:label(o.name,'片区名称',32),profile:label(o.profile,'核验条件',80),asOf,days:whole(o.days,1,3650,'核验有效天数'),nodes,links,needs}
}

function initial(s:Campus,extra:Set<number>=new Set()):Matrix {
  const n=s.nodes.length,d=new Float64Array(n*n).fill(Infinity)
  for(let i=0;i<n;i++)d[i*n+i]=0
  s.links.forEach((e,i)=>{
    if(available(s,e)||extra.has(i))d[e.a*n+e.b]=d[e.b*n+e.a]=e.metres
  })
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const alt=d[i*n+k]+d[k*n+j]
    if(alt<d[i*n+j])d[i*n+j]=alt
  }
  return d
}

/** A new positive undirected edge can be traversed at most once in a shortest simple path.
 * A complete distance matrix therefore needs only O(V²) work per new subset. */
function addLink(d:Matrix,n:number,e:Link):Matrix{
  const next=d.slice()
  const {a,b,metres:m}=e
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const v=Math.min(d[i*n+j],d[i*n+a]+m+d[b*n+j],d[i*n+b]+m+d[a*n+j])
    next[i*n+j]=next[j*n+i]=v
  }
  return next
}

function evaluate(s:Campus,d:Matrix,mask:number,ids:number[],cost:number):Bundle{
  let pairs=0,served=0,walk=0
  const lengths=s.needs.map(t=>{
    const z=d[t.from*s.nodes.length+t.to]
    if(!isFinite(z))return null
    if(works(z,t)){pairs++;served+=t.trips;walk+=z*t.trips}
    return z
  })
  return {mask,ids,cost,served,pairs,walk,lengths}
}

/** Enumerate once. A budget change never requires recomputing graph paths. */
export function portfolio(input:Campus) {
  const s=parseCampus(input)
  const actions=s.links.flatMap((e,i)=>candidate(e)?[i]:[])
  const base=initial(s)
  const all=Array<Bundle>(2**actions.length)
  function visit(d:Matrix,mask:number,start:number,ids:number[],cost:number){
    all[mask]=evaluate(s,d,mask,ids,cost)
    for(let k=start;k<actions.length;k++){
      const i=actions[k],e=s.links[i]
      visit(addLink(d,s.nodes.length,e),mask+(1<<k),k+1,[...ids,i],cost+e.cost)
    }
  }
  visit(base,0,0,[],0)
  const byCost=all.slice().sort((a,b)=>a.cost-b.cost || a.mask-b.mask)
  return {actions,all,byCost,now:all[0],total:totalTrips(s)}
}
export type Portfolio=ReturnType<typeof portfolio>

function value(b:Bundle,target:Goal){return target==='trips'?[b.served,b.pairs]:[b.pairs,b.served]}
export function rank(a:Bundle,b:Bundle,target:Goal){
  return tupleCompare(value(b,target),value(a,target))||a.cost-b.cost||a.walk-b.walk||a.ids.length-b.ids.length||a.mask-b.mask
}

export function planFor(db:Portfolio,budget:number,target:Goal){
  whole(budget,0,maxBudget,'预算')
  ensure(target==='trips'||target==='pairs','未知优先目标')
  const feasible=db.all.filter(a=>a.cost<=budget).sort((a,b)=>rank(a,b,target))
  const steps:Bundle[]=[]
  for(const candidate of db.byCost){
    const last=steps.at(-1)
    if(!last||rank(candidate,last,target)<0){
      if(last?.cost===candidate.cost)steps.pop()
      steps.push(candidate)
    }
  }
  // A transparent myopic baseline: repeatedly choose the largest immediate gain per yuan.
  let greedy=db.now
  while(true){
    let chosen:Bundle|undefined,rate=0
    const unit=value(greedy,target)[0]
    for(let k=0;k<db.actions.length;k++){
      if(greedy.mask&(1<<k))continue
      const alt=db.all[greedy.mask|(1<<k)]
      if(alt.cost>budget)continue
      const delta=(value(alt,target)[0]-unit)/(alt.cost-greedy.cost)
      if(delta>rate||(delta===rate&&delta>0&&chosen&&rank(alt,chosen,target)<0)){chosen=alt;rate=delta}
    }
    if(!chosen)break
    greedy=chosen
  }
  return {best:feasible[0],greedy,feasible,steps,next:steps.find(st=>st.cost>budget)}
}

export function checks(s:Campus,b:Bundle){
  const d=initial(s,new Set(b.ids))
  return s.links.flatMap((e,i)=>{
    if(!unknown(s,e))return []
    const u=evaluate(s,addLink(d,s.nodes.length,e),b.mask,b.ids,b.cost)
    return [{id:i,extra:u.served-b.served,connections:u.pairs-b.pairs}]
  }).sort((a,b)=>b.extra-a.extra||b.connections-a.connections||a.id-b.id)
}

/** Independent path reconstruction using Dijkstra and a predecessor edge for each visit. */
export function trace(s:Campus,b:Bundle,from:number,to:number):Route|null{
  const n=s.nodes.length,dist=Array<number>(n).fill(Infinity),prev=Array<number>(n).fill(-1)
  const settled=new Set<number>(),ok=new Set(b.ids)
  dist[from]=0
  for(let k=0;k<n;k++){
    let u=-1
    for(let i=0;i<n;i++)if(!settled.has(i)&&(u===-1||dist[i]<dist[u]))u=i
    if(u<0||!isFinite(dist[u])||u===to)break
    settled.add(u)
    s.links.forEach((e,j)=>{
      if(!ok.has(j)&&!available(s,e))return
      const v=e.a===u?e.b:e.b===u?e.a:-1
      if(v===-1)return
      if(dist[u]+e.metres<dist[v]){dist[v]=dist[u]+e.metres;prev[v]=j}
    })
  }
  if(!isFinite(dist[to]))return null
  const edgeIds:number[]=[],nodes=[to]
  let at=to
  while(at!==from){
    const j=prev[at],e=s.links[j]
    edgeIds.unshift(j)
    at=e.a===at?e.b:e.a
    nodes.unshift(at)
  }
  return {metres:dist[to],nodes,edgeIds}
}
