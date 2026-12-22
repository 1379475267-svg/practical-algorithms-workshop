import { useState } from 'preact/hooks'
import { ArrowRight, Download, Scale, ListOrdered } from 'lucide-preact'
import { Stepper, download } from '../common/ui.tsx'
import { headcount, sequenceText, titleOf } from './engine.ts'
import type { Rules, Score, Trip, solve } from './engine.ts'
import { comparisonCSV } from './io.ts'

export const distance=(s:Score)=>(s.metres/1000).toFixed(2)
export const meanExtra=(t:Trip,s:Score)=>(s.totalExtra/headcount(t)).toFixed(1)
export const same=(a:Score,b:Score)=>a.order.join()===b.order.join()
const count=10
export function Compare({t,r,plan,see}:{t:Trip;r:Rules;plan:ReturnType<typeof solve>;see:(s:Score)=>void}){
  const [pos,setPos]=useState(1)
  const {best,all,input,greedy,frontier}=plan
  const total=Math.ceil(all.length/count),page=Math.min(total,pos)
  const show=all.slice((page-1)*count,page*count)
  const groups:[string,string,Score][]=[['当前推荐','按上方条件从所有顺序中选择',best],['逐站就近','在未送站点中选行车时间最短的一站',greedy],['登记顺序','按录入的先后顺序逐站送达',input]]
  return <div class="stack">
    <section class="baseline-panels">{groups.map(([name,desc,s],i)=><article class={'card pad baseline'+(!i?' selected':'')} key={name}>
      <div class="between"><h2>{name}</h2>{i>0&&same(s,best)?<span class="tag">与推荐相同</span>:<button class="link" onClick={()=>see(s)}>查看路线 <ArrowRight/></button>}</div>
      <small>{desc}</small>
      <div class="route-kpi"><div><strong>{s.duration}</strong> 分钟</div><div>最长多坐 {s.maxExtra} 分钟</div>
        <div class={s.latePeople?'warn-text':''}>{s.latePeople} 人迟到</div></div>
      <div class="order-name">{sequenceText(t,s,r)}</div>
      {t.metres&&<small>总里程 {distance(s)} km　·　人均多坐 {meanExtra(t,s)} 分钟</small>}
    </article>)}</section>
    <section class="card pad">
      <div class="between responsive"><h2 class="row"><Scale size={19}/>车程与乘客时间怎么取舍</h2><span class="tag neutral">{frontier.length} 个折中点</span></div>
      <p class="muted small" style="margin:6px 0 14px">{r.respect?'只在迟到人数、迟到人分钟均最小的方案中比较。':''}以下每一行若要再减少一项用时，就得增加另一项。相同数值只展示一条路线。</p>
      <div class="tradeoffs">
        {frontier.map((s,i)=><button class={'trade'+(same(best,s)?' current':'')} key={i} onClick={()=>see(s)}>
          <div>全程 <strong>{s.duration}</strong> 分钟　最长多坐 <strong>{s.maxExtra}</strong> 分钟</div>
          <span>{s.order.map(id=>titleOf(t,id)).join(' → ')}</span><ArrowRight/>
        </button>)}
      </div>
    </section>
    <section class="card compare-list">
      <div class="card-head"><h2><ListOrdered/>全部 {all.length.toLocaleString()} 种顺序</h2>
        <button class="btn thin no-print" onClick={()=>download('归线-全部方案.csv',comparisonCSV(t,r,all))}><Download/>导出对照表</button></div>
      <div class="table-wrap"><table><thead><tr>
        <th>排名</th><th>送达顺序（不含起点）</th><th class="num">用时 / 分</th>{t.metres&&<th class="num">里程 / km</th>}
        <th class="num">迟到人数</th><th class="num">迟到人分钟</th><th class="num">最长多坐 / 分</th><th class="num">人均多坐 / 分</th><th/>
      </tr></thead><tbody>
        {show.map((s,i)=><tr key={i} class={same(s,best)?'highlight':''}><td>{(page-1)*count+i+1}</td>
          <td>{s.order.map(id=>titleOf(t,id)).join(' → ')}</td><td class="num">{s.duration}</td>{t.metres&&<td class="num">{distance(s)}</td>}
          <td class={'num'+(s.latePeople?' warn-text':'')}>{s.latePeople}</td><td class="num">{s.lateBy}</td><td class="num">{s.maxExtra}</td>
          <td class="num">{meanExtra(t,s)}</td><td><button class="link no-print" onClick={()=>see(s)}>查看 <ArrowRight/></button></td>
        </tr>)}
      </tbody></table></div>
      <div class="between page-sub"><small>第 {page} 页，共 {total} 页。{r.done.length||r.first?'所有方案遵守已送及指定下一站。':'同分时按录入序号排序。'}</small>
        <Stepper page={page} pages={total} onPage={setPos}/></div>
    </section>
  </div>
}
