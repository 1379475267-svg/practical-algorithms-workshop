import {ensure,label,list,record,whole,sum} from '../common/check.ts'

export const flags={normal:'正常',sold:'售罄',special:'特殊活动',closed:'停餐'}
export type Flag=keyof typeof flags
export type Day={date:string; booked:number|null; actual:number; flag:Flag}
export type Series={title:string; days:Day[]}
export type Policy={penalty:number; surplus:number; batch:number; window:number; cap:number; useBooked:boolean;lead:number}
export type Request={date:string; booked:number|null; adjust:number}
export type Point={date:string; value:number; weight:number; actual:number; booked:number|null}
export type Forecast={
  qty:number; mid:number; low:number; high:number; unconstrained:number; critical:number; base:number; first:number; reserve:number;
  method:'corrected'|'history'; points:Point[]; ignored:number; recentSold:number; stale:number;
  expectedOver:number; expectedShort:number; expectedCost:number; sameWeekday:number; simple:number; cutoff:string
}
export type Prediction={date:string; actual:number; booked:number|null; qty:number; base:number; same:number; mid:number; low:number; high:number; simple:number;cutoff:string;lastUsed:string}
export type Metric={n:number;over:number;short:number;shortDays:number;mae:number;cost:number;wape:number;bias:number;coverage:number}

export const defaultPolicy = ():Policy=>({penalty:1,surplus:1,batch:1,window:48,cap:0,useBooked:true,lead:0})
export const minDays=8
export const maxDays=4000
const dayMs=86400000
export const dayIndex=(s:string)=>Date.parse(s+'T00:00:00Z')/dayMs
export const shift=(s:string,n:number)=>new Date((dayIndex(s)+n)*dayMs).toISOString().slice(0,10)
export const weekday=(s:string)=>new Date(s+'T00:00:00Z').getUTCDay()
export const weekdayText=(s:string)=>'周'+'日一二三四五六'[weekday(s)]
export function validDate(x:unknown):string{
  ensure(typeof x==='string' && /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(x) && Number.isFinite(dayIndex(x)) && shift(x,0)===x,'请填写有效日期，格式为 YYYY-MM-DD')
  return x
}
export function parseDay(x:unknown):Day {
  const d=record(x,'日记录')
  ensure(typeof d.flag==='string' && Object.hasOwn(flags,d.flag),'记录状态应为正常、售罄、特殊活动或停餐')
  const actual=whole(d.actual,0,100000,'实到数')
  ensure(d.flag!=='closed' || actual===0,'停餐日实到数应为 0')
  return {date:validDate(d.date),booked:d.booked===null?null:whole(d.booked,0,100000,'预报数'),actual,flag:d.flag as Flag}
}
export function parseSeries(x:unknown):Series {
  const s=record(x,'数据集')
  const days=list(s.days,1,maxDays,'供餐记录').map(parseDay).sort((a,b)=>a.date.localeCompare(b.date))
  const repeated=days.find((d,i)=>i>0 && days[i-1].date===d.date)
  ensure(!repeated, '同一日只能有一条记录，请先合并 '+repeated?.date+' 的数据')
  return {title:label(s.title,'食堂名称',80),days}
}
export function parsePolicy(x:unknown):Policy {
  const p=record(x,'策略')
  ensure(typeof p.useBooked==='boolean','请检查预报数开关')
  const batch=whole(p.batch,1,500,'单批份数'),cap=whole(p.cap,0,100000,'产能上限')
  ensure(cap===0 || cap>=batch,'单批份数超过产能上限')
  return {penalty:whole(p.penalty,1,10,'缺供权重'),surplus:whole(p.surplus,1,10,'多备权重'),batch,cap,window:whole(p.window,8,120,'回看天数'),useBooked:p.useBooked,
    lead:p.lead===undefined?0:whole(p.lead,0,90,'提前天数')}
}
export function parseRequest(x:unknown):Request{
  const r=record(x,'备餐目标')
  return {date:validDate(r.date),booked:r.booked===null?null:whole(r.booked,0,100000,'当日预报数'),adjust:whole(r.adjust,-100000,100000,'活动增减份数')}
}

function quantile(points:Point[],q:number):number {
  const target=sum(points.map(p=>p.weight))*q
  let s=0
  for(const p of points){s+=p.weight;if(s+1e-10>=target)return p.value}
  return points[points.length-1].value
}
function sameMedian(days:Day[],w:number){
  const matched=days.filter(d=>weekday(d.date)===w)
  const vals=(matched.length ? matched : days).slice(-4).map(d=>d.actual).sort((a,b)=>a-b)
  return Math.round((vals[(vals.length-1)>>1]+vals[vals.length>>1])/2)
}

function clampBatch(x:number,p:Policy) {
  return Math.max(0, Math.min(x,p.cap?Math.floor(p.cap/p.batch)*p.batch:Infinity))
}
export const loss=(qty:number, actual:number, weight:number, surplus=1)=>qty>=actual?(qty-actual)*surplus:(actual-qty)*weight
function risk(points:Point[],n:number,p:Policy) {
  let over=0,short=0,w=0
  for(const pt of points){
    w+=pt.weight
    if(pt.value<n) over+=(n-pt.value)*pt.weight
    else short+=(pt.value-n)*pt.weight
  }
  return {expectedOver:over/w,expectedShort:short/w,expectedCost:(over*p.surplus+short*p.penalty)/w}
}

/** Compare the two adjacent batch sizes around the empirical optimum. Cost is convex.
 * Inputs are sorted by time. The target and all future observations are inaccessible to training. */
export function forecast(history:Day[],target:Request,policy:Policy):Forecast{
  const p=parsePolicy(policy), r=parseRequest(target)
  // The decision is made at the start of D - lead. Completed observations stop one day earlier.
  const cutoff=shift(r.date,-p.lead)
  const earlier=history.filter(d=>d.date<cutoff).sort((a,b)=>a.date.localeCompare(b.date))
  const recent=earlier.filter(d=>d.flag==='normal').slice(-p.window)
  ensure(recent.length>=minDays,cutoff+' 之前至少需要 '+minDays+' 个正常供餐日，目前有 '+recent.length+' 个')
  const paired=recent.filter(d=>d.booked!==null)
  const corrected=p.useBooked && r.booked!==null && paired.length>=minDays
  const train=corrected?paired:recent
  const w=weekday(r.date)
  const points=train.map((d,i)=>{
    // Paired mode applies a historical forecast error to the new advance count.
    const value=corrected ? r.booked!+d.actual-d.booked! : d.actual
    const age=train.length-1-i
    const weight=(weekday(d.date)===w?3:1) * Math.pow(0.5,age/Math.max(4,train.length/2))
    return {date:d.date,actual:d.actual,booked:d.booked,value:Math.max(0,value+r.adjust),weight}
  }).sort((a,b)=>a.value-b.value)
  const critical=p.penalty/(p.surplus+p.penalty)
  const unconstrained=quantile(points,critical)
  const low=quantile(points,0.1), high=quantile(points,0.9), mid=quantile(points,0.5)
  const a=clampBatch(Math.floor(unconstrained/p.batch)*p.batch,p)
  const b=clampBatch(Math.ceil(unconstrained/p.batch)*p.batch,p)
  const qty=risk(points,a,p).expectedCost<risk(points,b,p).expectedCost-1e-9?a:b
  // Same sample and loss, with no recency or weekday weighting, for an honest stronger baseline.
  const equal=points.map(pt=>({...pt,weight:1}))
  const raw=quantile(equal,critical)
  const lower=clampBatch(Math.floor(raw/p.batch)*p.batch,p),upper=clampBatch(Math.ceil(raw/p.batch)*p.batch,p)
  const simple=risk(equal,lower,p).expectedCost<risk(equal,upper,p).expectedCost-1e-9?lower:upper
  const sameWeekday=clampBatch(Math.ceil(Math.max(0,sameMedian(recent,w)+r.adjust)/p.batch)*p.batch,p)
  const base=p.useBooked && r.booked!==null ? clampBatch(Math.ceil(Math.max(0,r.booked+r.adjust)/p.batch)*p.batch,p) : sameWeekday
  const range=earlier.filter(d=>d.date>=recent[0].date)
  const first=Math.min(qty,Math.ceil(quantile(points,0.25)/p.batch)*p.batch)
  return {qty,unconstrained,low,mid,high,critical,base,first,reserve:qty-first,points,sameWeekday,simple,cutoff,method:corrected?'corrected':'history',
    ignored:range.length-train.length,recentSold:range.filter(d=>d.flag==='sold').length,
    stale:dayIndex(cutoff)-dayIndex(train[train.length-1].date),...risk(points,qty,p)}
}

export function backtest(input:Day[],p:Policy,from:string,to:string):Prediction[]{
  validDate(from);validDate(to)
  ensure(from<=to,'回测起始日期应不晚于结束日期')
  const policy=parsePolicy(p)
  const days=parseSeries({title:'回测',days:input}).days
  const history:Day[]=[],pred:Prediction[]=[]
  let cursor=0
  for(const d of days){
    if(d.date>to)break
    if(d.flag!=='normal')continue
    const cutoff=shift(d.date,-policy.lead)
    while(cursor<days.length&&days[cursor].date<cutoff){
      if(days[cursor].flag==='normal')history.push(days[cursor])
      cursor++
    }
    if(history.length>=minDays && d.date>=from){
      const f=forecast(history.slice(-policy.window),{date:d.date,booked:d.booked,adjust:0},policy)
      pred.push({date:d.date,actual:d.actual,booked:d.booked,qty:f.qty,base:f.base,same:f.sameWeekday,mid:f.mid,low:f.low,high:f.high,
        simple:f.simple,cutoff,lastUsed:f.points.reduce((latest,x)=>x.date>latest?x.date:latest,'')})
    }
  }
  return pred
}

export function metrics(a:Prediction[],which:'qty'|'base'|'same'|'mid'|'simple',penalty:number,surplus=1):Metric{
  const n=a.length
  ensure(n>0,'该区间没有可回测记录')
  let over=0, short=0,shortDays=0,volume=0,covered=0
  for(const d of a){
    const diff=d[which]-d.actual
    volume+=d.actual
    if(diff<0){short-=diff;shortDays++} else over+=diff
    if(d.actual>=d.low&&d.actual<=d.high) covered++
  }
  return {n,over,short,shortDays,mae:(over+short)/n,cost:over*surplus+penalty*short,wape:volume?(over+short)/volume:NaN,bias:(over-short)/n,coverage:covered/n}
}

/** Optional service-time check. Use only observed servings and a manually confirmed outstanding count. */
export function refill(f:Forecast,p:Policy,served:number,pending:number) {
  whole(served,0,f.first,'首批已取份数')
  whole(pending,0,100000,'预计还需份数')
  const available=f.first-served
  const need=Math.max(0,pending-available)
  const extra=Math.min(f.reserve,Math.ceil(need/p.batch)*p.batch)
  return {available,need,extra,left:f.reserve-extra,unfilled:Math.max(0,need-extra)}
}
