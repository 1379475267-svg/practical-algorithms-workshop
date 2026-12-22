import {useEffect, useState } from 'preact/hooks'
import { ArrowRight, Check, Clock3, Flag, Gauge, MapPinned, MoveRight, Pause, Play, Scale, Users, Waypoints } from 'lucide-preact'
import { Metric, Notice, Toggle } from '../common/ui.tsx'
import { clock, headcount, legsOf, titleOf } from './engine.ts'
import type { Trip, Rules, Score, solve } from './engine.ts'
import { MapDrawing } from './Map.tsx'
import { distance, meanExtra, same } from './Compare.tsx'

type Props={trip:Trip;r:Rules;s:Score;plan:ReturnType<typeof solve>;mode:number;go:(page:string)=>void;
  toggleBridge:()=>void;update:(v:Partial<Rules>)=>void;preview:boolean}
export function Plan({trip:t,r,s,plan,mode,go,toggleBridge,update,preview}:Props){
  const legs=legsOf(t,r,s)
  const [active,mark]=useState(-1)
  const [playing,play]=useState(false)
  useEffect(()=>{mark(-1);play(false)},[s])
  useEffect(()=>{
    if(!playing)return
    const timer=setTimeout(()=>{
      if(active+1>=legs.length){mark(-1);play(false)}
      else mark(active+1)
    },2600)
    return ()=>clearTimeout(timer)
  },[playing,active,legs.length])
  const select=(id:number)=>{play(false);mark(id===active?-1:id)}
  const fx=legs[active]
  const compare=plan.input.duration-s.duration
  const timely=headcount(t)-s.latePeople
  const alternative=plan.frontier.find(p=>p.maxExtra<s.maxExtra)
  const last=legs.at(-1)!
  const changed=r.done.length>0
  return <div class="stack r-plan">
    <section class="metrics card r-metrics">
      <Metric title={r.back?'含返程用时':'全程用时'} value={s.duration} suffix="分钟" accent note={'含停靠 '+(s.duration-s.travel)+' 分钟'}/>
      {t.metres&&<Metric title="行驶里程" value={distance(s)} suffix="km" note={r.back?'送完返回起点':'末站结束，不返程'}/>}
      <Metric title="按时送达" value={<>{timely}<span class="small-unit"> / {headcount(t)}</span></>} suffix="人" negative={!!s.latePeople}
        note={s.latePeople?'迟到合计 '+s.lateBy+' 人分钟':'无时限也计为准点'}/>
      <Metric title="最长多坐" value={s.maxExtra} suffix="分钟" note={'人均比直达多 '+meanExtra(t,s)+' 分钟'}/>
      <Metric title={compare?(compare>0?'比登记顺序节省':'比登记顺序增加'):'与登记顺序相比'} value={compare?Math.abs(compare):'持平'} suffix={compare?'分钟':''}
        note={'登记顺序需 '+plan.input.duration+' 分钟'} accent={compare>0} negative={compare<0}/>
    </section>
    <div class="plan-board">
      <section class="map-panel card">
        <div class="card-head">
          <h2><MapPinned/>{mode===-1?'送达顺序':'路线预览'}<span class="tag neutral">{mode===-1?'顺序示意':'模拟路网'}</span></h2>
          <div class="row no-print">
            {mode!==-1&& !changed&&<Toggle value={mode===1} onChange={toggleBridge}>北桥封闭</Toggle>}
            <button class="btn thin" onClick={()=>{mark(playing?-1:0);play(!playing)}}>{playing?<><Pause/>结束回放</>:<><Play/>回放路线</>}</button>
          </div>
        </div>
        <div class="map-window"><MapDrawing trip={t} legs={legs} mode={mode} active={active} select={select} playing={playing}/></div>
        <div class="map-info">
          {fx?<><div class="row"><span class="spot-number">{active+1}</span><b>{titleOf(t,fx.from)}</b><ArrowRight size={16}/><b>{titleOf(t,fx.to)}</b></div>
            <div class="row muted"><span>{fx.ride} 分钟{t.metres?' · '+(fx.metres/1000).toFixed(2)+' km':''}</span><button class="link no-print" onClick={()=>select(-1)}>看全程</button></div></>:
            <><div class="row map-legend"><span><i/>发车点</span><span><i/>送达点</span><span><i/>行车路线</span></div>
            <span class="muted small">点选站点查看路段</span></>}
        </div>
      </section>
      <section class="card time-panel">
        <div class="card-head">
          <h2><Waypoints/>送达顺序</h2><span class="tag">{t.stops.length} 站 · {headcount(t)} 人</span>
        </div>
        <div class="time-list">
          <button class="time-row first" onClick={()=>select(-1)}>
            <span class="time-mark"><Flag size={14}/></span>
            <span class="fill"><strong>{t.origin}</strong><small>乘客全部上车</small></span><b>{clock(t.start)}</b>
          </button>
          {legs.map((l,i)=>{
            const stop=t.stops[l.to-1]
            return <button key={i} class={'time-row '+(l.done?'past ':'')+(active===i?'picked':'')} onClick={()=>select(i)}>
              <span class="time-mark">{l.done?<Check/>:!l.to?<Flag/>:i+1}</span>
              <span class="fill"><strong>{titleOf(t,l.to)}</strong>
                <small>{l.to?<><Users/>{stop.people} 人　·　停靠 {l.dwell} 分{stop.due!=null?'　·　限 '+clock(t.start+stop.due):''}</>:'回到发车点'}</small>
              </span>
              <span class="time-end"><b class={l.late?'warn-text':''}>{clock(t.start+l.arrival)}</b><small class={l.late?'warn-text':''}>{l.late?'晚 '+l.late+' 分':l.done?'已到站':l.to?(l.extra?'多坐 '+l.extra+' 分':'直达'):'返程'}</small></span>
            </button>
          })}
        </div>
        <div class="schedule-foot">
          <span class="row"><Clock3 size={15}/>{clock(t.start+last.arrival+last.dwell)} 结束</span>
          <button class="btn primary no-print" onClick={()=>go('drive')}>司机行程单 <ArrowRight/></button>
        </div>
      </section>
    </div>
    {!preview&&<section class="card reasoning">
      <div class="hint-part">
        <div class="hint-icon"><Gauge/></div>
        <div><h3>已比较 {plan.all.length.toLocaleString()} 种顺序</h3>
        <p>{plan.onTime.toLocaleString()} 种全部准点。{same(s,plan.greedy)?'逐站就近与推荐顺序相同。':'逐站就近需 '+plan.greedy.duration+' 分钟，'+plan.greedy.latePeople+' 人迟到。'}</p></div>
      </div>
      <div class="hint-part">
        <div class="hint-icon"><Scale/></div>
        <div class="fill">{alternative?<><h3>{alternative.duration>s.duration?'多开 '+(alternative.duration-s.duration)+' 分钟':alternative.duration===s.duration?'全程用时相同':'少开 '+(s.duration-alternative.duration)+' 分钟'}，最长多坐减少 {s.maxExtra-alternative.maxExtra} 分钟</h3>
          <p>可在相同的时限规则下选择更照顾乘客的方案。</p></>:
          <><h3>{r.respect?'先减少迟到人数，再比较目标':'按所选目标排序'}</h3><p>所有方案均使用相同路况、停靠与返程设置。</p></>}
        </div>
      </div>
      <div class="wrap-row no-print">
        {alternative&&r.goal!=='fair'&&<button class="link" onClick={()=>update({goal:'fair'})}>试试少绕行 <MoveRight/></button>}
        <button class="btn" onClick={()=>go('compare')}>方案对照 <ArrowRight/></button>
      </div>
    </section>}
    {changed&&<Notice>已固定 {r.done.length} 个送达站点。可在司机行程单撤销记录。行程中如需模拟路况，请调整剩余路段的耗时倍率。</Notice>}
  </div>
}
