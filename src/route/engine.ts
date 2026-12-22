import { ensure, label, list, record, sum, tupleCompare, whole } from '../common/check.ts'

/** All passengers board at node 0. Deadline and arrival are minutes from departure.
 * Matrix i→j is one dispatch leg. Distances, when present, are integer metres. */
export type Stop = { name: string, people: number, due: number | null, dwell: number }
export type Trip = {
  origin: string; title: string; start: number; seats: number; stops: Stop[];
  minutes: number[][]; metres: number[][] | null;
}
export type Goal = 'time' | 'fair' | 'km' | 'people'
export type Completed = { id: number, arrival: number, ride: number }
export type Rules = { goal: Goal; respect: boolean; back: boolean; traffic: number; done: Completed[]; first: number | null }
export type Score = {
  order: number[]; duration: number; metres: number; totalExtra: number; maxExtra: number;
  latePeople: number; lateBy: number; travel: number
}
export type Leg = {
  from: number; to: number; ride: number; arrival: number; dwell: number; extra: number;
  late: number; metres: number; done: boolean
}

export const baseRules = (): Rules => ({ goal:'time', respect:true, back:false, traffic:100, done:[], first:null })
export const goals: Record<Goal, string> = { time: '全程最快', fair: '最大绕行最少', people: '人均绕行最少', km: '总里程最短' }
export const titleOf = (t: Trip, id: number) => id ? t.stops[id - 1].name : t.origin
export const clock = (n: number) => (n >= 1440 ? '+' + Math.floor(n / 1440) + '天 ' : '') +
  String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
export const headcount = (t: Trip) => sum(t.stops.map(s => s.people))
export const sequence = (t: Trip) => t.stops.map((_, i) => i + 1)
export const idsOf = (s: Score, rules: Rules) => [0, ...s.order, ...(rules.back ? [0] : [])]
export const sequenceText = (t: Trip, s: Score, rules: Rules) => idsOf(s, rules).map(i => titleOf(t, i)).join(' → ')

function matrix(x: unknown, n: number, unit: string, max: number): number[][] {
  return list(x, n, n, unit + '矩阵的行').map((row, i) =>
    list(row, n, n, unit + '矩阵第 ' + (i + 1) + ' 行').map((v, j) =>
      whole(v, i === j ? 0 : 1, i === j ? 0 : max, unit + '矩阵 ' + (i+1) + ' 行 ' + (j+1) + ' 列')))
}

export function parseTrip(input: unknown): Trip {
  const obj = record(input, '行程')
  const origin = label(obj.origin, '起点', 16)
  const stops = list(obj.stops, 1, 8, '目的地').map((ss, i) => {
    const s = record(ss, '站点')
    return {
      name: label(s.name, '第 ' + (i + 1) + ' 站', 16),
      people: whole(s.people, 1, 60, '人数'),
      due: s.due === null ? null : whole(s.due, 0, 1440, '最迟到达分钟数'),
      dwell: whole(s.dwell, 0, 60, '停靠分钟数')
    }
  })
  const n = stops.length + 1
  ensure(new Set([origin, ...stops.map(s => s.name)]).size === n, '起点和各站点需使用不同名称，同站乘客请合并人数')
  const trip = {
    title: label(obj.title, '行程名称'), start: whole(obj.start, 0, 1439, '发车时刻'), origin,
    seats: whole(obj.seats, 1, 60, '可载人数'), stops,
    minutes: matrix(obj.minutes, n, '分钟', 1440),
    metres: obj.metres == null ? null : matrix(obj.metres, n, '米', 2000000)
  }
  ensure(headcount(trip) <= trip.seats, '共 ' + headcount(trip) + ' 人，超过 ' + trip.seats + ' 个乘客座位，请拆分班次或调整车辆')
  return trip
}

export function parseRules(input: unknown, t: Trip): Rules {
  const o = record(input, '策略')
  ensure(['time','km','people','fair'].includes(String(o.goal)) && typeof o.goal === 'string', '未知的排序方式')
  ensure(o.goal !== 'km' || t.metres, '按里程优化需要填写距离矩阵')
  ensure(typeof o.back === 'boolean' && typeof o.respect === 'boolean', '请检查返程和时限选项')
  let prev = 0
  const done = list(o.done, 0, t.stops.length, '已送站点').map(x => {
    const d = record(x, '已送记录')
    const id = whole(d.id, 1, t.stops.length, '已送站点编号')
    const arrival = whole(d.arrival, prev + 1, 50000, '已送站点到达时间')
    const ride = arrival - prev
    prev = arrival + t.stops[id-1].dwell
    return {id, arrival, ride}
  })
  const first = o.first === null ? null : whole(o.first, 1, t.stops.length, '优先站点')
  const locked = [...done.map(d=>d.id), ...(first == null ? [] : [first])]
  ensure(new Set(locked).size === locked.length, '已送和下一站存在重复')
  return {goal:o.goal as Goal, respect:o.respect, back:o.back, traffic:whole(o.traffic,50,300,'行车耗时百分比'), done, first}
}

const drive = (t: Trip, rules: Rules, i: number, j: number) => Math.ceil(t.minutes[i][j] * rules.traffic / 100)

/** Evaluate an ordering. The historical prefix uses recorded elapsed time.
 * Excess is relative to the original direct trip, held fixed across traffic simulations. */
export function score(t: Trip, rules: Rules, order: number[], legs?: Leg[]): Score {
  let from = 0, duration = 0, metres = 0, totalExtra = 0, maxExtra = 0, latePeople = 0, lateBy = 0, travel = 0
  for (let k=0; k < order.length + Number(rules.back); k++) {
    const to = order[k] ?? 0
    const s = t.stops[to - 1]
    const ride = rules.done[k]?.ride ?? drive(t, rules, from, to)
    const arrival = duration + ride
    const dwell = s?.dwell ?? 0
    const extra = to ? Math.max(0, arrival - t.minutes[0][to]) : 0
    const late = s?.due != null ? Math.max(0, arrival - s.due) : 0
    const m = t.metres?.[from][to] ?? 0
    if (legs) legs.push({from,to,ride,arrival,dwell,extra,late,metres:m,done:k < rules.done.length})
    duration = arrival + dwell
    travel += ride
    metres += m
    totalExtra += extra * (s?.people ?? 0)
    maxExtra = Math.max(maxExtra,extra)
    if (late) { latePeople += s.people; lateBy += late * s.people }
    from = to
  }
  return { order: order.slice(), duration, metres, totalExtra, maxExtra, latePeople, lateBy, travel }
}

export function legsOf(t: Trip, rules: Rules, s: Score): Leg[] {
  const legs: Leg[] = []
  score(t, rules, s.order, legs)
  return legs
}

/** Strict lexicographic tie-breaks replace arbitrary weighted sums. */
export function key(s: Score, rules: Rules): number[] {
  const a = rules.respect ? [s.latePeople,s.lateBy] : []
  if (rules.goal === 'fair') a.push(s.maxExtra)
  if (rules.goal === 'people') a.push(s.totalExtra)
  if (rules.goal === 'km') a.push(s.metres)
  a.push(s.duration, s.maxExtra, s.totalExtra, s.metres, ...s.order)
  return a
}

export function factorial(n: number): number { return n <= 1 ? 1 : n * factorial(n-1) }

export function solve(t: Trip, rules: Rules) {
  const trip = parseTrip(t)
  const opt = parseRules(rules, trip)
  const fixed = opt.done.map(d=>d.id)
  if (opt.first != null) fixed.push(opt.first)
  const free = sequence(trip).filter(id=>!fixed.includes(id))
  const order = [...fixed, ...free]
  const input = score(trip, opt, order)
  const nearest = fixed.slice(), remaining = free.slice()
  while (remaining.length) {
    const last = nearest.at(-1) ?? 0
    remaining.sort((a,b)=>drive(trip,opt,last,a) - drive(trip,opt,last,b) || a-b)
    nearest.push(remaining.shift()!)
  }
  const greedy = score(trip, opt, nearest)
  const candidates: { s: Score, k: number[] }[] = []
  let onTime = 0
  function search(at: number) {
    if (at === order.length) {
      const s = score(trip, opt, order)
      if (!s.latePeople) onTime++
      candidates.push({s,k:key(s,opt)})
      return
    }
    for (let i=at; i<order.length; i++) {
      ;[order[at],order[i]] = [order[i],order[at]]
      search(at+1)
      ;[order[at],order[i]] = [order[i],order[at]]
    }
  }
  search(fixed.length)
  candidates.sort((a,b)=>tupleCompare(a.k,b.k))
  const all = candidates.map(e=>e.s)
  const best = all[0]
  // 2-D Pareto set at identical best lateness priority, irrespective of display goal.
  const comparable = all.filter(s=>!opt.respect || (s.latePeople===best.latePeople && s.lateBy===best.lateBy))
  comparable.sort((a,b)=>a.duration-b.duration || a.maxExtra-b.maxExtra || a.totalExtra-b.totalExtra || a.metres-b.metres)
  let minExcess = Infinity
  const frontier = comparable.filter(s=>{
    if (s.maxExtra >= minExcess) return false
    minExcess = s.maxExtra
    return true
  })
  return {best,greedy,input,all,onTime,frontier}
}
