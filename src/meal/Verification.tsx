import {useMemo,useState} from 'preact/hooks'
import {ArrowRight,ChevronLeft,ChevronRight,Download,Eye} from 'lucide-preact'
import audit from '../../evidence/meal-independent.json' with {type:'json'}
import {Choose,Metric,MiniButton,Modal,Notice,download} from '../common/ui.tsx'
import {csvText} from '../common/csv.ts'
import {credit,resultsCSV} from './io.ts'
import {loss} from './engine.ts'
import type {Policy,Prediction} from './engine.ts'
import {catalogue,predictSite} from './library.ts'
const fmt=(n:number)=>n.toLocaleString('zh-CN')
const relative=(n:number)=>n===0?'持平':(n>0?'下降 ':'上升 ')+Math.abs(n).toFixed(2)+'%'
export function Audit({close}:{close:()=>void}){
  const data=audit.sensitivity
  const p=audit.primary
  const rows=[
    ...data.name_type.runs.map(r=>({group:'名称与类型分组',...r})),
    ...data.allow_zero_actual.runs.map(r=>({group:'纳入实到零值',...r})),
    ...data.frozen_cohort_new_years.runs.map(r=>({group:r.year===2022?'跨年至 5 月 24 日':'跨年检验',...r}))
  ]
  const out=()=>download('饭量簿-稳健性复核.csv',csvText([
    ['检验','年份','提前天数','分组数','站点日','原预报绝对偏差','加权情景绝对偏差','等权情景绝对偏差','较原预报下降百分比','来源'],
    ...rows.map(r=>[r.group,r.year,r.lead,r.groups,r.n,r.base,r.model,r.simple,r.improvement_pct,credit.split(' · 2017')[0]])]))
  return <Modal title="换一批数据，还有效吗" wide onClose={close}
    desc="随程序附带的独立 Python 复核结果。此表固定少备和多备同权，不随主页面选择变化。"
    foot={<><button class="btn" onClick={out}><Download/>导出复核表</button><button class="btn primary" onClick={close}>返回实验</button></>}>
    <div class="stack">
      <Notice>原始登记表重新分组后，Python 逐项检查了主实验 {p.sets} 组条件下的 {fmt(p.daily_predictions)} 条逐日预测。这些预测反复使用同一批日期。</Notice>
      <div class="table-wrap edit"><table>
        <thead><tr><th>检验</th><th>年份</th><th>时点</th><th>站点日</th><th>原预报偏差</th><th>建议偏差</th><th>总绝对偏差</th></tr></thead>
        <tbody>{rows.map(r=><tr>
          <td>{r.group}</td><td>{r.year}</td><td>{r.lead?'提前 '+r.lead+' 天':'当天'}</td><td>{fmt(r.n)}</td>
          <td>{fmt(r.base)}</td><td>{fmt(r.model)}</td><td class={r.improvement_pct<0?'warn-text bold':'accent'}>{relative(r.improvement_pct)}</td>
        </tr>)}</tbody>
      </table></div>
      <div class="prose compact"><p>各行比较建议量与实际就餐人数的绝对偏差合计，单位为份。只与同一行原预报比较。提前决策均假设已拿到预报。当天修正拥有更近的历史记录。</p>
        <p>主实验按编号和名称形成记录序列。改用名称和类型后，同日多条登记难以区分，剔除了 {fmt(data.name_type.ambiguous_records)} 条冲突记录。零值检验保留原预报大于零、实到为零的记录。</p>
        <p>跨年检验保留 2019 年前入组的序列和同一算法，随日期滚动引入新历史。2022 年只到 5 月 24 日。部分年份误差上升，应先用自己的数据平行观察。数据来源为 Ville de Nantes，目录更新于 2020-12-15，Licence Ouverte 2.0。</p>
      </div>
    </div>
  </Modal>
}

export function DayReview({idx,policy:p,close}:{idx:number;policy:Policy;close:()=>void}){
  const rows=useMemo(()=>predictSite(idx,p),[idx,p.lead,p.penalty,p.surplus,p.useBooked])
  const [ix,select]=useState(0),[reveal,show]=useState(false)
  const set=(i:number)=>{select(i);show(false)}
  const site=catalogue[idx],day=rows[ix]
  const cost=(d:Prediction,x:number)=>loss(x,d.actual,p.penalty,p.surplus)
  const change=(d:Prediction)=>cost(d,d.qty)-cost(d,d.base)
  const extreme=(sign:number)=>rows.reduce((best,d,i)=>sign*change(d)>sign*change(rows[best])?i:best,0)
  const diff=change(day)
  const base=p.useBooked?'原预报':'同星期参照'
  return <Modal title={site.id+' · '+site.name} onClose={close}
    desc="历史回放。可任意选择日期，先看当时可用的资料，再核对实际用餐人数。"
    foot={<><button class="btn" onClick={()=>download('饭量簿-'+site.id+'-2019逐日复核.csv',resultsCSV(rows,p,'nantes'))}><Download/>逐日明细</button><button class="btn primary" onClick={close}>完成核对</button></>}>
    <div class="stack">
      <div class="between responsive">
        <div class="row">
          <MiniButton label="前一供餐日" disabled={ix===0} onClick={()=>set(ix-1)}><ChevronLeft/></MiniButton>
          <Choose label="复核供餐日" options={rows.map((d,i)=>[String(i),d.date])} value={String(ix)} onChange={v=>set(+v)}/>
          <MiniButton label="后一供餐日" disabled={ix===rows.length-1} onClick={()=>set(ix+1)}><ChevronRight/></MiniButton>
        </div>
        <div class="row"><button class="link" onClick={()=>set(extreme(1))}>最大退步日</button>
          <button class="link" onClick={()=>set(extreme(-1))}>最大改善日</button></div>
      </div>
      <div class="day-timeline"><div>最晚样本日<b>{day.lastUsed}</b></div><ArrowRight/><div>决策日<b>{day.cutoff}</b></div><ArrowRight/><div>供餐日<b>{day.date}</b></div></div>
      <div class="metrics day-facts"><Metric title={base} value={day.base} suffix="份"/><Metric title="等权情景" value={day.simple} suffix="份"/>
        <Metric title="当前建议" value={day.qty} suffix="份" accent/></div>
      <p class="small">提前 {p.lead} 天决策 · 少备与多备权重 {p.penalty} ∶ {p.surplus} · P10–P90 情景为 {day.low}–{day.high} 份。</p>
      {reveal?<Notice type={diff>0?'warn':'ok'}>
        本日实际就餐 <b>{day.actual} 人</b>，建议{day.actual===day.qty?'刚好':day.qty>day.actual?'多备 '+(day.qty-day.actual)+' 份':'少备 '+(day.actual-day.qty)+' 份'}。
        {base}损失 {cost(day,day.base)} 分，建议损失 {cost(day,day.qty)} 分，{diff===0?'两者持平':(diff>0?'增加 ':'减少 ')+Math.abs(diff)+' 分'}。单日极值用于排查原因，整体效果请看全样本。
      </Notice>:<button class="btn primary" onClick={()=>show(true)}><Eye/>查看当天实到与偏差</button>}
    </div>
  </Modal>
}
