import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {backtest,forecast,defaultPolicy,metrics,parseSeries,parsePolicy,validDate,shift,loss,refill} from '../src/meal/engine.ts'
import {campus,parseMealFile,seriesCSV,seriesFromCSV,resultsCSV,credit} from '../src/meal/io.ts'
import {readRows} from '../src/common/csv.ts'
const p=defaultPolicy(), campusDays=campus().days
const target={date:'2026-12-22',booked:480,adjust:0}
test('平稳序列、冷启动、供餐上限和缺失预报均有明确处理',()=>{
 const ds=Array.from({length:16},(_,i)=>({date:shift('2026-10-01',i),booked:95,actual:90,flag:'normal'}))
 assert.equal(forecast(ds,target,p).qty,475)
 assert.equal(forecast(ds,{...target,booked:null},p).qty,90)
 assert.equal(forecast(ds,target,{...p,cap:441,batch:15}).qty,435)
 assert.equal(forecast(ds.map(d=>({...d,booked:null})),target,p).method,'history')
 assert.throws(()=>forecast(ds.slice(0,7),target,p),/至少/)
 assert.throws(()=>parsePolicy({...p,cap:9,batch:10}),/产能/)
})

test('篡改目标日和未来实到数，不得改变目标日建议或之前的滚动预测',()=>{
 const selected='2026-11-20'
 const altered=campusDays.map(d=>d.date>=selected?{...d,actual:901}:d)
 const request={...target,date:selected}
 assert.deepEqual(forecast(altered,request,p),forecast(campusDays,request,p))
 const a=backtest(campusDays,p,'2026-10-15',selected)
 const b=backtest(altered,p,'2026-10-15',selected)
 assert.deepEqual(a.map(d=>d.qty),b.map(d=>d.qty))
 assert.notEqual(a.at(-1).actual,b.at(-1).actual)
 const revised=campusDays.map(d=>d.flag!=='normal'?{...d,actual:0}:d)
 assert.deepEqual(forecast(revised,target,p),forecast(campusDays,target,p))
})

test('整批加权损失最优性与约束，逐一遍历可用备餐量验证',()=>{
 for(const penalty of [1,2,4,7]) for(const surplus of [1,2,3]) for(const batch of [1,9,24,100]){
   const opt={...p,penalty,surplus,batch,cap:605}
   const f=forecast(campusDays,target,opt)
   const objective=n=>f.points.reduce((x,pt)=>x+pt.weight*loss(n,pt.value,penalty,surplus),0)
   for(let k=0;k<=605;k+=batch) assert.ok(objective(f.qty)<=objective(k)+1e-7)
   assert.equal(f.qty%batch,0);assert.equal(f.first+f.reserve,f.qty)
   assert.ok(f.low<=f.mid&&f.mid<=f.high)
 }
})

test('分批补餐上限、手工增减与售罄提示',()=>{
 const f=forecast(campusDays,target,p)
 assert.equal(f.recentSold,1)
 assert.equal(forecast(campusDays,{...target,adjust:-22},p).qty,f.qty-22)
 assert.equal(refill(f,p,0,0).extra,0)
 const step=refill(f,p,f.first,f.reserve+9)
 assert.equal(step.extra,f.reserve);assert.equal(step.unfilled,9)
 assert.throws(()=>refill(f,p,f.first+1,10),/首批/)
})

test('格式校验、重复日期、CSV 与项目文件往返',()=>{
 assert.equal(validDate('2024-02-29'),'2024-02-29')
 assert.throws(()=>validDate('2026-02-29'),/日期/)
 assert.throws(()=>parseSeries({title:'测试',days:[campusDays[0],campusDays[0]]}),/同一日/)
 const z=campus()
 assert.deepEqual(seriesFromCSV(seriesCSV(z)).days,z.days)
 const s={series:z,policy:p,request:target}
 assert.deepEqual(parseMealFile(JSON.stringify({version:'meal/1',...s}),p),s)
 assert.throws(()=>seriesFromCSV('日期,预报份数,实到份数,状态\n2026-09-22,45,45,停餐'),/停餐/)
 const a=backtest(campusDays,p,'2026-10-01',target.date)
 assert.equal(readRows(resultsCSV(a,p)).length,a.length+1)
 const stats=metrics(a,'qty',1)
 assert.equal(stats.cost,stats.over+stats.short)
 assert.ok(stats.coverage>=0&&stats.coverage<=1)
})

test('公开数据归档校验、入组和固定 2019 测试集边界',()=>{
 const raw=readFileSync('src/meal/nantes.json')
 const meta=JSON.parse(readFileSync('src/meal/nantes-source.json'))
 assert.equal(createHash('sha256').update(raw).digest('hex'),meta.sha256_extract)
 const groups=JSON.parse(raw)
 assert.equal(groups.length,88)
 let days=0
 for (const group of groups){
  assert.ok(group.days.filter(d=>d[0]<'2019-01-01').length>=60)
  assert.ok(group.days.every((d,i)=>d[1]>0 && d[2]>0 && (i===0||d[0]>group.days[i-1][0])))
  days+=group.days.filter(d=>d[0]>='2019-01-01').length
 }
 assert.equal(days,11629)
})

test('提前 21 天锁定历史，决策日及以后改动实到不会改变决定',()=>{
 const q={...p,lead:21},r={date:'2026-12-19',booked:420,adjust:0}
 const cutoff=shift(r.date,-21)
 const changed=campusDays.map(d=>d.date>=cutoff&&d.flag==='normal'?{...d,actual:9999,booked:1}:d)
 const original=forecast(campusDays,r,q)
 assert.deepEqual(forecast(changed,r,q),original)
 assert.equal(original.cutoff,'2026-11-28')
 assert.ok(original.points.every(d=>d.date<cutoff))
 assert.throws(()=>parsePolicy({...q,lead:-1}),/提前/)
 assert.equal(parsePolicy({...q,lead:undefined}).lead,0)
 const a=backtest(campusDays,q,'2026-09-01','2026-12-21')
 for(const d of a){
   assert.equal(d.cutoff,shift(d.date,-q.lead))
   assert.ok(d.lastUsed<d.cutoff)
   const f=forecast(campusDays,{date:d.date,booked:d.booked,adjust:0},q)
   assert.deepEqual([d.qty,d.base,d.simple],[f.qty,f.base,f.simple])
 }
})
test('公开来源在带注释 CSV、旧版 JSON 和回测导出中均可追溯',()=>{
 const example={...campus(),title:'来源字段测试'}
 assert.equal(parseMealFile(seriesCSV(example,'nantes'),p).origin,'nantes')
 assert.equal(parseMealFile(seriesCSV(example,'synthetic'),p).origin,'synthetic')
 assert.equal(parseMealFile(seriesCSV(example),p).origin,undefined)
 const old={version:'meal/1',series:example,policy:p,request:target,source:{source:'Ville de Nantes'}}
 assert.equal(parseMealFile(JSON.stringify(old),p).origin,'nantes')
 const first=readRows(resultsCSV(backtest(campusDays,p,'2026-10-01',target.date),p,'nantes'))[1]
 assert.equal(first.at(-1),credit)
})
