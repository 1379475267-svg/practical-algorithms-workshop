import {test} from 'node:test'
import assert from 'node:assert/strict'
import {allTasks,replayCase,sampleFromZones,source,summary,transferCSV} from '../src/route/transfer.ts'
import {baseRules,solve} from '../src/route/engine.ts'
import {readRows} from '../src/common/csv.ts'
test('仅用一月生成任务，二月只对固定顺序打分',()=>{
 const tasks=allTasks()
 assert.equal(tasks.length,3960)
 assert.equal(new Set(tasks.map(z=>z.join('/'))).size,3960)
 assert.equal(source.jan.missing+source.feb.missing,0)
 const before=replayCase(1,tasks[0])
 assert.equal(before.difference,-21.5)
 const [a,b]=[tasks[0][0],tasks[0][before.proposed[0]]]
 const saved=source.feb.seconds[a][b]
 try{
    source.feb.seconds[a][b]+=2400
    const after=replayCase(1,tasks[0])
    assert.deepEqual(before.proposed,after.proposed)
    assert.equal(after.january,before.january)
    assert.equal(after.viaProposed,before.viaProposed+2400)
 }finally{source.feb.seconds[a][b]=saved}
})
test('逐项检查跨月四站样本、持平与退步总数和 CSV',()=>{
 const tasks=allTasks()
 const rows=tasks.map((places,i)=>replayCase(i+1,places))
 const s=summary(rows)
 assert.deepEqual([s.tasks,s.better,s.equal,s.worse,s.oracleMatches],[3960,1582,2277,101,3525])
 assert.ok(rows.every(t=>t.regret>=0&&t.viaGreedy>=t.oracle&&t.january<=t.janGreedy))
 assert.equal(readRows(transferCSV(rows)).length,3961)
 const t=rows[3670]
 assert.equal(t.difference,-320.5)
 assert.deepEqual(solve(sampleFromZones(t.number,t.places),baseRules()).best.order,t.proposed)
})
