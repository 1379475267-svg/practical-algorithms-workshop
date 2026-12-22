import {mkdirSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {csvText} from '../src/common/csv.ts'
import {school} from '../src/access/examples.ts'
import {initialSession,table,snapshot} from '../src/access/io.ts'
import {portfolio,planFor,checks} from '../src/access/engine.ts'
import {seed,syntheticCampus} from './access-cases.mjs'
import assert from 'node:assert/strict'

export function runAccess(){
  for(const name of ['samples','evidence'])mkdirSync(name,{recursive:true})
  const write=(file,x)=>writeFileSync(file,JSON.stringify(x,null,2)+'\n')
  const list=[],cases=[],ms=[]
  const targets=['trips','pairs']
  const stats=b=>[b.cost,b.served,b.pairs,b.walk,...b.lengths]
  for(let i=0;i<120;i++){
    const {campus:s,budget}=syntheticCampus(i)
    const start=performance.now()
    const db=portfolio(s)
    const [a,b]=targets.map(t=>planFor(db,budget,t))
    ms.push(performance.now()-start)
    assert.ok(a.best.served>=a.greedy.served&&b.best.pairs>=b.greedy.pairs)
    list.push({case:i+1,n:s.nodes.length,k:db.actions.length,subsets:db.all.length,budget,demand:db.total,
      now:db.now.served,served:a.best.served,greedy:a.greedy.served,cost:a.best.cost,greedyCost:a.greedy.cost,
      pairs:b.best.pairs,pairsGreedy:b.greedy.pairs,ifPairs:b.best.served,pairsIfTrips:a.best.pairs})
    cases.push({campus:s,budget,all:db.all.map(stats),best:[a.best.mask,b.best.mask],steps:[a,b].map(z=>z.steps.map(t=>t.mask))})
  }
  const sum=k=>list.reduce((v,q)=>v+q[k],0)
  const totals=Object.fromEntries(Object.keys(list[0]).slice(3).map(k=>[k,sum(k)]))
  const demo=portfolio(school),p=planFor(demo,12000,'trips')
  const summary={seed,n:list.length,totals,moreTrips:list.filter(x=>x.served>x.greedy).length,
    morePairs:list.filter(x=>x.pairs>x.pairsGreedy).length,tradeoffs:list.filter(x=>x.served>x.ifPairs).length,
    runtime:{medianMs:ms.sort((a,b)=>a-b)[60],p95Ms:ms[114]},
    example:{total:demo.total,now:demo.now,best:p.best,greedy:p.greedy,thresholds:p.steps.map(b=>[b.cost,b.served,b.pairs]),checks:checks(school,p.best)}}
  write('evidence/access-summary.json',summary)
  writeFileSync('evidence/access-trials.csv',csvText([Object.keys(list[0]),...list.map(Object.values)]))
  writeFileSync('evidence/access-cases.json.gz',gzipSync(JSON.stringify(cases),{level:9}))
  write('samples/连步-清禾校园.json',snapshot(initialSession(school)))
  write('samples/连步-逐段挑选.json',snapshot({...initialSession(school),custom:p.greedy.mask}))
  writeFileSync('samples/连步-现场记录示范.csv',table(initialSession(school)))
  console.log('access',summary.n,totals,summary.moreTrips,summary.morePairs,summary.tradeoffs)
}
if(process.argv[1]?.endsWith('access-bench.mjs'))runAccess()
