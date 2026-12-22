/** Rolling stock over identical synthetic demand sequences, each method owning its own inventory. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {sum} from '../src/common/check.ts'
import {csvText} from '../src/common/csv.ts'
import {audit,optimize} from '../src/stock/engine.ts'
import {inventory,post,propose,readJob,startNext} from '../src/stock/ledger.ts'
const length=a=>sum(a.map(x=>x.mm))
function demands(seed){
 let state=seed
 const random=n=>Math.floor((state=(Math.imul(state,1664525)+1013904223)>>>0)*n/4294967296)
 return Array.from({length:40},(_,chain)=>Array.from({length:12},(_,i)=>({
   title:'模拟序列 '+(chain+1)+' 第 '+(i+1)+' 单',material:'同截面条料',raw:3000,price:4800,trim:10,kerf:3,keep:300,flush:false,
   parts:Array.from({length:3+random(3)},(_,k)=>({name:'配件 '+(k+1),mm:270+5*random(290),count:1+random(4)}))
 })))
}
function run(orders,method,subtract,save){
 let job=null,fresh=0,product=0,loss=0,observedExtra=0,maxLots=0,proved=0
 const trace=[]
 for(const [i,d] of orders.entries()){
   const order={...d,offcuts:job?startNext(job).offcuts:[],...(method==='turnover'?{turnover:true}:{})}
   const opening=length(order.offcuts)
   const current={order,ledger:job?job.ledger:[],posted:false}
   const report=optimize(order,method==='greedy'?0:180000)
   const r=method==='greedy'?report.greedy:report.best
   assert.ok(audit(order,r))
   const proposed=propose(order,r,i+1)
   const measured=proposed.map(x=>({...x,measured:x.planned-subtract}))
   const discrepancy=sum(measured.map(x=>x.planned-(x.measured<order.keep?0:x.measured)))
   job=post(current,r,measured)
   if(method!=='greedy'){
     const restored=readJob(JSON.stringify({version:'stock/2',...job}),order)
     assert.deepEqual(restored,job)
     if(save&&i===1)writeFileSync('samples/余尺-'+(method==='best'?'两批结转演练':'周转结转演练')+'.json',JSON.stringify({version:'stock/2',...job},null,2)+'\n')
   }
   const closing=length(inventory(job))
   maxLots=Math.max(maxLots,inventory(job).length)
   assert.equal(opening+r.fresh*order.raw,closing+r.product+r.loss+discrepancy)
   loss+=r.loss+discrepancy;product+=r.product;fresh+=r.fresh;observedExtra+=discrepancy
   if(report.proven)proved++
   trace.push({opening,closing,fresh:r.fresh,product:r.product,loss:r.loss,discrepancy,bars:r.bars.map(b=>[b.mm,b.old?b.id:null,b.pieces,b.cuts,b.tail]),inventory:inventory(job)})
 }
 const end=length(inventory(job))
 assert.equal(product+end+loss,3000*fresh)
 return {fresh,product,loss,end,maxLots,observedExtra,proved,trace}
}
export function sequences(){
 for(const dir of ['samples','evidence'])mkdirSync(dir,{recursive:true})
 const archive=[],result=[]
 for(const [phase,seed] of [['initial',274009],['holdout',675019]])for(const gap of [0,5]){
   const orders=demands(seed)
   const rows=[]
   for(const [i,chain] of orders.entries()){
      const save=phase==='initial'&&i===0&&gap===5
      const a=run(chain,'best',gap,save)
      const b=run(chain,'greedy',gap,false)
      const c=run(chain,'turnover',gap,save)
      assert.equal(a.product,b.product)
      assert.equal(c.product,b.product)
      archive.push({phase,chain:i+1,gap,orders:chain,main:a.trace,greedy:b.trace,turnover:c.trace})
      rows.push({series:i+1,orders:chain.length,shortened_mm:gap,product:a.product,new_bars:a.fresh,greedy_bars:b.fresh,loss:a.loss,
       greedy_loss:b.loss,inventory:a.end,greedy_inventory:b.end,max_lots:Math.max(a.maxLots,b.maxLots,c.maxLots),proved:a.proved,
       rotating:c.fresh,rotating_loss:c.loss,rotating_inventory:c.end,rotating_proved:c.proved})
   }
   const total=k=>sum(rows.map(q=>q[k]))
   const totals=Object.fromEntries(['orders','product','new_bars','greedy_bars','loss','greedy_loss','inventory','greedy_inventory','proved','rotating','rotating_loss','rotating_inventory','rotating_proved'].map(k=>[k,total(k)]))
   const report={phase,seed,gap,series:rows.length,totals,maxLots:Math.max(...rows.map(t=>t.max_lots)),fewerBars:rows.filter(z=>z.new_bars<z.greedy_bars).length,
     moreBars:rows.filter(z=>z.new_bars>z.greedy_bars).length,lowerLoss:rows.filter(z=>z.loss<z.greedy_loss).length,
     higherLoss:rows.filter(z=>z.loss>z.greedy_loss).length,
     rotationFewer:rows.filter(z=>z.rotating<z.greedy_bars).length,rotationMore:rows.filter(z=>z.rotating>z.greedy_bars).length,
     rotationLessLoss:rows.filter(z=>z.rotating_loss<z.greedy_loss).length,rotationMoreLoss:rows.filter(z=>z.rotating_loss>z.greedy_loss).length}
   result.push(report)
   writeFileSync('evidence/stock-chains-'+(phase==='holdout'?'holdout-':'')+gap+'.csv',csvText([Object.keys(rows[0]),...rows.map(Object.values)]))
   console.log('stock-chains',report)
 }
 writeFileSync('evidence/stock-chains.json',JSON.stringify({result},null,2)+'\n')
 writeFileSync('evidence/stock-chains.json.gz',gzipSync(JSON.stringify(archive),{level:9}))
}
if(process.argv[1]?.endsWith('stock-sequences.mjs'))sequences()
