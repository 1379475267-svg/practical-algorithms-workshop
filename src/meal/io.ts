import { ensure, fieldInt, record, list } from '../common/check.ts'
import {checkHeader, csvText, readRows} from '../common/csv.ts'
import { flags, maxDays, parseSeries, parseRequest, parsePolicy, shift, weekday, validDate } from './engine.ts'
import type { Day, Flag, Series, Policy, Request, Prediction } from './engine.ts'
import {readTrials} from './trial.ts'
import type {Trial} from './trial.ts'

export type Origin='nantes'|'synthetic'
export const credit='Ville de Nantes · Licence Ouverte 2.0 · 目录更新 2020-12-15 · 2017–2019 筛选数据'
export const attribution=(origin?:Origin)=>origin==='nantes'?credit:origin==='synthetic'?'合成样例':'用户记录'
export type Session={series:Series; policy:Policy; request:Request;origin?:Origin;trials?:Trial[];revealed?:string[]}
const header=['日期','预报份数','实到份数','状态']
export function seriesCSV(series:Series,origin?:Origin) {
  return csvText([[...header,...(origin?['来源说明']:[])],...series.days.map(d=>[d.date,d.booked,d.actual,flags[d.flag],...(origin?[attribution(origin)]:[])])])
}
function parseTable(text:string):{series:Series;origin?:Origin} {
  const [h,...rows]=readRows(text,maxDays)
  const annotated=h.length===5
  checkHeader(h,annotated?[...header,'来源说明']:header)
  const isPublic=annotated&&rows.some(r=>r[4]?.includes('Ville de Nantes'))
  const isDemo=annotated&&rows.some(r=>r[4]==='合成样例')
  const days=rows.map((r,i)=>{
    const line='第 '+(i+2)+' 行'
    ensure(r.length===h.length,line+'应有 '+h.length+' 列')
    const flag=(Object.keys(flags) as Flag[]).find(x=>flags[x]===r[3])
    ensure(flag,line+'状态应是正常、售罄、特殊活动或停餐')
    const booked=r[1]===''?null:fieldInt(r[1],0,100000,line+'预报数')
    try {validDate(r[0])}catch{throw new Error(line+'日期格式应为 YYYY-MM-DD')}
    return {date:r[0],booked,actual:fieldInt(r[2],0,100000,line+'实到数'),flag}
  })
  const series=parseSeries({title:isPublic?'含南特公开记录':isDemo?'导入的合成样例':'我的就餐记录',days})
  return isPublic?{series,origin:'nantes'}:isDemo?{series,origin:'synthetic'}:{series}
}
export function seriesFromCSV(text:string):Series{return parseTable(text).series}
export function parseMealFile(text:string,p:Policy):Session {
  if(!text.trimStart().startsWith('{')){
    const input=parseTable(text)
    return {...input,policy:p,request:{date:shift(input.series.days.at(-1)!.date,1),booked:null,adjust:0}}
  }
  let raw:unknown
  try{raw=JSON.parse(text)}catch{throw new Error('JSON 格式错误，请检查文件内容')}
  const r=record(raw)
  ensure(r.version==='meal/1','请选择饭量簿的备餐文件')
  const session:Session={series:parseSeries(r.series),policy:parsePolicy(r.policy),request:parseRequest(r.request)}
  if(r.trials!==undefined)session.trials=readTrials(r.trials)
  if(r.revealed!==undefined)session.revealed=[...new Set(list(r.revealed,0,maxDays,'已看建议日期').map(validDate))]
  if(r.origin==='nantes'||(r.source&&typeof r.source==='object'&&record(r.source).source==='Ville de Nantes'))session.origin='nantes'
  else if(r.origin==='synthetic'||r.source==='合成样例')session.origin='synthetic'
  return session
}

export function resultsCSV(a:Prediction[],p:Policy,origin?:Origin) {
  return csvText([['日期','实到','预报','参照份数','同星期中位数整批','建议份数','多备','少备','加权损失','需求中位数','低位P10','高位P90','等权情景','决策日','最晚样本日','提前天数','使用预报','少备权重','多备权重','每批份数','产能上限','窗口','来源说明'],
    ...a.map(d=>[d.date,d.actual,d.booked,d.base,d.same,d.qty,Math.max(0,d.qty-d.actual),Math.max(0,d.actual-d.qty),
      Math.max(0,d.qty-d.actual)*p.surplus+Math.max(0,d.actual-d.qty)*p.penalty,d.mid,d.low,d.high,d.simple,d.cutoff,d.lastUsed,p.lead,p.useBooked?'是':'否',p.penalty,p.surplus,p.batch,p.cap||'不限',p.window,attribution(origin)])])
}

/** Generated campus example, always labeled as synthetic. No names, accounts or personal records. */
export function campus():Series {
  let seed=1741
  const noise=(n:number)=>Math.floor(((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)*n)
  const days:Day[]=[]
  for(let date='2026-09-01';date<='2026-12-21';date=shift(date,1)){
    const wd=weekday(date)
    if(wd===0 || wd===6)continue
    const booked=[0,496,456,435,468,392][wd]+noise(33)
    const actual=booked-28+noise(45)- (wd===5?24:0)
    const special=date==='2026-11-12'
    const sold=date==='2026-12-07'
    if(date>='2026-10-01' && date<='2026-10-07') days.push({date,booked:0,actual:0,flag:'closed'})
    else days.push({date,booked,actual:sold?520:special?628:actual,flag:sold?'sold':special?'special':'normal'})
  }
  return {title:'一食堂 · 午餐窗口（模拟）',days}
}
