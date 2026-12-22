import {test} from 'node:test'
import assert from 'node:assert/strict'
import {campus,parseMealFile} from '../src/meal/io.ts'
import {defaultPolicy} from '../src/meal/engine.ts'
import {planRecord,compareTrials,readTrials,trialCSV} from '../src/meal/trial.ts'
import {readRows} from '../src/common/csv.ts'
function example(){
 return {series:campus(),request:{date:'2026-12-22',booked:480,adjust:0},policy:{...defaultPolicy(),batch:5}}
}
test('餐前对照和已用样本不受后续更改影响，实到补登后计算绝对偏差',()=>{
 const s=example()
 const trial=planRecord(s,492,'2026-12-22',true)
 s.trials=[trial]
 assert.equal(trial.model,465)
 assert.equal(compareTrials(s).stats.n,0)
 assert.throws(()=>planRecord(s,490),/已有/)
 s.policy.penalty=4
 const when=trial.training.at(-1).date
 s.series.days.find(d=>d.date===when).actual+=100
 assert.equal(compareTrials(s).rows[0].sampleChanged,true)
 s.series.days.push({date:'2026-12-22',booked:480,actual:468,flag:'normal'})
 trial.actualOn='2026-12-22'
 const stats=compareTrials(s).stats
 assert.deepEqual(stats,{n:1,model:3,manual:24,won:1,ties:0})
 const saved=parseMealFile(JSON.stringify({version:'meal/1',...s}),s.policy)
 assert.deepEqual(saved.trials[0],trial)
 assert.equal(saved.trials[0].model,465)
 assert.equal(readRows(trialCSV(saved,'内部测试'))[1][17],'468')
})
test('不合并演练、补记、非正常日和预定日期不一致的记录',()=>{
 const s=example()
 assert.throws(()=>planRecord(s,NaN),/人工计划量/)
 s.trials=[{...planRecord(s,480,'2026-12-22',true),actualOn:'2026-12-22'}]
 const d={date:'2026-12-22',booked:480,actual:478,flag:'normal'}
 s.series.days.push(d)
 assert.equal(compareTrials(s).stats.n,1)
 assert.equal(compareTrials({...s,revealed:[d.date]}).stats.n,0)
 for(const attrs of [{actualOn:'2026-12-21'},{actualOn:undefined},{manualFirst:undefined},{manualFirst:false}]){
   assert.equal(compareTrials({...s,trials:[{...s.trials[0],...attrs}]}).stats.n,0)
 }
 for(const origin of ['synthetic','nantes'])assert.equal(compareTrials({...s,origin}).stats.n,0)
 for(const savedOn of ['2026-12-21','2026-12-23'])assert.equal(compareTrials({...s,trials:[{...s.trials[0],savedOn}]}).stats.n,0)
 for(const flag of ['sold','closed','special']){
  d.flag=flag
  const result=compareTrials(s)
  assert.equal(result.stats.n,0);assert.equal(result.rows[0].modelError,null)
 }
 s.trials=[]
 assert.throws(()=>planRecord(s,480),/已有实到/)
})
test('直接揭晓状态随文件保持，已看建议不能登记为先报人工',()=>{
 const s=example()
 s.revealed=[s.request.date]
 const saved=parseMealFile(JSON.stringify({version:'meal/1',...s}),s.policy)
 assert.deepEqual(saved.revealed,s.revealed)
 const t=planRecord(saved,470,'2026-12-22',true)
 assert.ok(!t.manualFirst)
 assert.throws(()=>readTrials([{...t,manualFirst:'yes'}]),/顺序/)
 assert.throws(()=>readTrials([{...t,actualOn:'2026-02-30'}]),/日期/)
})
test('留存复算拒绝重复日期、未来样本和与记录不符的建议值',()=>{
 const s=example()
 s.policy.lead=21
 const t=planRecord(s,480,'2026-12-01')
 assert.ok(t.training.every(d=>d.date<'2026-12-01'))
 assert.deepEqual(readTrials([t]),[t])
 assert.throws(()=>readTrials([t,t]),/重复/)
 assert.throws(()=>readTrials([{...t,model:t.model-1}]),/复算不符/)
 t.training.at(-1).date='2026-12-01'
 assert.throws(()=>readTrials([t]),/决策日之前/)
})
