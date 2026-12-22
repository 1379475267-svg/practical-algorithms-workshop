import {useMemo,useState} from 'preact/hooks'
import {ArrowRight, CalendarDays, ChartLine, ChefHat, ChevronDown, CookingPot, History, ListCheck, Settings2, Soup, Wheat} from 'lucide-preact'
import {errorText} from '../common/check.ts'
import {Labeled, Modal, Notice, Num, Segments, Toggle} from '../common/ui.tsx'
import {forecast,parsePolicy,parseRequest,refill,weekdayText,shift,maxDays} from './engine.ts'
import type {Forecast,Policy,Request} from './engine.ts'
import type {Session} from './io.ts'
import {DemandShape, Trend} from './Charts.tsx'
import {experiments} from './library.ts'
import {RecordPlan} from './TrialPanel.tsx'
import type {Trial} from './trial.ts'

type Props={s:Session;update:(d:Partial<Session>)=>void;go:(page:string)=>void;record:()=>void;savePlan:(t:Trial)=>void}
export function Planner({s,update,go,record,savePlan}:Props){
  const {series,policy:p,request:r}=s
  const [pending,form]=useState({policy:p,request:r})
  const [dialog,open]=useState('')
  const [err,error]=useState('')
  // The edit form and parsed data can have the same fields in different insertion orders.
  const different=<T extends object,>(a:T,b:T)=>Object.keys(a).some(k=>a[k as keyof T]!==b[k as keyof T])
  const changed=different(pending.policy,p)||different(pending.request,r)
  const setP=(d:Partial<Policy>)=>{form({...pending,policy:{...pending.policy,...d}});error('')}
  const setR=(d:Partial<Request>)=>{form({...pending,request:{...pending.request,...d}});error('')}
  const {request:q,policy:v}=pending
  const {f,message}=useMemo(()=>{
    try{return {f:forecast(series.days,r,p),message:''}}
    catch(e){return {f:null,message:errorText(e)}}
  },[series,p,r])
  const history=series.days.filter(d=>d.date<shift(r.date,-p.lead)&&d.flag==='normal')
  const matched=series.days.find(d=>d.date===r.date)
  const saved=s.trials?.some(t=>t.request.date===r.date)
  const hide=!!f&&!matched&&!saved&&!s.origin&&!s.revealed?.includes(r.date)&&(s.revealed?.length??0)<maxDays
  const preset=experiments.findIndex(x=>x.penalty===v.penalty&&x.surplus===v.surplus)
  const apply=()=>{
    try{
      const request=parseRequest(q),policy=parsePolicy(v)
      update({request,policy});form({request,policy});error('')
    }catch(e){error(errorText(e))}
  }
  return <div class="meal-layout">
    <section class="card meal-settings no-print">
      <div class="card-head"><h2><Settings2/>备餐条件</h2>{changed&&<span class="tag amber">尚未应用</span>}</div>
      <div class="meal-form">
        <div class="fields meal-date">
          <Labeled name="供餐日期"><input aria-label="供餐日期" type="date" value={q.date} onInput={e=>setR({date:e.currentTarget.value})}/></Labeled>
          <Labeled name="提前天数"><Num label="提前天数" value={v.lead} set={lead=>setP({lead})} max={90}/></Labeled>
        </div>
        <div class="fields">
          <Labeled name="当日预报 / 份"><Num label="当日预报" value={q.booked} disabled={!v.useBooked} set={x=>setR({booked:Number.isNaN(x)?null:x})} placeholder="可留空"/></Labeled>
          <Labeled name="活动增减 / 份"><Num label="活动增减" min={-100000} value={q.adjust} set={adjust=>setR({adjust})}/></Labeled>
        </div>
        <Toggle value={v.useBooked} onChange={useBooked=>setP({useBooked})}>使用事先取得的预报数</Toggle>
        <hr/>
        <div class="policy-group">
          <div class="between"><label>多备与少备的取舍</label><small>少备 ∶ 多备</small></div>
          <Segments label="风险权重" value={String(preset)} items={[[ '2','控余 1∶2' ],['0','均衡 1∶1'],['1','保供 3∶1']]}
            change={id=>{const x=experiments[Number(id)];setP({penalty:x.penalty,surplus:x.surplus})}}/>
          <small>{v.penalty===v.surplus?'少备和多备一份的代价相同。':'少备一份计 '+v.penalty+' 分，多备一份计 '+v.surplus+' 分。'}</small>
        </div>
        <div class="fields">
          <Labeled name="每批份数"><Num label="每批份数" value={v.batch} min={1} max={500} set={batch=>setP({batch})}/></Labeled>
          <Labeled name="产能上限 / 份"><Num label="产能上限" value={v.cap||null} set={x=>setP({cap:Number.isNaN(x)?0:x})} placeholder="不限"/></Labeled>
        </div>
        <details class="more-meal-settings no-print">
          <summary>回看天数与自定义权重<ChevronDown size={14}/></summary>
          <div class="fields">
            <Labeled name="回看正常日"><Num label="回看正常日" min={8} max={120} value={v.window} set={window=>setP({window})}/></Labeled>
            <div/>
            <Labeled name="少备权重"><Num label="少备权重" min={1} max={10} value={v.penalty} set={penalty=>setP({penalty})}/></Labeled>
            <Labeled name="多备权重"><Num label="多备权重" min={1} max={10} value={v.surplus} set={surplus=>setP({surplus})}/></Labeled>
          </div>
        </details>
        {err&&<Notice type="warn">{err}</Notice>}
        <button class="btn primary no-print" onClick={apply}><ChefHat/>重新测算</button>
        {f&&!matched&&!changed&&!hide&&(saved?<button class="link" onClick={()=>go('history')}>查看已留存计划 <ArrowRight/></button>:
          <button class="btn secondary" onClick={()=>open('savePlan')}><ListCheck/>餐前留存对照</button>)}
        {changed&&<button class="link no-print" onClick={()=>{form({policy:p,request:r});error('')}}>撤销参数改动</button>}
      </div>
    </section>
    <div class="stack meal-results">
      <div class="print-only">本次测算采用已应用参数。决策日 {shift(r.date,-p.lead)}，预报 {p.useBooked?r.booked??'未知':'未使用'}，活动增减 {r.adjust}，每批 {p.batch} 份，产能 {p.cap||'不限'}，少备与多备权重 {p.penalty} ∶ {p.surplus}。</div>
      {changed&&<Notice type="warn">参数尚未应用。请点击「重新测算」更新。</Notice>}
      {!f?<section class="card pad stack">
        <h2>先积累正常供餐记录</h2><p>{message}</p>
        <div><button class="btn primary" onClick={()=>go('history')}>管理记录 <ArrowRight/></button></div>
      </section>:hide?<section class="card pad stack">
        <div class="row"><CalendarDays size={17}/><b>{r.date} {weekdayText(r.date)}</b><span class="tag neutral">建议暂未显示</span></div>
        <h2>先记录窗口的独立计划</h2>
        <p>决策日 {f.cutoff}。本次有 {f.points.length} 条可用情景。若要比较人工和程序，请在揭晓前留存原人工计划量。</p>
        <div class="wrap-row no-print">
          <button class="btn primary" disabled={changed} onClick={()=>open('savePlan')}><ListCheck/>先填人工计划</button>
          <button class="btn" disabled={changed} onClick={()=>update({revealed:[...(s.revealed??[]),r.date]})}>直接看建议</button>
        </div>
        <small>直接查看后，该日仍可补记，但不计入本文件的同期对照。请使用完整 JSON 保存进度。</small>
        {dialog==='savePlan'&&<RecordPlan s={s} qty={f.qty} manualFirst save={savePlan} close={()=>open('')}/>}
      </section>:<>
        <section class="meal-hero card">
          <div class="forecast-top">
            <div class="meal-number">
              <div class="row"><CalendarDays size={16}/>{r.date}　{weekdayText(r.date)}{matched?' · 历史复算':''}</div>
              <h2>建议备餐</h2>
              <div class="meal-big">{f.qty.toLocaleString()}<span>份</span></div>
              <p>{p.useBooked&&r.booked!==null?'较预报数整批方案':'较同星期参照'}{f.qty===f.base?'持平':(f.qty>f.base?'多 ':'少 ')+Math.abs(f.qty-f.base)+' 份'}</p>
            </div>
            <DemandShape f={f}/>
          </div>
          <div class="meal-split">
            <div><CookingPot/><span>建议首批</span><b>{f.first}</b> 份</div>
            <div><Soup/><span>预留补餐</span><b>{f.reserve}</b> 份</div>
            <button class="btn no-print" onClick={()=>open('refill')}>补餐试算 <ArrowRight/></button>
          </div>
        </section>
        <div class="meal-facts card">
          <div><span>情景区间 P10–P90</span><strong>{f.low} – {f.high} <small>份</small></strong></div>
          <div><span>情景平均多备</span><strong>{f.expectedOver.toFixed(1)} <small>份</small></strong></div>
          <div><span>情景平均少备</span><strong>{f.expectedShort.toFixed(1)} <small>份</small></strong></div>
          <button class="link no-print" onClick={()=>open('explain')}><ListCheck/>查看依据</button>
        </div>
        {!!p.cap&&f.unconstrained>Math.floor(p.cap/p.batch)*p.batch&&<Notice type="warn">受整批产能限制，未受限的目标为 {f.unconstrained} 份，当前最多备 {Math.floor(p.cap/p.batch)*p.batch} 份。</Notice>}
        {!!p.lead&&<Notice>提前 {p.lead} 天，决策日为 {f.cutoff}，仅用此前已完成的记录。{p.useBooked&&r.booked!==null?'请确认届时已知预报，否则关闭预报开关。':''}</Notice>}
        {f.stale>21&&<Notice type="warn">距离上一条可用记录已过 {f.stale} 天，近期人群变化可能使估计失准。建议更新历史数据。</Notice>}
        {matched&&<Notice>当日记录为「{matched.flag==='normal'?'正常':'特殊状态'}」，实到 {matched.actual} 份。该实到值没有进入训练。{r.booked!==matched.booked?'当前预报数与历史记录不同。':''}</Notice>}
        {dialog==='explain'&&<Explain f={f} p={p} r={r} close={()=>open('')}/>}
        {dialog==='refill'&&<Refill f={f} p={p} close={()=>open('')}/>}
        {dialog==='savePlan'&&<RecordPlan s={s} qty={f.qty} save={savePlan} close={()=>open('')}/>}
      </>}
      <section class="card trend-card">
        <div class="card-head"><h2><ChartLine/>近期就餐情况 <small>最近 {Math.min(18,history.length)} 个正常日</small></h2>
          <button class="link no-print" onClick={()=>go('test')}>查看回测 <ArrowRight/></button></div>
        <Trend rows={history.slice(-18).map(d=>({date:d.date,actual:d.actual,planned:d.booked}))} label="预报"/>
      </section>
      <div class="meal-context between responsive">
        <div class="row"><History size={16}/><span>{f?'使用 '+f.points.length+' 条历史情景，'+(f.recentSold?'窗口内 '+f.recentSold+' 个售罄日未作完整需求。':'仅采用决策日之前的正常记录。'):'按日期顺序录入实际就餐数据。'}</span></div>
        <button class="link no-print" onClick={record}>记录实到 <ArrowRight/></button>
      </div>
    </div>
  </div>
}

function Refill({f,p,close}:{f:Forecast;p:Policy;close:()=>void}){
  const [served,s1]=useState(Math.floor(f.first*.8)),[pending,s2]=useState(Math.max(0,f.qty-Math.floor(f.first*.8)))
  let output=null,err=''
  try{output=refill(f,p,served,pending)}catch(e){err=errorText(e)}
  return <Modal title="补餐试算" desc="只在能分批供应时使用。请用现场情况替换预填示例。" onClose={close} foot={<button class="btn primary" onClick={close}>完成</button>}>
    <div class="stack">
      <div class="between"><h3>首批 {f.first} 份</h3><span>可补 {f.reserve} 份　·　每批 {p.batch} 份</span></div>
      <div class="fields">
        <Labeled name="首批已取 / 份"><Num label="首批已取份数" max={f.first} value={served} set={s1}/></Labeled>
        <Labeled name="预计还需要 / 份"><Num label="预计还需要" value={pending} set={s2}/></Labeled>
      </div>
      {output?<><div class="refill-score"><strong>{output.extra} 份</strong>建议追加，合计 {output.extra/p.batch} 批</div>
        <p>首批尚余 {output.available} 份，所需追加量为 {output.need} 份。按整批追加后还有 {output.left} 份预留额度。</p>
        {!!output.unfilled&&<Notice type="warn">预计仍缺 {output.unfilled} 份，已超出本次备餐计划。请由负责人核对现场需求与产能。</Notice>}</>:<Notice type="warn">{err}</Notice>}
      <Notice>结果由输入的待取量、首批余量和整批上限计算，未模拟出餐耗时或到客速度。分批方案没有纳入历史效果估算。</Notice>
    </div>
  </Modal>
}
function Explain({f,p,r,close}:{f:Forecast;p:Policy;r:Request;close:()=>void}){
  const rows=f.points.slice().sort((a,b)=>b.date.localeCompare(a.date))
  return <Modal title="建议从何而来" desc="每个历史日提供一种可能情景。日期越近、星期相同，权重越大。" onClose={close}>
    <div class="prose">
      <h3><Wheat size={17}/> {f.method==='corrected'?'修正当日预报':'仅用历史实到'}</h3>
      <p>供餐日 {r.date}，决策日 {f.cutoff}。最晚使用的历史记录为 {rows[0].date}。同一批情景不加星期和时间权重时，建议 {f.simple} 份。</p>
      <p>{f.method==='corrected'?'将各日实到与预报的差额，加到当日预报 '+r.booked+' 份。':'未启用预报或有效配对不足 8 条，使用历史实到构造情景。'}再按活动情况增减 {r.adjust} 份，最少为 0。</p>
      <p>少备与多备的权重为 {p.penalty} ∶ {p.surplus}，对应加权分位点 {(100*f.critical).toFixed(1)}%。未取整目标为 {f.unconstrained} 份。比较邻近整批方案的加权损失并应用产能限制，选择 {f.qty} 份。</p>
      <p>情景的中位数为 {f.mid} 份。P10 至 P90 为历史加权情景范围，不能保证未来覆盖率。筛选窗口内未采用 {f.ignored} 条记录。</p>
      <h3>{rows.length} 条情景明细</h3>
    </div>
    <div class="table-wrap" style="max-height:330px"><table><thead><tr><th>日期</th><th>预报</th><th>实到</th><th>情景份数</th><th>相对权重</th></tr></thead>
      <tbody>{rows.map(d=><tr key={d.date}><td>{d.date}</td><td>{d.booked??'—'}</td><td>{d.actual}</td><td>{d.value}</td><td>{d.weight.toFixed(2)}</td></tr>)}</tbody>
    </table></div>
  </Modal>
}
