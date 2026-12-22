/** Frozen 2019 audit. Save each prediction so another implementation can check the whole run. */
import {writeFileSync,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {catalogue,reference,experiments,timing,studyPolicy,predictSite,scores} from '../src/meal/library.ts'
import {csvText} from '../src/common/csv.ts'

export function auditMeals(){
  mkdirSync('evidence',{recursive:true})
  const samples=[],summary=[]
  for(const [h,slot] of timing.entries())for(const [e,strategy] of experiments.entries()){
    const p=studyPolicy(e,h)
    let wins=0,losses=0,ties=0
    const groups=[],rows=[]
    for(const [idx,site] of catalogue.entries()){
      const preds=predictSite(idx,p)
      if(!preds.length)continue
      const {model:m,base:b,simple:s}=scores(preds,p)
      if(m.cost<b.cost)wins++
      else if(m.cost>b.cost)losses++
      else ties++
      groups.push([idx,site.id,site.name,m.n,m.cost,b.cost,s.cost])
      for(const d of preds){
        assert.ok(d.lastUsed<d.cutoff && d.cutoff<=d.date)
        samples.push([slot.id,strategy.key,idx,d.date,d.cutoff,d.lastUsed,d.booked,d.actual,d.qty,d.base,d.simple,d.same,d.low,d.mid,d.high])
      }
      rows.push(...preds)
    }
    const stats=scores(rows,p)
    assert.equal(stats.model.n,reference.counts.test_2019)
    const pct=(a,b)=>+((1-b/a)*100).toFixed(3)
    const r={timing:slot.id,setting:strategy.key,policy:p,base:p.useBooked?'original':'weekday',
      stats,wins,losses,ties,vsBasePct:pct(stats.base.cost,stats.model.cost),vsSimplePct:pct(stats.simple.cost,stats.model.cost)}
    summary.push(r)
    console.log('audit',slot.id,strategy.key,r.wins,r.losses,r.vsBasePct,r.vsSimplePct)
    if(h===0&&e===0)writeFileSync('evidence/meal-site-index.csv',csvText([['idx','id','name','days','model','base','simple'],...groups]))
  }
  const columns=['timing','weight','idx','date','decision','latest','booked','actual','model','base','simple','weekday','low','mid','high']
  const raw=csvText([columns,...samples])
  const data=gzipSync(raw,{level:9})
  writeFileSync('evidence/meal-daily.csv.gz',data)
  writeFileSync('evidence/meal-audit.json',JSON.stringify({source:reference.source,license:reference.license,catalog:reference.catalog_modified,
    extract_sha256:reference.sha256_extract,daily_sha256:createHash('sha256').update(data).digest('hex'),count:samples.length,summary},null,2)+'\n')
}
if(process.argv[1]?.endsWith('meal-audit.mjs'))auditMeals()
