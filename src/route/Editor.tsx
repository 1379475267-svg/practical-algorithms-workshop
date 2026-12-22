import { useState } from 'preact/hooks'
import { ArrowRight, Plus, Trash2 } from 'lucide-preact'
import { DialogButtons, Labeled, MiniButton, Modal, Notice, Num, Segments, Toggle } from '../common/ui.tsx'
import { errorText } from '../common/check.ts'
import { clock, parseTrip } from './engine.ts'
import type { Trip, Stop } from './engine.ts'

const blank=(n:number)=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:NaN))
export function emptyTrip():Trip{
  return {title:'新接驳单',origin:'出发点',start:480,seats:4,minutes:blank(5),metres:null,
    stops:Array.from({length:4},(_,i)=>({name:'目的地 '+(i+1),people:1,dwell:0,due:null}))}
}
export function TripEditor({trip,close,apply,isNew,hasDone}:{trip:Trip;close:()=>void;apply:(t:Trip)=>void;isNew:boolean;hasDone:boolean}){
  const [v,set]=useState(()=>structuredClone(trip))
  const [err,error]=useState('')
  const [paired,pair]=useState(isNew)
  const [mode,choose]=useState<'minutes'|'metres'>('minutes')
  const change=(obj:Partial<Trip>)=>{set({...v,...obj});error('')}
  const updateStop=(n:number,s:Partial<Stop>)=>change({stops:v.stops.map((q,i)=>i===n?{...q,...s}:q)})
  const names=[v.origin,...v.stops.map(s=>s.name)]
  const a=v[mode]
  const updateCell=(row:number,col:number,num:number)=>{
    const mat=a!.map(r=>r.slice())
    mat[row][col]=num
    if(paired)mat[col][row]=num
    change({[mode]:mat})
  }
  function add(){
    const extend=(m:number[][])=>[...m.map(r=>[...r,NaN]),[...Array(m.length).fill(NaN),0]]
    let n=v.stops.length+1
    while(names.includes('目的地 '+n))n++
    change({stops:[...v.stops,{name:'目的地 '+n,people:1,dwell:0,due:null}],minutes:extend(v.minutes),
      metres:v.metres&&extend(v.metres)})
  }
  function remove(i:number){
    const shrink=(m:number[][])=>m.filter((_,k)=>k!==i+1).map(r=>r.filter((_,k)=>k!==i+1))
    change({stops:v.stops.filter((_,j)=>j!==i),minutes:shrink(v.minutes),metres:v.metres&&shrink(v.metres)})
  }
  function compute(){
    try {apply(parseTrip(v))}
    catch(e){error(errorText(e))}
  }
  const missing=(arr:number[][])=>arr.flat().filter(n=>!Number.isFinite(n)).length
  return <Modal wide title={isNew?'新建接驳单':'编辑接驳单'} onClose={close}
    desc="同一起点上车，支持 1 至 8 个不同目的地。乘客同站下车时合并人数。"
    foot={<>{err&&<span role="alert" class="fill warn-text">{err}</span>}<DialogButtons close={close} confirm={compute} text="计算路线"/></>}>
    {hasDone&&<Notice type="warn">提交新行程会清除当前已送记录。要继续本次行程，请返回并使用路况调整。</Notice>}
    <div class="fields four">
      <Labeled name="班次名称"><input aria-label="班次名称" value={v.title} maxLength={24} onInput={e=>change({title:e.currentTarget.value})}/></Labeled>
      <Labeled name="起点"><input aria-label="起点" value={v.origin} maxLength={16} onInput={e=>change({origin:e.currentTarget.value})}/></Labeled>
      <Labeled name="发车时间"><input aria-label="发车时间" type="time" value={isFinite(v.start)?clock(v.start):''} onInput={e=>change({start:e.currentTarget.valueAsNumber/60000})}/></Labeled>
      <Labeled name="乘客座位数"><Num value={v.seats} label="乘客座位数" min={1} max={60} set={seats=>change({seats})}/></Labeled>
    </div>
    <div class="between section-title"><h3>送达清单</h3><button class="link" onClick={add} disabled={v.stops.length>=8}><Plus/>添加目的地</button></div>
    <div class="table-wrap edit">
      <table class="stop-editor"><thead><tr><th>序</th><th>站点</th><th>下车人数</th><th>停靠 / 分</th><th>发车后最迟几分钟到</th><th>对应时刻</th><th/></tr></thead>
      <tbody>{v.stops.map((s,i)=><tr key={i}><td>{i+1}</td>
        <td><input aria-label={'目的地名称'+(i+1)} maxLength={16} value={s.name} onInput={e=>updateStop(i,{name:e.currentTarget.value})}/></td>
        <td><Num label={s.name+'乘客人数'} min={1} max={60} value={s.people} set={people=>updateStop(i,{people})}/></td>
        <td><Num label={s.name+'停靠'} max={60} value={s.dwell} set={dwell=>updateStop(i,{dwell})}/></td>
        <td><Num label={s.name+'最迟到达'} max={1440} value={s.due} set={num=>updateStop(i,{due:Number.isNaN(num)?null:num})} placeholder="不限"/></td>
        <td>{s.due!=null&&isFinite(v.start)?clock(v.start+s.due):'—'}</td>
        <td><MiniButton label={'删除'+s.name} onClick={()=>remove(i)} disabled={v.stops.length===1}><Trash2/></MiniButton></td>
      </tr>)}</tbody></table>
    </div>
    <div class="between section-title responsive"><h3>两站之间的行车数据</h3>
      <Segments value={mode} change={choose} items={[[ 'minutes','时间 / 分钟' ],['metres','距离 / 米（可选）']]} label="行车数据类型"/>
    </div>
    <div class="between responsive" style="margin-bottom:10px"><small>每一行从左侧站点出发，列名为到达站。可填实测值或预计值。</small>
      <Toggle value={paired} onChange={pair}>同时填写反向</Toggle></div>
    {a ? <>
      <div class="table-wrap edit"><table class="matrix-editor"><thead><tr><th>从 <ArrowRight size={13}/> 到</th>{names.map((s,i)=><th key={i} title={s}>{s.slice(0,6)}</th>)}</tr></thead>
        <tbody>{a.map((r,i)=><tr key={i}><th>{names[i].slice(0,6)}</th>{r.map((m,j)=><td key={j}>
          {i===j?<span class="silent">—</span>:<Num label={names[i]+'至'+names[j]+(mode==='minutes'?'分钟':'米')} min={1} max={mode==='minutes'?1440:2000000} value={m} set={n=>updateCell(i,j,n)} placeholder="待填"/>}
        </td>)}</tr>)}</tbody></table></div>
      <div class="between" style="margin-top:10px"><small>{missing(a)?'还需填写 '+missing(a)+' 个数值':'数据已填写，提交时会校验范围'}</small>
        {mode==='metres'&&<button class="link" onClick={()=>change({metres:null})}>清空并停用距离数据</button>}</div>
    </>:<div class="between responsive"><small>仅用时间就能计算顺序。启用后需填完整的米数矩阵。</small><button class="btn" onClick={()=>change({metres:blank(names.length)})}>启用距离</button></div>}
    <Notice>录入自己的站点或修改路网后，系统用顺序图展示结果。停靠时间计入总时长，包括末站。</Notice>
  </Modal>
}
