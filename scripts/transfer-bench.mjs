import {writeFileSync,mkdirSync} from 'node:fs'
import {allTasks,replayCase,sampleFromZones,source,summary,transferCSV,zone} from '../src/route/transfer.ts'
import {baseRules} from '../src/route/engine.ts'
import assert from 'node:assert/strict'
export function transferStudy(){
 for(const d of ['evidence','samples'])mkdirSync(d,{recursive:true})
 const tasks=allTasks()
 assert.equal(tasks.length,3960)
 const rows=tasks.map((indices,i)=>replayCase(i+1,indices))
 const result=summary(rows)
 assert.equal(result.better+result.worse+result.equal,3960)
 assert.ok(rows.every(t=>t.january<=t.janGreedy&&t.regret>=0))
 const json=(f,x)=>writeFileSync(f,JSON.stringify(x,null,2)+'\n')
 const airportCounts=[0,1,2].map(n=>({n,...summary(rows.filter(t=>t.places.map(zone).filter(id=>id===132||id===138).length===n))}))
 json('evidence/route-transfer.json',{source:source.url,dates:['2025-01','2025-02'],areas:source.zones.length,result,airportCounts})
 writeFileSync('evidence/route-transfer.csv',transferCSV(rows))
 const save=(t,name)=>json('samples/归线-区间复算-'+name+'.json',{version:'route/1',trip:sampleFromZones(t.number,t.places),rules:baseRules()})
 save(rows[0],'首例')
 save(rows.reduce((a,b)=>a.difference<=b.difference?a:b),'退步最大')
 console.log('transfer',result)
}
if(process.argv[1]?.endsWith('transfer-bench.mjs'))transferStudy()
