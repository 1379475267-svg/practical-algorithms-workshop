import {useState} from 'preact/hooks'
import {ArrowRight,ChartNoAxesCombined,Download,ListChecks} from 'lucide-preact'
import {download,Notice,Stepper} from '../common/ui.tsx'
import {alternativesCSV,codes} from './io.ts'
import {fnum} from './engine.ts'
import {Budget,money} from './Plan.tsx'
import type {Context} from './Plan.tsx'
import type {Bundle} from './engine.ts'

export function Compare({ctx}:{ctx:Context}){
  const {p,db,r,b,set,go}=ctx
  const [pos,turn]=useState(1)
  const list:[string,Bundle][]=[['当前路网',db.now],['逐段挑选',r.greedy],['穷举推荐',r.best]]
  if(p.custom!==null)list.push(['手动试选',b])
  const pages=Math.ceil(r.feasible.length/8),page=Math.min(pages,pos)
  const preview=(v:Bundle)=>{set({custom:v===r.best?null:v.mask});go('plan')}
  const diff=r.best.served-r.greedy.served,gap=r.best.pairs-r.greedy.pairs
  const describe=(n:number,unit:string)=>n===0?unit+'相同':(n>0?'多满足 ':'少满足 ')+fnum(Math.abs(n))+unit
  return <div class="access-compare stack">
    <section class="card compare-top">
      <div><h2>同一预算下的取舍</h2><p>逐段挑选只看每元带来的即时收益，无正收益就停止。</p></div>
      <Budget db={db} p={p} set={v=>{turn(1);set(v)}}/>
    </section>
    <div class="comparison-grid">
      <section class="card">
        <div class="card-head"><h2><ChartNoAxesCombined/>每日通行需求</h2><small>共 {fnum(db.total)} 人次</small></div>
        <div class="compare-body">
          {list.map(([title,v])=><button key={title} class={'scenario '+(v===r.best&&title==='穷举推荐'?'preferred':'')} onClick={()=>preview(v)}>
            <span class="between"><span><b>{title}</b>　{codes(db,v)}</span><strong>{fnum(v.served)} 人次</strong></span>
            <span class="track"><span style={{width:v.served/db.total*100+'%'}}/></span>
            <span class="between"><small>{money(v.cost)} {v.cost>p.budget?'（超预算）':''}</small><small>{v.pairs} 条需求满足</small></span>
          </button>)}
          <Notice type="ok">与逐段挑选相比，穷举推荐{diff?describe(diff,' 人次'):'可满足的人次相同'}，{gap?describe(gap,' 条需求'):'满足的需求条数相同'}。两者的支出可能不同。</Notice>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h2>预算加到多少才有变化</h2><small>点击一行应用该预算</small></div>
        <div class="table-wrap steps-table">
          <table><thead><tr><th>最低预算</th><th>改造组合</th><th>人次</th><th>需求数</th></tr></thead>
          <tbody>{r.steps.map(v=><tr key={v.mask} class={r.best.mask===v.mask?'highlight':''} onClick={()=>set({budget:v.cost,custom:null})}>
            <td><button aria-label={'应用预算 '+v.cost}>{money(v.cost)}</button></td>
            <td>{codes(db,v)}</td><td>{fnum(v.served)}</td><td>{v.pairs}</td></tr>)}</tbody></table>
        </div>
        <div class="small step-note">各行独立选取整套方案。切换预算或目标会取消手动试选。各行项目不一定逐项累加。</div>
      </section>
    </div>
    <section class="card access-rank">
      <div class="card-head"><h2><ListChecks/>预算内 {fnum(r.feasible.length)} 组方案</h2>
        <button class="btn thin" onClick={()=>download('连步-预算内方案.csv',alternativesCSV(db,p.budget,p.target,r.feasible))}><Download/>导出全部方案</button></div>
      <div class="table-wrap"><table><thead><tr><th>名次</th><th>改造组合</th><th>估价</th><th>已满足人次</th><th>新增人次</th><th>需求条数</th><th>已满足总人米</th><th class="no-print">推演</th></tr></thead>
        <tbody>{r.feasible.slice((page-1)*8,page*8).map((v,i)=><tr class={b.mask===v.mask?'highlight':''}>
          <td>{(page-1)*8+i+1}</td><td>{codes(db,v)}</td><td>{money(v.cost)}</td><td>{fnum(v.served)}</td><td>+{fnum(v.served-db.now.served)}</td>
          <td>{v.pairs}</td><td>{fnum(v.walk)}</td><td class="no-print"><button class="link" onClick={()=>preview(v)}>看图 <ArrowRight/></button></td>
        </tr>)}</tbody></table></div>
      <Stepper page={page} pages={pages} onPage={turn}/>
    </section>
  </div>
}
