import { checkHeader, csvText, readRows } from '../common/csv.ts'
import { ensure, fieldInt, list, record } from '../common/check.ts'
import { baseRules, clock, headcount, legsOf, parseRules, parseTrip, sequenceText, titleOf } from './engine.ts'
import type { Rules, Score, Trip } from './engine.ts'

const header = ['站点','人数','最迟分钟','停靠分钟']
/** A time-only CSV interchange. The directional columns follow the row order. */
export function tripCSV(t: Trip) {
  const names = [t.origin,...t.stops.map(s=>s.name)]
  return csvText([[...header, ...names], [t.origin,0,null,0,...t.minutes[0]],
    ...t.stops.map((s,i)=>[s.name,s.people,s.due,s.dwell,...t.minutes[i+1]])])
}

export function fromCSV(source: string): Trip {
  const [h, ...rows] = readRows(source,9)
  ensure(rows.length>=2, '至少填写起点和一个终点')
  checkHeader(h,[...header,...rows.map(r=>r[0])])
  const minutes = rows.map((r,i)=>{
    ensure(r.length===h.length, '第 ' + (i+2) + ' 行缺少数据或列数过多')
    return r.slice(4).map((v,j)=>fieldInt(v,i===j?0:1,i===j?0:1440,'第 '+(i+2)+' 行至「'+rows[j][0]+'」的用时'))
  })
  ensure(rows[0][1]==='0' && !rows[0][2] && rows[0][3]==='0','起点人数和停靠填 0，最迟分钟留空')
  const stops = rows.slice(1).map(r=>({
    name:r[0], people:fieldInt(r[1],1,60,'人数'), due:r[2]===''?null:fieldInt(r[2],0,1440,'最迟分钟'),
    dwell:fieldInt(r[3],0,60,'停靠分钟')
  }))
  return parseTrip({origin:rows[0][0],title:'导入的接驳单',start:480,seats:stops.reduce((p,s)=>p+s.people,0),stops,minutes})
}

export function fromOSRM(raw: unknown): Trip {
  const o = record(raw)
  ensure(!o.code || o.code==='Ok','OSRM 返回状态异常')
  const durations = list(o.durations,2,9,'OSRM 时长矩阵')
  const n = durations.length
  const values = (arr:unknown, divisor:number) => list(arr,n,n,'OSRM 方阵').map((row,i)=>
    list(row,n,n,'OSRM 方阵行').map((x,j)=>{
      ensure(typeof x === 'number' && Number.isFinite(x) && x>=0, 'OSRM 包含不可达或非法路段，请检查选点')
      ensure((i===j)===(x===0),'请选择不同的站点，矩阵对角线应为 0')
      return Math.ceil(x / divisor)
    }))
  ensure(!Array.isArray(o.fallback_speed_cells) || o.fallback_speed_cells.length===0,'含直线替代的不可达路段，请重新选点')
  return parseTrip({title:'OSRM 行程',start:480,origin:'出发点',seats:n-1,
    stops:Array.from({length:n-1},(_,i)=>({name:'送达点 '+(i+1), people:1,due:null,dwell:1})),
    minutes:values(durations,60),metres:o.distances==null?null:values(o.distances,1)})
}

export function readTripFile(text:string): {trip:Trip, rules:Rules} {
  if (!text.trimStart().startsWith('{')) return {trip:fromCSV(text),rules:baseRules()}
  let raw: unknown
  try {raw=JSON.parse(text)} catch {throw new Error('JSON 格式有误，请检查括号和逗号')}
  const o=record(raw)
  if(o.durations) return {trip:fromOSRM(o),rules:baseRules()}
  ensure(o.version==='route/1','请选择归线导出的行程 JSON 或 OSRM Table 响应')
  const trip=parseTrip(o.trip)
  return {trip, rules:parseRules(o.rules,trip)}
}

export function comparisonCSV(t:Trip,r:Rules,all:Score[]) {
  return csvText([['排名','顺序','全程分钟','总米数','迟到人数','迟到人分钟','最大多坐分钟','人均多坐分钟'],
    ...all.map((s,i)=>[i+1,sequenceText(t,s,r),s.duration,t.metres?s.metres:null,s.latePeople,s.lateBy,s.maxExtra,
      (s.totalExtra/headcount(t)).toFixed(2)])])
}

export function manifest(t:Trip,r:Rules,s:Score) {
  return csvText([['顺序','出发地','到达地','行车分钟','路段米数','到达时刻','停靠分钟','下车人数','比直达多坐分钟','迟到分钟','状态'],
    ...legsOf(t,r,s).map((l,i)=>[i+1,titleOf(t,l.from),titleOf(t,l.to),l.ride,t.metres?l.metres:null,
    clock(t.start+l.arrival),l.dwell,t.stops[l.to-1]?.people??0,l.extra,l.late,l.done?'已送达':'预计'])])
}
