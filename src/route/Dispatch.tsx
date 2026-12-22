import {useState} from 'preact/hooks'
import { ArrowRight, CheckCircle2, FileDown, MapPin, Undo2 } from 'lucide-preact'
import { DialogButtons, Labeled, Modal, Notice, Num, download } from '../common/ui.tsx'
import { clock, legsOf, titleOf } from './engine.ts'
import type { Rules, Score, Trip } from './engine.ts'
import { manifest } from './io.ts'
import { distance } from './Compare.tsx'

export function Dispatch({t,r,s,update}:{t:Trip;r:Rules;s:Score;update:(v:Partial<Rules>)=>void}){
  const legs=legsOf(t,r,s)
  const [actual,setActual]=useState<number|null>(null)
  const next=legs[r.done.length]
  const depart=next?next.arrival-next.ride:0
  const valid=actual!=null && Number.isInteger(actual)&&actual>depart&&actual<=50000
  const people=t.stops.reduce((a,st)=>a+st.people,0)-r.done.reduce((a,d)=>a+t.stops[d.id-1].people,0)
  function commit(){
    if(valid&&next?.to) {
      update({done:[...r.done,{id:next.to,arrival:actual,ride:actual-depart}],first:null})
      setActual(null)
    }
  }
  return <section class="stack">
    <div class="drive-card card">
      <div>
        <div class="row"><span class="drive-status">{people?'下一站':'送达完成'}</span><span>已送 {r.done.length} / {t.stops.length} 站　·　车上 {people} 人</span></div>
        <h2>{next?<><MapPin/>{titleOf(t,next.to)}{!next.to&&'（返程）'}</>:'全部乘客已送达'}</h2>
        <p>{next?'预计 '+clock(t.start+next.arrival)+' 到达，行车 '+next.ride+' 分钟'+(next.to?'，本站下车 '+t.stops[next.to-1].people+' 人':''):'末站服务结束于 '+clock(t.start+s.duration)}</p>
      </div>
      <div class="wrap-row no-print">
        <button class="btn" onClick={()=>update({done:r.done.slice(0,-1),first:null})} disabled={!r.done.length}><Undo2/>撤销上一站</button>
        {!!next?.to&&<button class="btn drive-action" onClick={()=>setActual(next.arrival)}><CheckCircle2/>记录到站</button>}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>司机行程单</h2><button class="btn thin no-print" onClick={()=>download('归线-司机行程单.csv',manifest(t,r,s))}><FileDown/>导出行程单</button></div>
      <div class="drive-title">
        <b>{t.origin}</b> · {clock(t.start)} 发车　|　共 {s.duration} 分钟{t.metres?'　|　'+distance(s)+' km':''}　|　{r.back?'送完返回起点':'送完结束'}
      </div>
      <div class="table-wrap"><table><thead><tr>
        <th>序号</th><th>路线</th><th>行车用时</th><th>到达时刻</th><th>下车人数</th><th>停靠</th><th>最迟到达</th><th>状态</th>
      </tr></thead><tbody>
        {legs.map((l,i)=>{
          const st=t.stops[l.to-1]
          return <tr key={i} class={i===r.done.length?'highlight':''}>
            <td>{i+1}</td><td>{titleOf(t,l.from)} <ArrowRight size={13}/> {titleOf(t,l.to)}</td>
            <td>{l.ride} 分钟</td><td><b>{clock(t.start+l.arrival)}</b>{l.done?'（已记）':''}</td><td>{st?st.people+' 人':'—'}</td>
            <td>{l.dwell} 分钟</td><td>{st?.due!=null?clock(t.start+st.due):'—'}</td>
            <td class={l.late?'warn-text':''}>{l.late?'晚 '+l.late+' 分':l.done?'已送达':!l.to?'返程':i===r.done.length?'下一站':'待送达'}</td>
          </tr>
        })}
      </tbody></table></div>
    </div>
    <Notice>请在出发前或停车后由调度员操作。记录实际到达分钟后，已走部分固定，系统按停靠时长和当前路况重排剩余站点。里程始终按输入数据汇总。</Notice>
    {actual!==null&&next&&<Modal title={'记录到站 · '+titleOf(t,next.to)} onClose={()=>setActual(null)}
      foot={<DialogButtons close={()=>setActual(null)} confirm={commit} text="确认并重排" disabled={!valid}/>}>
      <div class="stack">
        <Labeled name="实际到达时距离发车的分钟数" hint={'预计发车后 '+next.arrival+' 分钟到达。请把预填值改成实际用时。'}>
          <Num label="实际到达分钟" value={actual} set={setActual} min={depart+1} max={50000}/>
        </Labeled>
        {valid?<Notice type="ok">到达时刻 {clock(t.start+actual)}，本站行车 {actual-depart} 分钟。按计划停靠 {next.dwell} 分钟后继续。</Notice>:
          <Notice type="warn">请输入大于上一站离开时间（第 {depart} 分钟）的整数。</Notice>}
      </div>
    </Modal>}
  </section>
}
