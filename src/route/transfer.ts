import data from '../../data/tlc-zone-times.json' with {type:'json'}
import {baseRules,solve} from './engine.ts'
import type {Trip} from './engine.ts'
import {csvText} from '../common/csv.ts'
import {ensure,sum} from '../common/check.ts'

export const source=data
export const locations=source.zones
export const zone=(k:number)=>locations[k].id
export type HeldOut={number:number;places:number[];proposed:number[];greedy:number[];january:number;janGreedy:number;
  viaProposed:number;viaGreedy:number;oracle:number;regret:number;difference:number}
export function sampleFromZones(number:number,places:number[]):Trip{
  const short=(j:number)=>'分区 '+zone(j)
  const minutes=places.map(i=>places.map(j=>Math.ceil(source.jan.seconds[i][j]/60)))
  return {title:'公开区间试算 '+number,seats:4,origin:short(places[0]),start:600,minutes,metres:null,
    stops:places.slice(1).map(k=>({name:short(k),people:1,dwell:1,due:null}))}
}
/** Select solely with Jan minutes. Evaluation uses unrounded Feb medians, in seconds. */
export function replayCase(number:number,places:number[]):HeldOut{
  const r=baseRules(),t=sampleFromZones(number,places)
  const result=solve(t,r)
  const feb=(order:number[])=>{
    let prev=places[0],total=0
    for(const id of order){
      const next=places[id]
      ensure(source.feb.counts[prev][next]>=source.minimum,'二月区间样本不足')
      total+=source.feb.seconds[prev][next]+60
      prev=next
    }
    return total
  }
  const proposed=result.best.order,greedy=result.greedy.order
  const viaProposed=feb(proposed),viaGreedy=feb(greedy)
  const oracle=Math.min(...result.all.map(q=>feb(q.order)))
  return {number,places,proposed,greedy,january:result.best.duration,janGreedy:result.greedy.duration,
    viaProposed,viaGreedy,oracle,regret:viaProposed-oracle,difference:viaGreedy-viaProposed}
}
export function allTasks(){
  const index=locations.map((_,i)=>i).sort((a,b)=>zone(a)-zone(b))
  const tasks:number[][]=[]
  // Input order is deterministic by numeric zone ID, independent of February observations.
  for(const start of index){
    const rest=index.filter(i=>i!==start)
    for(let i=0;i<rest.length-3;i++)for(let j=i+1;j<rest.length-2;j++)
      for(let k=j+1;k<rest.length-1;k++)for(let l=k+1;l<rest.length;l++)
        tasks.push([start,rest[i],rest[j],rest[k],rest[l]])
  }
  return tasks
}
export const describeRoute=(task:HeldOut,order:number[])=>[0,...order].map(k=>zone(task.places[k])).join(' → ')
export function summary(rows:HeldOut[]){
  const total=(field:'viaProposed'|'viaGreedy'|'oracle'|'january'|'janGreedy')=>sum(rows.map(a=>a[field]))
  const proposed=total('viaProposed'),greedy=total('viaGreedy')
  return {tasks:rows.length,better:rows.filter(a=>a.difference>0).length,worse:rows.filter(a=>a.difference<0).length,
    equal:rows.filter(a=>!a.difference).length,oracleMatches:rows.filter(a=>a.regret===0).length,
    janMinutes:total('january'),janGreedyMinutes:total('janGreedy'),febEstimatedSeconds:proposed,
    febGreedySeconds:greedy,febOracleSeconds:total('oracle'),improvementPct:(1-proposed/greedy)*100,
    maxSlower:Math.max(...rows.map(r=>-r.difference)),maxFaster:Math.max(...rows.map(r=>r.difference))}
}
export function transferCSV(rows:HeldOut[]){
  return csvText([['编号','起点区','四个终点区','一月推荐顺序','一月最近优先顺序','一月推荐分钟','一月最近优先分钟','二月推荐秒','二月最近优先秒','二月少用秒','事后二月最短秒','相距最短秒','来源'],
    ...rows.map(t=>[t.number,zone(t.places[0]),t.places.slice(1).map(zone).join(' / '),describeRoute(t,t.proposed),describeRoute(t,t.greedy),
      t.january,t.janGreedy,t.viaProposed,t.viaGreedy,t.difference,t.oracle,t.regret,'NYC TLC Yellow Taxi 2025-01 & 2025-02，聚合区间模拟'])])
}
