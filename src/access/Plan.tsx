import {useEffect,useState} from 'preact/hooks'
import {ArrowRight,Check,CircleHelp,Layers3,RotateCcw,ScanLine} from 'lucide-preact'
import {Notice,Num,Segments} from '../common/ui.tsx'
import {checks,fnum,maxBudget,planFor,segment,stale} from './engine.ts'
import type {Bundle,Goal,Portfolio} from './engine.ts'
import {codes,mark} from './io.ts'
import type {Session} from './io.ts'
import {Details,Diagram} from './Diagram.tsx'
export type Context={
  p:Session;db:Portfolio;b:Bundle;r:ReturnType<typeof planFor>;set:(x:Partial<Session>)=>void;
  edit:(i:number)=>void;go:(dest:string)=>void
}
export const money=(n:number)=>'¥ '+fnum(n)
export function Strategy({p,set}:{p:Session;set:Context['set']}){
  return <Segments<Goal> label="优先目标" value={p.target} items={[[ 'trips','人次优先'],['pairs','需求条数优先']]}
    change={target=>set({target,custom:null})}/>
}
export function Budget({p,db,set}:{p:Session;db:Portfolio;set:Context['set']}){
  const [draft,write]=useState(p.budget)
  useEffect(()=>write(p.budget),[p.budget])
  const max=db.byCost.at(-1)!.cost
  const send=(x:number)=>{write(x);if(Number.isSafeInteger(x)&&x>=0&&x<=maxBudget)set({budget:x,custom:null})}
  return <div class="budget">
    <div class="between responsive">
      <label class="budget-label"><span>预算（元）</span><Num label="改造预算" value={draft} set={send} max={maxBudget}/></label>
      <Strategy p={p} set={set}/>
    </div>
    {draft!==p.budget&&<small role="alert" class="warn-text">请填 0 至 1 亿元的整数，暂沿用 {money(p.budget)}。</small>}
    <div class="budget-line"><small>0</small><input type="range" min="0" max={Math.max(max,1)} step="1" aria-label="预算滑块" value={Math.min(p.budget,max)} onInput={e=>send(+e.currentTarget.value)} disabled={!max}/><small>{fnum(max)}</small></div>
  </div>
}

function Reason({db,b}:Pick<Context,'db'|'b'>){
  if(!b.ids.length)return <p>试选路段，观察新增人次和估价的变化。</p>
  const each=db.actions.flatMap((_,i)=>b.mask&(1<<i)?[mark(i)+' 单独改造增加 '+fnum(db.all[1<<i].served-db.now.served)+' 人次']:[])
  return <p>{each.slice(0,3).join('，')}{each.length>3?' 等':''}。{each.length>1&&<>这 {each.length} 段一起改造，合计增加 <b>{fnum(b.served-db.now.served)} 人次</b>。</>}</p>
}
export function Takeaways({ctx}:{ctx:Context}){
  const {db,p,b,r,set,go}=ctx
  const extra=b.served-db.now.served
  const over=b.cost>p.budget
  const next=r.next
  return <section class="card choice-panel">
    <div class="summary-strip">
      <div class="between">
        <b>{p.custom===null?'推荐方案':'手动试选'}　{codes(db,b)}</b>
        {p.custom===null?<span>{fnum(r.feasible.length)} 组预算内方案</span>:<button onClick={()=>set({custom:null})}><RotateCcw/>恢复推荐</button>}
      </div>
      <div class="summary-nums" aria-live="polite">
        <div><small>可满足人次 / 日</small><strong>{fnum(b.served)}<small> / {fnum(db.total)}</small></strong></div>
        <div><small>比现状多</small><strong>+{fnum(extra)}</strong></div>
        <div><small>估算投入（元）</small><strong>{fnum(b.cost)}</strong></div>
      </div>
      <div class="cover-bar"><i style={{width:db.now.served/db.total*100+'%'}}/><i style={{width:extra/db.total*100+'%'}}/></div>
      <div class="between"><span>现状 {fnum(db.now.served)} 人次</span><span>模拟满足 {b.pairs} / {p.campus.needs.length} 条需求</span></div>
    </div>
    <div class="choose-body">
      <Budget p={p} db={db} set={set}/>
      {over&&<Notice type="warn">试选已超过预算 {money(b.cost-p.budget)}，仅用于比较。</Notice>}
      <div class="between"><h3>改造路段</h3><button class="link" onClick={()=>set({custom:0})} disabled={b.mask===0}>清空试选</button></div>
      <div class="actions-list">
        {db.actions.map((j,i)=>{
          const e=p.campus.links[j],yes=b.ids.includes(j)
          return <button class="one-act" key={j} aria-label={'试选 '+mark(i)+' '+e.note} aria-pressed={yes} onClick={()=>set({custom:b.mask^(1<<i)})}>
            <span class="act-tag">{mark(i)}</span>
            <span class="fill ellipsis">{e.note}</span><span class="money">{money(e.cost)}</span>
            <span class="act-check">{yes&&<Check/>}</span>
          </button>
        })}
        {!db.actions.length&&<Notice>没有带估价的障碍段。可在「走访记录」补录。</Notice>}
      </div>
      <div class="reason"><Layers3 size={17}/><Reason db={db} b={b}/></div>
      <div class="between responsive">
        {next?<button class="link" onClick={()=>set({budget:next.cost,custom:null})}>试算 {money(next.cost)}</button>:<small>再加预算也无法增加覆盖</small>}
        <button class="btn primary" onClick={()=>go('compare')}>比较方案 <ArrowRight/></button>
      </div>
    </div>
  </section>
}

export function Followup({ctx}:{ctx:Context}){
  const {p,b,edit}=ctx,s=p.campus
  const options=checks(s,b)
  if(!options.length)return <section class="card pad"><h2>待核验路段</h2><p class="muted">本次记录中暂无待核验或过期的可通路段。</p></section>
  return <section class="card to-verify">
    <div class="card-head"><h2><ScanLine/>优先核验哪里</h2><span class="tag neutral">{options.length} 段待核验</span></div>
    <div class="verify-body">
      <small>保留当前试算组合，逐段假设核验通过。显示可能新增的人次，结果不累加。</small>
      {options.map(item=>{
        const e=s.links[item.id]
        return <button class="verify-row" onClick={()=>edit(item.id)} key={item.id}>
          <CircleHelp/><span class="fill"><b>{segment(s,e)}</b><small>{stale(s,e)?'记录过期':'待核验'} · {e.note}</small></span>
          <b>+{fnum(item.extra)} 人次</b><ArrowRight/></button>
      })}
    </div>
  </section>
}
export function Plan({ctx}:{ctx:Context}){
  const {p,db,b,set,edit}=ctx,s=p.campus
  const pick=(selected:number)=>set({selected})
  return <div class="access-grid">
    <Diagram s={s} db={db} b={b} selected={p.selected} pick={pick} edit={edit}/>
    <Takeaways ctx={ctx}/>
    <Details s={s} b={b} db={db} selected={p.selected} pick={selected=>{pick(selected);document.querySelector('.diagram-card')?.scrollIntoView({block:'center'})}}/>
    <Followup ctx={ctx}/>
  </div>
}
