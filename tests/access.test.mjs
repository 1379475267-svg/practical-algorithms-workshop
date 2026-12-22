import {test} from 'node:test'
import assert from 'node:assert/strict'
import {school,minimal} from '../src/access/examples.ts'
import {parseCampus,portfolio,planFor,trace,checks,stale,works} from '../src/access/engine.ts'
import {initialSession,readPlan,table,snapshot,resultCSV,alternativesCSV} from '../src/access/io.ts'
import {readRows} from '../src/common/csv.ts'
import {syntheticCampus} from '../scripts/access-cases.mjs'

test('两段配合、优先目标、预算阈值与逐段挑选',()=>{
 const d=portfolio(school),p=planFor(d,12000,'trips')
 assert.deepEqual([d.now.served,d.total,d.actions.length,d.all.length],[27,98,5,32])
 assert.equal(d.all[1].served,27);assert.equal(d.all[2].served,27)
 assert.deepEqual([p.best.mask,p.best.served,p.best.pairs,p.greedy.served],[3,77,4,48])
 assert.equal(planFor(d,12000,'pairs').best.mask,12)
 assert.equal(planFor(d,11999,'trips').best.served,48)
 assert.equal(p.next.cost,15500)
 assert.equal(planFor(d,19500,'trips').best.served,98)
 assert.deepEqual(trace(school,p.best,0,3),{metres:360,nodes:[0,1,2,3],edgeIds:[0,7,8]})
 assert.equal(trace(school,d.now,0,3),null)
 assert.equal(works(391,school.needs[3]),false)
 assert.equal(works(390,school.needs[3]),true)
 assert.deepEqual(checks(school,p.best),[{id:13,extra:10,connections:2},{id:12,extra:0,connections:0}])
 assert.throws(()=>planFor(d,-1,'trips'),/预算/)
 assert.equal(portfolio(minimal()).all.length,1)
})
test('核验有效期边界、重复路段、缺失记录和无效日均按约束处理',()=>{
 const s=structuredClone(school),e=s.links[0]
 e.checked='2026-09-23';assert.equal(stale(s,e),false)
 e.checked='2026-09-22';assert.equal(stale(s,e),true)
 e.checked='';assert.throws(()=>parseCampus(s),/核验日期/)
 e.checked='2026-12-24';assert.throws(()=>parseCampus(s),/晚于/)
 e.checked='2026-02-29';assert.throws(()=>parseCampus(s),/日期格式/)
 e.checked=s.asOf;s.links.push({...e,b:e.a,a:e.b})
 assert.throws(()=>portfolio(s),/双向路段/)
 s.links.pop();e.cost=500;assert.throws(()=>parseCampus(s),/障碍段/)
})
test('片区 CSV、完整 JSON、超预算试选和导出表往返',()=>{
 const s=structuredClone(school)
 s.links[0].note='站牌,"两端"'
 const p=initialSession(s)
 assert.deepEqual(readPlan(table(p)),p)
 assert.deepEqual(readPlan(table(initialSession(school)).replaceAll(',', '\t')),initialSession(school))
 const q={...p,custom:31,selected:3,target:'pairs'}
 assert.deepEqual(readPlan(JSON.stringify(snapshot(q))),q)
 assert.throws(()=>readPlan(JSON.stringify(snapshot({...q,custom:32}))),/编号/)
 assert.throws(()=>readPlan(table(p).replace('有障碍','未知')),/通行状态/)
 const db=portfolio(s),r=planFor(db,12000,'trips')
 assert.equal(readRows(resultCSV(p,db,r.best)).length,9)
 assert.equal(readRows(alternativesCSV(db,p.budget,p.target,r.feasible)).length,r.feasible.length+1)
})
test('多组随机图，逐子集用 Dijkstra 核对所有需求，并验证预算阈值',()=>{
 for(let index=0;index<12;index++){
   const {campus:s}=syntheticCampus(index),db=portfolio(s)
   for(const b of db.all){
     b.lengths.forEach((m,i)=>{
       const t=s.needs[i],path=trace(s,b,t.from,t.to)
       assert.equal(path?.metres??null,m)
       if(path)assert.equal(path.edgeIds.reduce((z,j)=>z+s.links[j].metres,0),m)
     })
   }
   for(const target of ['trips','pairs']){
     const steps=planFor(db,0,target).steps
     for(const [i,b] of steps.entries()){
       assert.equal(planFor(db,b.cost,target).best,b)
       if(i)assert.equal(planFor(db,b.cost-1,target).best,steps[i-1])
     }
   }
 }
})
