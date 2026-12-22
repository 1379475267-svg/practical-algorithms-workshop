import {ensure,list,record,whole} from '../common/check.ts'
import {csvText} from '../common/csv.ts'
import {flags,forecast,parseSeries,parseRequest,parsePolicy,shift,validDate} from './engine.ts'
import type {Day,Policy,Request} from './engine.ts'
import type {Session} from './io.ts'

export type Trial={
  savedOn:string;request:Request;policy:Policy;manual:number;model:number;training:Day[]
  manualFirst?:boolean;actualOn?:string
}
export const capTrials=60
export function localDate(now=new Date()){
  return new Date(now.getTime()-60000*now.getTimezoneOffset()).toISOString().slice(0,10)
}
export function planRecord(s:Session,manual:number,savedOn=localDate(),manualFirst=false):Trial{
  const policy=parsePolicy(s.policy),request=parseRequest(s.request)
  const when=request.date
  ensure((s.trials?.length??0)<capTrials,'该文件已留存 60 个计划，请先导出备份，再用就餐记录 CSV 开始下一轮。')
  ensure(!s.trials?.some(t=>t.request.date===when),'这个供餐日已有留存计划')
  ensure(!s.series.days.some(d=>d.date===when),'这天已有实到记录，请在记录实到之前留存计划')
  const cutoff=shift(when,-policy.lead)
  const training=s.series.days.filter(d=>d.flag==='normal'&&d.date<cutoff).slice(-policy.window).map(d=>({...d}))
  const {qty}=forecast(training,request,policy)
  return {savedOn:validDate(savedOn),request,policy,manual:whole(manual,0,100000,'人工计划量'),model:qty,training,
    ...(manualFirst&&!s.revealed?.includes(when)?{manualFirst:true}:{})}
}
export function readTrials(input:unknown):Trial[]{
  const dates=new Set<string>()
  return list(input,0,capTrials,'计划对照').map(raw=>{
    const v=record(raw,'留存计划'),request=parseRequest(v.request),policy=parsePolicy(v.policy)
    ensure(!dates.has(request.date),'同一天出现重复的留存计划')
    dates.add(request.date)
    const training=parseSeries({title:'留存样本',days:list(v.training,8,policy.window,'留存样本')}).days
    const cutoff=shift(request.date,-policy.lead)
    ensure(training.every(d=>d.flag==='normal'&&d.date<cutoff),'留存样本必须是决策日之前的正常记录')
    const model=forecast(training,request,policy).qty
    ensure(v.model===model,'留存建议与附带样本复算不符，请核对文件')
    ensure(v.manualFirst===undefined||typeof v.manualFirst==='boolean','请检查人工计划录入顺序')
    return {savedOn:validDate(v.savedOn),manual:whole(v.manual,0,100000,'人工计划量'),policy,request,training,model,
      ...(v.manualFirst?{manualFirst:true}:{}),...(v.actualOn===undefined?{}:{actualOn:validDate(v.actualOn)})}
  })
}
export function compareTrials(s:Session){
  const actuals=new Map(s.series.days.map(d=>[d.date,d]))
  const stats={n:0,model:0,manual:0,won:0,ties:0}
  const rows=(s.trials??[]).slice().sort((a,b)=>b.request.date.localeCompare(a.request.date)).map(t=>{
    const day=actuals.get(t.request.date)
    const cutoff=shift(t.request.date,-t.policy.lead)
    const first=!!t.manualFirst&&!s.revealed?.includes(t.request.date)
    const validEntry=!!t.actualOn&&t.actualOn>=t.request.date
    const kind=s.origin==='synthetic'?'合成演练':s.origin==='nantes'?'公开数据演练':t.savedOn>cutoff?'事后补记':t.savedOn<cutoff?'提前留存':
      !first?'未先报计划':day&&!validEntry?'复核实到日期':'先报人工'
    const comparable=day?.flag==='normal'
    const eligible=comparable&&(!s.origin&&t.savedOn===cutoff&&first&&validEntry)
    const sampleChanged=t.training.some(d=>{
      const cur=actuals.get(d.date)
      return !cur||cur.flag!==d.flag||cur.booked!==d.booked||cur.actual!==d.actual
    })
    const a=comparable?Math.abs(day.actual-t.manual):null
    const b=comparable?Math.abs(day.actual-t.model):null
    if(eligible&&a!==null&&b!==null){
      stats.n++;stats.manual+=a;stats.model+=b
      if(b<a)stats.won++
      if(a===b)stats.ties++
    }
    return {t,cutoff,day,kind,eligible,manualError:a,modelError:b,sampleChanged}
  })
  return {stats,rows}
}
export function trialCSV(s:Session,credit:string){
  const {rows}=compareTrials(s)
  return csvText([['窗口','留存日','决策日','供餐日','类型','预报','活动增减','使用预报','少备权重','多备权重','批量','产能','窗口天数',
      '最晚样本日','人工计划','程序建议','状态','实到','人工绝对偏差','建议绝对偏差','纳入汇总','有样本变更','先报人工','实到登记日','来源说明'],
    ...rows.map(({t,day,kind,cutoff,eligible,manualError,modelError,sampleChanged})=>[
      s.series.title,t.savedOn,cutoff,t.request.date,kind,t.request.booked,t.request.adjust,t.policy.useBooked?'是':'否',t.policy.penalty,
      t.policy.surplus,t.policy.batch,t.policy.cap||'不限',t.policy.window,t.training.at(-1)!.date,t.manual,t.model,day?flags[day.flag]:'待填',
      day?.actual??null,manualError,modelError,eligible?'是':'否',sampleChanged?'是':'否',t.manualFirst?'是':'否',t.actualOn??'',credit])])
}
