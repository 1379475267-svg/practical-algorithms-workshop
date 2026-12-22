import {useEffect,useMemo,useState} from 'preact/hooks'
import {ArrowRight, ChartLine, CirclePlay, Download, FlaskConical, Search} from 'lucide-preact'
import {Choose,Metric,Notice,Segments,Stepper,download} from '../common/ui.tsx'
import {csvText} from '../common/csv.ts'
import {backtest} from './engine.ts'
import type {Metric as Stats,Policy,Prediction} from './engine.ts'
import type {Session} from './io.ts'
import {resultsCSV} from './io.ts'
import {catalogue,difference,experiments,studyPolicy,timing,predictSite,reference,scores,siteScore} from './library.ts'
import type {SiteScore} from './library.ts'
import {Trend} from './Charts.tsx'
import {Audit,DayReview} from './Verification.tsx'
const num=(n:number)=>n.toLocaleString('zh-CN')
const ratio=(d:number)=>(100*d).toFixed(1)+'%'
const direction=(before:number,after:number)=>{
  if(before===0)return after?'增加 '+num(after):'持平'
  const v=difference(before,after)
  if(v===0)return '持平'
  const change=Math.abs(v)
  return (v>0?'下降 ':'增加 ')+(change<0.01?'不足 0.01':change.toFixed(change<0.1?2:1))+'%'
}
const groupName=(p:Policy)=>'少备权重 '+p.penalty+'、多备权重 '+p.surplus
function Results({summary,policy:p,publicMode=false}:{summary:ReturnType<typeof scores>;policy:Policy;publicMode?:boolean}){
  const {model:m,base:b,same}=summary
  const rows:[string,Stats][]=[['当前策略',m],[p.useBooked?(publicMode?'按原预报':'按预报或同星期'):'同星期参照',b]]
  rows.push(['等权情景',summary.simple])
  if(p.useBooked)rows.push(['同星期中位数',same])
  return <>
    <section class="metrics card test-metrics">
      <Metric title="加权损失" value={num(m.cost)} suffix="分" accent={m.cost<=b.cost} negative={m.cost>b.cost} note={'较参照'+direction(b.cost,m.cost)}/>
      <Metric title="多备合计" value={num(m.over)} suffix="份" note={'参照 '+num(b.over)+' 份'}/>
      <Metric title="少备合计" value={num(m.short)} suffix="份" note={'参照 '+num(b.short)+' 份'}/>
      <Metric title="P10–P90 实际覆盖" value={ratio(m.coverage)} note={'共 '+num(m.n)+' 个站点日'}/>
    </section>
    <section class="card evaluation-table">
      <div class="card-head"><h2>在同一批日期上比较</h2><small>{groupName(p)}，每批 {p.batch} 份，提前 {p.lead} 天</small></div>
      <div class="table-wrap">
        <table><thead><tr><th>方法</th><th class="num">日均绝对偏差</th><th class="num">日均偏差</th><th class="num">多备 / 份</th><th class="num">少备 / 份</th><th class="num">少备日占比</th><th class="num">加权损失</th></tr></thead>
          <tbody>{rows.map(([name,d],i)=><tr key={i} class={i===0?'highlight':''}>
            <td>{name}</td><td class="num">{d.mae.toFixed(2)} 份</td><td class="num">{d.bias>=0?'+':''}{d.bias.toFixed(2)} 份</td>
            <td class="num">{num(d.over)}</td><td class="num">{num(d.short)}</td><td class="num">{ratio(d.shortDays/d.n)}</td><td class="num">{num(d.cost)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div class="eval-note">
        <p class="small baseline-note">等权情景使用相同的历史记录，取消近期和同星期加权。当前策略相比等权情景，损失{direction(summary.simple.cost,m.cost)}。</p>
        <Notice type={m.over>b.over||m.short>b.short?'warn':'info'}>
          相对参照，多备量{direction(b.over,m.over)}，少备量{direction(b.short,m.short)}。加权损失按「多备份数 × {p.surplus} + 少备份数 × {p.penalty}」计算。多备与少备是计划量和实到量的差，不能等同于实际浪费或未就餐人数。
        </Notice>
      </div>
    </section>
  </>
}

export function Backtest({session:s,openHistory,viewDay}:{session:Session;openHistory:()=>void;viewDay:(d:Prediction)=>void}){
  const [range,setRange]=useState('30')
  const [testPolicy,change]=useState('active')
  const p=useMemo(()=>testPolicy==='active'?s.policy:{...s.policy,
    penalty:experiments[Number(testPolicy)].penalty,surplus:experiments[Number(testPolicy)].surplus},[s.policy,testPolicy])
  const [page,pageTo]=useState(1)
  const days=s.series.days
  const test=useMemo(()=>{
    const valid=days.filter(d=>d.flag==='normal')
    const start=range==='year'?'2019-01-01':range==='all'?days[0].date:valid.at(-Number(range))?.date??days[0].date
    return backtest(days,p,start,range==='year'?'2019-12-31':days.at(-1)!.date)
  },[days,p,range])
  const perPage=12
  const pages=Math.ceil(test.length/perPage), current=Math.min(page,pages)
  const results=test.slice().reverse().slice((current-1)*perPage,current*perPage)
  const ranges:[string,string][]=[['30','近 30 个正常日'],['90','近 90 个正常日'],['all','全部可用日期']]
  if(days.some(d=>d.date.startsWith('2019-')))ranges.push(['year','固定 2019 年'])
  const policies:[string,string][]=[['active','沿用备餐策略'],...experiments.map((e,i):[string,string]=>[String(i),e.label+' '+e.penalty+'∶'+e.surplus])]
  return <div class="stack">
    <section class="card pad eval-settings">
      <div><h2>逐日回测</h2><p class="small">提前 {p.lead} 天做决定，只使用决策日之前的正常记录。已排除历史活动、售罄和停餐日。</p></div>
      <div class="wrap-row no-print">
        <Choose label="回测范围" value={range} options={ranges} onChange={n=>{setRange(n);pageTo(1)}}/>
        <Choose label="回测策略" value={testPolicy} options={policies} onChange={change}/>
        <button class="btn" disabled={!test.length} onClick={()=>download('饭量簿-逐日回测.csv',resultsCSV(test,p,s.origin))}><Download/>导出</button>
      </div>
    </section>
    {test.length===0?<div class="card pad"><p>回测需要先有至少 8 个正常日，再用之后的一天或多天检验。</p><button class="link" onClick={openHistory}>补充记录 <ArrowRight/></button></div>:<>
      <Results policy={p} summary={scores(test,p)}/>
      <section class="card trend-card">
        <div class="card-head"><h2><ChartLine/>备餐建议与实际就餐</h2><small>{test[0].date} 至 {test.at(-1)!.date}，图中取最后 {Math.min(60,test.length)} 天</small></div>
        <Trend band label="建议" rows={test.slice(-60).map(d=>({...d,planned:d.qty}))}/>
      </section>
      <section class="card">
        <div class="card-head"><h2>逐日明细 <small>第 {current} / {pages} 页</small></h2><small>回测时活动增减固定为 0，预报为空时参照同星期中位数。</small></div>
        <div class="table-wrap"><table><thead><tr><th>日期</th><th>预报</th><th>参照</th><th>建议</th><th>实到</th><th>多备 / 少备</th><th>情景区间</th><th/></tr></thead><tbody>
          {results.map(d=><tr key={d.date}><td>{d.date}</td><td>{d.booked??'—'}</td><td>{d.base}</td><td><b>{d.qty}</b></td><td>{d.actual}</td>
            <td>{d.qty===d.actual?'吻合':(d.qty>d.actual?'多 ':'少 ')+Math.abs(d.qty-d.actual)+' 份'}</td><td>{d.low} – {d.high}</td>
            <td><button class="link no-print" onClick={()=>viewDay(d)}>带入备餐页</button></td></tr>)}
        </tbody></table></div>
        <Stepper page={current} pages={pages} onPage={pageTo}/>
      </section>
    </>}
  </div>
}

type Population={result:ReturnType<typeof scores>;indices:SiteScore[]}
const cache=new Map<number,Population>()
export function PublicLab({load}:{load:(index:number,p:Policy)=>void}){
  const [experiment,setExp]=useState(0)
  const [horizon,setHorizon]=useState(0)
  const [audit,showAudit]=useState(false)
  const [daily,inspect]=useState<number|null>(null)
  const key=experiment+10*horizon
  const [status,setStatus]=useState(0)
  const [run,restart]=useState(0)
  const [page,go]=useState(1)
  const [query,filter]=useState('')
  const [which,sort]=useState('id')
  const [out,finish]=useState<Population|null>(cache.get(0)??null)
  const p=studyPolicy(experiment,horizon)
  // Yield between groups so that a full offline replay stays responsive.
  useEffect(()=>{
    if(cache.has(key)){finish(cache.get(key)!);return}
    let start=0
    const rows:Prediction[]=[],indices:SiteScore[]=[]
    let timer:ReturnType<typeof setTimeout>
    const step=()=>{
      const end=Math.min(start+5,catalogue.length)
      for(let i=start;i<end;i++){
        const a=predictSite(i,p)
        if(!a.length)continue
        rows.push(...a);indices.push(siteScore(i,a,p))
      }
      start=end;setStatus(start)
      if(start<catalogue.length)timer=setTimeout(step,0)
      else{
        const item={result:scores(rows,p),indices}
        cache.set(key,item);finish(item)
      }
    }
    timer=setTimeout(step,5)
    return ()=>clearTimeout(timer)
  },[key,run])
  function runIt(i:number,force=false,h=horizon){
    const slot=i+10*h
    if(!force&&slot===key)return
    if(force)cache.delete(slot)
    finish(cache.get(slot)??null);setExp(i);setHorizon(h);restart(run+1);setStatus(0);go(1)
  }
  const rows=(out?.indices??[]).filter(s=>(s.id+' '+s.name).toLowerCase().includes(query.trim().toLowerCase()))
  if(which!=='id')rows.sort((a,b)=>which==='win'?b.diff-a.diff:a.diff-b.diff)
  const pages=Math.ceil(rows.length/10)
  const wins=out?.indices.filter(x=>x.plan<x.base).length
  const losses=out?.indices.filter(x=>x.plan>x.base).length
  const opt:[string,string][]=experiments.map((e,i)=>[String(i),e.label])
  const baseline=p.useBooked?'原预报':'同星期参照'
  const exportAll=()=>download('饭量簿-南特2019-'+experiments[experiment].label+'-'+timing[horizon].label+'.csv',csvText([
    ['站点编号','站点名','站点日','少备权重','多备权重','建议损失','参照损失','多备','少备','提前天数','参照','数据源'],
    ...(out?.indices??[]).map(x=>[x.id,x.name,x.n,p.penalty,p.surplus,x.plan,x.base,x.over,x.short,p.lead,baseline,'Ville de Nantes 2020-12-15 Licence Ouverte 2.0'])
  ]))
  return <div class="stack">
    <section class="card pad public-intro">
      <div class="between responsive"><h2 class="row"><FlaskConical size={20}/>法国南特 · 2019 年学校食堂回测</h2>
        <div class="wrap-row no-print"><button class="btn secondary" onClick={()=>showAudit(true)}>跨年复核</button>
          <button class="btn" onClick={()=>runIt(experiment,true)} disabled={!out}><CirclePlay/>本机重新计算</button></div></div>
      <p>原预报一般提前两到三周做出。{p.lead===0?'当前模拟供餐当天修正，掌握了更近的历史记录。':p.useBooked?'当前假设提前 '+p.lead+' 天已拿到原预报。':'当前不使用预报，与同星期记录比较。'}只使用决策日之前的实到数据。法国学校的结果不能直接代表国内高校。</p>
      <div class="between responsive"><Segments value={String(experiment)} change={id=>runIt(Number(id))} items={opt} label="公开实验权重"/>
        <div class="row no-print"><span class="muted small">决策时点</span><Choose value={String(horizon)} label="决策时点" options={timing.map((t,i)=>[String(i),t.label])} onChange={id=>runIt(experiment,false,Number(id))}/></div>
        <small class="print-only">{timing[horizon].label}，{experiments[experiment].label}</small></div>
    </section>
    {out?<><Results summary={out.result} policy={p} publicMode/>
      <section class="card">
        <div class="card-head"><div><h2>{out.indices.length} 组有测试记录的站点序列</h2><small>相比{baseline}，{wins} 组加权损失更低，{losses} 组更高，{out.indices.length-wins!-losses!} 组持平。{pages>0&&'明细第 '+page+' / '+pages+' 页'}</small></div>
          <div class="wrap-row no-print">
            <label class="row site-search"><Search size={16}/><input aria-label="搜索站点" placeholder="编号或校名" value={query} onInput={e=>{filter(e.currentTarget.value);go(1)}}/></label>
            <Choose value={which} label="站点排序" onChange={k=>{sort(k);go(1)}} options={[[ 'id','按编号' ],['lose','先看退步'],['win','先看改善']]}/>
            <button class="btn thin" onClick={exportAll}><Download/>导出全部</button>
          </div>
        </div>
        <div class="table-wrap"><table><thead><tr><th>编号</th><th>站点名称</th><th>天数</th><th>{baseline}损失</th><th>策略损失</th><th>损失变化</th><th/></tr></thead><tbody>
          {rows.slice((page-1)*10,page*10).map(x=><tr key={x.idx}><td>{x.id}</td><td>{x.name}</td><td>{x.n}</td><td>{num(x.base)}</td><td>{num(x.plan)}</td>
            <td class={x.plan>x.base?'warn-text':'accent'}>{direction(x.base,x.plan)}</td><td class="no-print"><div class="row">
              <button class="link" aria-label={'复核 '+x.id} onClick={()=>inspect(x.idx)}>逐日核对</button>
              <button class="link" onClick={()=>load(x.idx,p)}>载入站点 <ArrowRight/></button></div></td>
          </tr>)}
        </tbody></table></div>
        {!rows.length&&<p class="pad muted">未找到匹配的编号或校名。</p>}
        <Stepper page={page} pages={pages} onPage={go}/>
      </section>
    </>:<div class="card pad"><p>正在按日期回放 {status} / {catalogue.length} 个候选站点…</p><progress max={catalogue.length} value={status}/></div>}
    <section class="card pad prose">
      {audit&&<Audit close={()=>showAudit(false)}/>}
      {daily!==null&&<DayReview idx={daily} policy={p} close={()=>inspect(null)}/>}
      <h3>数据来源与筛选</h3>
      <p>{reference.source} · {reference.title} · 目录更新 {reference.catalog_modified} · {reference.license}。在 2017–2019 年内按编号、名称和日期分组，保留预报和实到均为 1 至 999 的唯一记录。{reference.cohort} 个站点符合历史长度条件，{reference.sites_with_2019} 个站点在测试年有可用记录。异常日仍可能影响统计，零值剔除也会带来偏差。</p>
      <p>2019 年之前至少有 60 条配对记录才纳入。每个序列回看 48 个有效日，按 1 份整批，不限产能。编号曾变化，记录序列不一定对应唯一实体学校。按名称与类型分组的复核结果见随附实验记录。</p>
      <p>这些数字只比较给定供餐量与历史实到的差异，不包含首批与补餐策略。决策时是否已能取得目标日原预报，须由实际食堂确认。</p>
    </section>
  </div>
}
