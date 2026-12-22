import {test} from 'node:test'
import assert from 'node:assert/strict'
import {baseRules, solve, key, legsOf, clock, parseTrip, parseRules, score, factorial} from '../src/route/engine.ts'
import {sampleTrip, graph, graphMode, roads, bridge} from '../src/route/network.ts'
import {tripCSV, fromCSV, fromOSRM, readTripFile, manifest,comparisonCSV} from '../src/route/io.ts'
import {readRows} from '../src/common/csv.ts'
import {tupleCompare} from '../src/common/check.ts'

test('四个终点逐一核算，公平方案与最短里程都能区别于最快方案',()=>{
 const t=sampleTrip(),r=baseRules(),s=solve(t,r)
 assert.equal(s.all.length,24)
 assert.equal(new Set(s.all.map(v=>v.order.join())).size,24)
 assert.deepEqual(s.best.order,[2,4,1,3])
 assert.deepEqual(s.frontier.map(x=>[x.duration,x.maxExtra]),[[41,31],[43,23]])
 assert.equal(s.best.travel,37)
 assert.equal(s.best.metres,13620)
 assert.equal(s.input.duration,67)
 assert.equal(s.greedy.duration,41)
 assert.equal(solve(t,{...r,goal:'km'}).best.metres,13410)
 assert.equal(solve(t,{...r,goal:'fair'}).best.maxExtra,23)
 assert.deepEqual(legsOf(t,r,s.best).map(l=>l.arrival),[7,19,28,40])
 assert.equal(readRows(manifest(t,r,s.best)).length,5)
 assert.equal(readRows(comparisonCSV(t,r,s.all)).length,25)
})

test('所有展示路段均可还原出相同的行车分钟和米数，封桥时不会穿越封闭路段',()=>{
 for(const [k,g] of graph.entries()) for(const [i,row] of g.via.entries()) for(const [j,path] of row.entries()){
   let min=0, m=0
   assert.equal(path[0],i);assert.equal(path.at(-1),j)
   path.slice(1).forEach((b,e)=>{
     const a=path[e]
     const edge=roads.find(([x,y])=>(a===x&&b===y)||(b===x&&a===y))
     assert.ok(edge)
     if(k) assert.equal(bridge(a,b),false)
     min+=edge[0]===a?edge[2]:edge[3]
     m+=edge[4]
   })
   assert.equal(min,g.min[i][j]);assert.equal(m,g.m[i][j])
 }
 const t=sampleTrip(4,true)
 assert.equal(graphMode(t),1)
 assert.deepEqual(solve(t,baseRules()).best.order,[2,3,1,4])
 t.minutes[1][2]++
 assert.equal(graphMode(t),-1)
})

test('八站穷尽排序，固定下一站，已走路段不被后续拥堵改写',()=>{
 const r=baseRules(),t=sampleTrip(8),plan=solve(t,r)
 assert.equal(plan.all.length,40320)
 assert.equal(plan.onTime,0);assert.equal(plan.best.latePeople,1)
 const done=[{id:3,arrival:10,ride:10}]
 const opt={...r,done,first:5,traffic:150,back:true}
 const other=solve(t,opt)
 assert.equal(other.all.length,factorial(6))
 for(const s of other.all) assert.deepEqual(s.order.slice(0,2),[3,5])
 const legs=legsOf(t,opt,other.best)
 assert.equal(legs[0].arrival,10)
 assert.equal(legs[1].ride,Math.ceil(t.minutes[3][5]*1.5))
 assert.equal(legs.at(-1).to,0)
 assert.equal(legs.at(-1).arrival,other.best.duration)
 assert.throws(()=>parseRules({...opt,first:3},t),/重复/)
 assert.throws(()=>parseRules({...opt,done:[...done,{id:4,arrival:11}]},t),/到达/)
 assert.equal(clock(1502),'+1天 01:02')
})

test('单站返程、时限恰好、历史记录及加权人数',()=>{
 const t=sampleTrip(1),r={...baseRules(),back:true}
 t.stops[0]={name:'北站', people:4, dwell:3, due:19}
 const s=solve(t,r).best
 assert.equal(s.latePeople,0); assert.equal(s.duration,41)
 const done=[{id:1,ride:22,arrival:22}]
 const after=solve(t,{...r,done}).best
 assert.equal(after.latePeople,4); assert.equal(after.lateBy,12)
 assert.equal(after.totalExtra,12)
 assert.equal(after.maxExtra,3)
 assert.equal(after.duration,44)
})

test('倒序时间、负值、缺站、超员、重复站与不完整数据必须明确拒绝',()=>{
 const t=sampleTrip()
 assert.throws(()=>parseTrip({...t,seats:3}),/座位/)
 assert.throws(()=>parseTrip({...t,origin:t.stops[0].name}),/不同/)
 assert.throws(()=>parseTrip({...t,stops:[]}),/目的地/)
 assert.throws(()=>parseTrip({...t,minutes:[[0]]}),/矩阵/)
 assert.throws(()=>parseRules({...baseRules(),traffic:0},t),/百分比/)
 t.minutes[1][2]=-20
 assert.throws(()=>solve(t,baseRules()),/矩阵/)
})

test('导入 CSV、OSRM 与完整项目文件，拒绝不可达和替代值',()=>{
 const t=sampleTrip(); t.stops[1].name='路口, "乙"'
 const csv=tripCSV(t)
 assert.deepEqual(fromCSV(csv).stops,t.stops)
 assert.deepEqual(fromCSV(csv).minutes,t.minutes)
 assert.equal(fromCSV(csv).metres,null)
 assert.throws(()=>fromCSV(csv.replace('19,7,9,17','19,7,,17')),/填写/)
 const opt={...baseRules(),done:[{id:2,arrival:8,ride:8}]}
 assert.deepEqual(readTripFile(JSON.stringify({version:'route/1',trip:t,rules:opt})),{trip:t,rules:opt})
 const o={durations:[[0,61],[27.9,0]],distances:[[0,1450.2],[741,0]]}
 assert.deepEqual(fromOSRM(o).minutes,[[0,2],[1,0]])
 assert.equal(fromOSRM(o).metres[0][1],1451)
 assert.throws(()=>fromOSRM({durations:[[0,null],[30,0]]}),/不可达/)
 assert.throws(()=>fromOSRM({...o,fallback_speed_cells:[[0,1]]}),/替代/)
 assert.throws(()=>fromOSRM({durations:[[0,0],[0,0]]}),/站点/)
 assert.throws(()=>parseRules({...baseRules(),goal:'km'},fromCSV(csv)),/里程/)
})

test('重排后的每个候选都和逐段复算一致，遵守到达优先级',()=>{
 const t=sampleTrip(6)
 for (const goal of ['time','km','fair','people']) for (const respect of [true,false]){
   const r={...baseRules(),goal,respect}
   const {all}=solve(t,r)
   for (let i=0;i<all.length;i++){
     const current=all[i]
     assert.deepEqual(score(t,r,current.order),current)
     if (i>0) assert.ok(tupleCompare(key(all[i-1],r),key(current,r))<=0)
   }
 }
})
