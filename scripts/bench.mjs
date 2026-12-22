/** Deterministic challenge sets. Node >=22.18. No external solver is called here. */
import {writeFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {cpus} from 'node:os'
import assert from 'node:assert/strict'
import {csvText} from '../src/common/csv.ts'
import {sum} from '../src/common/check.ts'
import {solve,baseRules,clock,legsOf,sequenceText} from '../src/route/engine.ts'
import {sampleTrip} from '../src/route/network.ts'
import {tripCSV} from '../src/route/io.ts'
import {optimize,audit} from '../src/stock/engine.ts'
import {orderCSV,stockSample} from '../src/stock/io.ts'
import {catalogue,experiments,fixedPolicy,reference,predictSite,scores,siteScore} from '../src/meal/library.ts'
import {seriesCSV,campus} from '../src/meal/io.ts'
import {runAccess} from './access-bench.mjs'
import {transferStudy} from './transfer-bench.mjs'

for(const d of ['evidence','samples'])mkdirSync(d,{recursive:true})
const json=(name,x)=>writeFileSync(name,JSON.stringify(x,null,2)+'\n')
const data=(name,x)=>writeFileSync('evidence/'+name+'.json.gz',gzipSync(JSON.stringify(x),{level:9}))
const table=(name,rows)=>writeFileSync('evidence/'+name+'.csv',csvText(rows))
const rand=(seed)=>n=>Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)*n/4294967296)
const avg=a=>sum(a)/a.length
const len=(rows,key)=>sum(rows.map(r=>r[key]))
const quant=(arr,q)=>arr.slice().sort((a,b)=>a-b)[Math.min(arr.length-1,Math.floor(arr.length*q))]
const pc=(before,after)=>Math.round((1-after/before)*10000)/100
const limit=process.argv.slice(2)
const run=name=>!limit.length||limit.includes(name)
if(run('access'))runAccess()
if(run('route')||run('transfer'))transferStudy()
const perf={node:process.version,cpu:cpus()[0]?.model,platform:process.platform,arch:process.arch}
const rngRoute=rand(20261221),rngStock=rand(20261222)
const choose=(r,values)=>values[r(values.length)]
const duration=(ms)=>Math.round(ms*1000)/1000

function syntheticTrip(index){
 const n=3+index%6, r=rngRoute
 const points=Array.from({length:n+1},()=>[r(85),r(85)])
 const metres=points.map(([x,y],i)=>points.map(([p,q],j)=>i===j?0:300+Math.round(Math.hypot(x-p,y-q)*87)+r(430)))
 const minutes=metres.map(row=>row.map(m=>m?Math.ceil(m/(360+r(290)))+r(4):0))
 for(let k=0;k<=n;k++)for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
   const x=minutes[i][k]+minutes[k][j], m=metres[i][k]+metres[k][j]
   if(x<minutes[i][j]||(x===minutes[i][j]&&m<metres[i][j])){
     minutes[i][j]=x;metres[i][j]=m
   }
 }
 const stops=points.slice(1).map((_,i)=>({name:'站点 '+(i+1),people:1+r(3),dwell:r(4),due:r(10)<5?minutes[0][i+1]+r(6*n+2):null}))
 return {origin:'调度点',title:'合成班次 '+(index+1),seats:24,start:450,stops,minutes,metres}
}
function syntheticOrder(index){
 const r=rngStock
 const raw=choose(r,[2000,3000,6000])
 return {title:'合成订单 '+(index+1),material:'同截面定尺',price:raw*2,raw,
   trim:choose(r,[0,5,10]),kerf:choose(r,[0,2,3,4]),keep:choose(r,[100,200,300,450]),flush:r(2)===1,
   offcuts:Array.from({length:r(4)},(_,i)=>({id:'X'+i,mm:200+5*r(Math.floor((raw-400)/5))})),
   parts:Array.from({length:3+r(4)},(_,i)=>({name:'P'+i,mm:Math.round(raw*(0.07+r(58)*0.01)/5)*5,count:1+r(4)}))}
}

if(run('route')){
 const st=performance.now(),cases=[],list=[],latency={}
 for(let i=0;i<240;i++){
   const t=syntheticTrip(i)
   const n=t.stops.length
   const r={...baseRules(),back:Math.floor(i/6)%3===0}
   const tic=performance.now()
   const free=solve(t,{...r,respect:false})
   ;(latency[n]??=[]).push(performance.now()-tic)
   const aware=solve(t,r)
   const fair=aware.frontier.at(-1)
   assert.ok(free.best.duration<=free.greedy.duration&&free.best.duration<=free.input.duration)
   assert.ok(aware.best.latePeople<=aware.greedy.latePeople)
   list.push({case:i+1,n,back:Number(r.back),input:free.input.duration,greedy:free.greedy.duration,fast:free.best.duration,
     fastLate:free.best.latePeople,greedyLate:aware.greedy.latePeople,aware:aware.best.duration,awareLate:aware.best.latePeople,
     worst:aware.best.maxExtra,fairWorst:fair.maxExtra,fair:fair.duration,allOnTime:aware.onTime})
   cases.push({trip:t,rules:r,best:aware.best,fair})
   if(n===6&&i>=3&&i<9)json('samples/归线-六站接驳.json',{version:'route/1',trip:t,rules:r})
 }
 const totals=Object.fromEntries(Object.keys(list[0]).slice(3,-1).map(k=>[k,len(list,k)]))
 const trade=list.filter(r=>r.worst>r.fairWorst)
 const summary={seed:20261221,n:list.length,perSize:40,back:list.filter(r=>r.back).length,totals,
  fasterThanGreedy:list.filter(r=>r.fast<r.greedy).length,tieWithGreedy:list.filter(r=>r.fast===r.greedy).length,
  percentVsInput:pc(totals.input,totals.fast),percentVsGreedy:pc(totals.greedy,totals.fast),
  fewerLateThanGreedy:list.filter(r=>r.awareLate<r.greedyLate).length,allOnTimePossible:list.filter(r=>r.allOnTime>0).length,
  tradeCount:trade.length,tradeMeanCost:avg(trade.map(r=>r.fair-r.aware)),tradeMeanSaved:avg(trade.map(r=>r.worst-r.fairWorst)),
  runtime:{...perf,msBySize:Object.fromEntries(Object.entries(latency).map(([k,a])=>[k,{median:duration(quant(a,.5)),p95:duration(quant(a,.95))}])),elapsedSec:(performance.now()-st)/1000}}
 const t=sampleTrip(),r=baseRules()
 const tour=['time','fair','people','km'].map(goal=>{
  const a=solve(t,{...r,goal})
  return {goal,order:sequenceText(t,a.best,r),time:a.best.duration,metres:a.best.metres,max:a.best.maxExtra,
    possible:a.onTime,greedyTime:a.greedy.duration,input:a.input.duration,arrival:legsOf(t,r,a.best).map(l=>clock(t.start+l.arrival))}
 })
 summary.example=tour
 table('route-trials',[Object.keys(list[0]),...list.map(Object.values)])
 data('route-cases',cases)
 json('evidence/route-summary.json',summary)
 writeFileSync('samples/归线-四站时间矩阵.csv',tripCSV(t))
 json('samples/归线-四人返村.json',{version:'route/1',trip:t,rules:r})
 json('samples/归线-北桥封闭.json',{version:'route/1',trip:sampleTrip(4,true),rules:r})
 json('samples/归线-冲突演练.json',{version:'route/1',trip:sampleTrip(8),rules:r})
 console.log('route',summary)
}

if(run('stock')){
 const st=performance.now(),cases=[],list=[],ms=[]
 for(let i=0;i<180;i++){
   const o=syntheticOrder(i)
   const tic=performance.now()
   const s=optimize(o)
   ms.push(performance.now()-tic)
   assert.ok(audit(o,s.best)&&audit(o,s.greedy)&&audit({...o,offcuts:[]},s.noReuse))
   assert.ok(s.best.fresh<=s.greedy.fresh)
   cases.push({order:o,answer:s.best.key,greedy:s.greedy.key,proven:s.proven,bound:s.bound})
   list.push({case:i+1,n:sum(o.parts.map(p=>p.count)),offcuts:o.offcuts.length,raw:o.raw,flush:Number(o.flush),
    greedy:s.greedy.fresh,fresh:s.best.fresh,without:s.noReuse.fresh,greedyLoss:s.greedy.loss,loss:s.best.loss,
    kept:s.best.kept,method:s.method,nodes:s.nodes,proven:Number(s.proven),bound:s.bound,purchaseProven:Number(s.proven||s.bound===s.best.fresh)})
 }
 const totals=Object.fromEntries(['greedy','fresh','without','greedyLoss','loss','kept','proven','purchaseProven'].map(k=>[k,len(list,k)]))
 const summary={seed:20261222,n:list.length,totals,budget:180000,fewerBars:list.filter(z=>z.fresh<z.greedy).length,
  percentFewerBars:pc(totals.greedy,totals.fresh),lowerLoss:list.filter(z=>z.loss<z.greedyLoss).length,
  higherLoss:list.filter(z=>z.loss>z.greedyLoss).length,percentLessLoss:pc(totals.greedyLoss,totals.loss),maxItems:Math.max(...list.map(z=>z.n)),
  runtime:{...perf,medianMs:duration(quant(ms,.5)),p95Ms:duration(quant(ms,.95)),elapsedSec:(performance.now()-st)/1000}}
 data('stock-cases',cases);table('stock-trials',[Object.keys(list[0]),...list.map(Object.values)])
 data('stock-rotation-cases',cases.map(z=>{
   const order={...z.order,turnover:true},r=optimize(order)
   return {order,answer:r.best.key,greedy:r.greedy.key,proven:r.proven,bound:r.bound}
 }))
 const example=stockSample()
 writeFileSync('samples/余尺-展示架需求.csv',orderCSV(example))
 for(const [key,title] of [['frame','展示架'],['exact','端面配对'],['large','大单试排']])
   json('samples/余尺-'+title+'.json',{version:'stock/1',order:stockSample(key)})
 const r=optimize(example)
 summary.example={best:r.best.key,greedy:r.greedy.key,noReuse:r.noReuse.key,kept:r.best.kept,net:r.best.product,length:r.best.length}
 json('evidence/stock-summary.json',summary);console.log('stock',summary)
}
if(run('stock')||run('stock-extra')){
 const r=rand(913283)
 const cases=[]
 for(let i=0;i<96;i++){
   const raw=choose(r,[1700,2440,3650,4250])
   const trim=r(16),kerf=r(7)
   const lengths=Array.from({length:4+r(3)},()=>Math.round(raw*(.12+r(580)/1000)))
   // Equal length, distinct labels, and values chosen so a set can meet a factory end.
   if(i%3===0)lengths[2]=lengths[1]
   if(i%4===0)lengths[1]=raw-trim-lengths[0]-kerf
   const o={title:'复核订单 '+(i+1),material:'同规格条料',raw,trim,kerf,price:5500,keep:40+r(280),flush:i%2===0,
    parts:lengths.map((mm,k)=>({name:'部件'+k,mm,count:1+r(3)})),
    offcuts:Array.from({length:i%8===7?13:r(5)},(_,k)=>({id:'B'+k,mm:k>=4?35+r(50):120+r(raw-120)}))}
   const z=optimize(o)
   cases.push({order:o,answer:z.best.key,greedy:z.greedy.key,proven:z.proven,bound:z.bound,method:z.method})
 }
 data('stock-extra-cases',cases)
 console.log('stock-extra',cases.length,'pattern',cases.filter(z=>z.method==='pattern').length,'proven',cases.filter(z=>z.proven).length)
}
if(run('meal')){
 const summaries=[]
 for(let j=0;j<experiments.length;j++){
   const p=fixedPolicy(j)
   const rows=[],indices=[]
   for(const [i] of catalogue.entries()){
     const a=predictSite(i,p)
     if(!a.length)continue
     rows.push(...a);indices.push(siteScore(i,a,p))
   }
   const result=scores(rows,p)
   assert.equal(rows.length,reference.counts.test_2019)
   // Resample whole site time series rather than individual rows. A descriptive sensitivity check.
   const r=rand(271828+j),boot=[]
   for(let k=0;k<2000;k++){
     const resample=indices.map(()=>indices[r(indices.length)])
     boot.push(pc(len(resample,'base'),len(resample,'plan')))
   }
   const info={...experiments[j],policy:p,result,sites:indices.length,wins:indices.filter(x=>x.plan<x.base).length,
     ties:indices.filter(x=>x.plan===x.base).length,losses:indices.filter(x=>x.plan>x.base).length,
     pctCost:pc(result.base.cost,result.model.cost),pctShort:pc(result.base.short,result.model.short),
     pctOver:pc(result.base.over,result.model.over),siteBootstrapPct:[quant(boot,.025),quant(boot,.975)]}
   summaries.push(info)
   console.log('meal',info.label,info.wins,info.losses,info.pctCost,info.pctShort,info.pctOver,info.siteBootstrapPct)
   table('meal-'+experiments[j].key,[Object.keys(indices[0]),...indices.map(Object.values)])
 }
 json('evidence/meal-summary.json',{reference,summaries})
 writeFileSync('samples/饭量簿-校园模拟记录.csv',seriesCSV(campus(),'synthetic'))
 writeFileSync('samples/饭量簿-空白模板.csv',seriesCSV({title:'空白',days:[]}))
 const blank=campus()
 blank.days=blank.days.map(d=>({...d,booked:null}))
 writeFileSync('samples/饭量簿-无预报模拟记录.csv',seriesCSV(blank,'synthetic'))
}
