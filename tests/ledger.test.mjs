import {test} from 'node:test'
import assert from 'node:assert/strict'
import { optimize } from '../src/stock/engine.ts'
import { stockSample } from '../src/stock/io.ts'
import { inventory,propose,post,undo,freshJob,readJob,historyCSV,startNext } from '../src/stock/ledger.ts'
import {readRows,exportJSON,MAX_FILE} from '../src/common/csv.ts'

test('库存按实测值结转，低于阈值不入库，禁止重复登记并能撤销',()=>{
 const o=stockSample(), job=freshJob(o)
 const {best}=optimize(o)
 const rows=propose(o,best,1)
 assert.deepEqual(rows.map(x=>x.planned),[364,364])
 rows[0].measured=291;rows[1].measured=351
 const posted=post(job,best,rows)
 assert.deepEqual(inventory(posted),[{id:'R01-02',mm:351}])
 assert.throws(()=>post(posted,best,rows),/重复/)
 assert.deepEqual(undo(posted),job)
 assert.throws(()=>undo(job),/撤销/)
 assert.equal(readRows(historyCSV(posted.ledger)).length,6)
 assert.deepEqual(readJob(JSON.stringify({version:'stock/2',...posted}),o),posted)
 const next=startNext(posted)
 assert.deepEqual(next.offcuts,inventory(posted))
 assert.equal(next.material,o.material)
 const newJob={order:{...next,parts:[{name:'支脚',mm:320,count:1}]},posted:false,ledger:posted.ledger}
 const nextPlan=optimize(newJob.order).best
 assert.equal(nextPlan.fresh,0)
 const after=post(newJob,nextPlan,propose(newJob.order,nextPlan,2))
 assert.equal(after.ledger.length,2)
 assert.deepEqual(inventory(after),[])
})

test('未使用库存不变，拒绝无效实测值和不守恒导入',()=>{
 const o=stockSample();o.offcuts.push({id:'余料42',mm:300})
 const job=freshJob(o),best=optimize(o).best,rows=propose(o,best,1)
 rows[0].measured=380
 assert.throws(()=>post(job,best,rows),/超过/)
 rows[0].measured=364
 const v=post(job,best,rows)
 assert.deepEqual(inventory(v)[0],o.offcuts.at(-1))
 v.ledger[0].inventory[0].mm=311
 assert.throws(()=>readJob(JSON.stringify({version:'stock/2',...v}),o),/守恒/)
})

test('导入会先检查可排性，审批过的尾长和采购根数必须能由本单还原',()=>{
 const o=stockSample(),broken={...o,parts:[{name:'超长',mm:3000,count:1}]}
 assert.throws(()=>readJob('类型,名称或编号,毫米,数量\n零件,超长,3000,1',o),/无法排入/)
 for(const v of [{version:'stock/1',order:broken},{version:'stock/2',...freshJob(broken)}]){
   assert.throws(()=>readJob(JSON.stringify(v),o),/无法排入/)
 }
 const s=optimize(o).best
 const posted=post(freshJob(o),s,propose(o,s,1))
 const file={version:'stock/2',...posted}
 file.ledger[0].fresh++
 assert.throws(()=>readJob(JSON.stringify(file),o),/末次出库/)
 file.ledger[0].fresh--
 file.ledger[0].receipts[0].planned++
 assert.throws(()=>readJob(JSON.stringify(file),o),/末次留用/)
})

test('库存沿用 96 根，避免新料与自定义库存重号，超界有解释',()=>{
 const order=stockSample()
 order.parts=[{name:'一件',mm:2800,count:1}]
 order.offcuts=Array.from({length:96},(_,i)=>({id:i===0?'新料 01':'R'+i,mm:500}))
 const s=optimize(order).best
 assert.equal(s.bars[0].id,'新料 02')
 const j=post(freshJob(order),s,[])
 assert.deepEqual(inventory(j),order.offcuts)
 assert.deepEqual(readJob(JSON.stringify({version:'stock/2',...j}),order),j)
 order.parts[0].mm=2200
 assert.throws(()=>propose(order,optimize(order).best,1),/超过 96/)
})

test('连续周转的登记、批次模式、导出与继承，旧任务默认单笔节料',()=>{
 const o={...stockSample(),turnover:true}
 const s=optimize(o).best
 const job=post(freshJob(o),s,propose(o,s,1))
 const file={version:'stock/2',...job}
 assert.deepEqual(readJob(exportJSON(file),o),job)
 assert.equal(startNext(job).turnover,true)
 assert.equal(readRows(historyCSV(job.ledger))[1][3],'连续周转')
 assert.equal(readJob(exportJSON({version:'stock/1',order:stockSample()}),o).order.turnover,undefined)
 job.ledger[0].turnover=false
 assert.throws(()=>readJob(exportJSON(file),o),/优化方式/)
})
test('长台账按 UTF-8 字节数自动紧凑导出',()=>{
 const v=Array(60000).fill({id:'材料编号',mm:1245})
 assert.ok(Buffer.byteLength(JSON.stringify(v,null,2))>MAX_FILE)
 assert.ok(Buffer.byteLength(exportJSON(v))<=MAX_FILE)
 assert.deepEqual(JSON.parse(exportJSON(v)),v)
})
