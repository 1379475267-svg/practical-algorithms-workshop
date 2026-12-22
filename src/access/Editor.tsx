import {useState} from 'preact/hooks'
import {Plus,Trash2} from 'lucide-preact'
import {DialogButtons,Labeled,MiniButton,Modal,Notice,Num,Segments} from '../common/ui.tsx'
import {errorText} from '../common/check.ts'
import {candidate,limits,parseCampus,segment,stale,states} from './engine.ts'
import type {Campus,Link} from './engine.ts'
export type Part='base'|'nodes'|'links'|'needs'
export type EditRequest={s:Campus;part:Part;focus?:number;create?:boolean}

function Endpoints({s,value,set,name}:{s:Campus;value:number;set:(v:number)=>void;name:string}){
  return <select value={value} aria-label={name} onChange={e=>set(+e.currentTarget.value)}>{s.nodes.map((q,i)=><option value={i}>{q.name}</option>)}</select>
}
function Fields({s,e,change}:{s:Campus;e:Link;change:(v:Partial<Link>)=>void}){
  return <div class="stack">
    <div class="fields">
      <Labeled name="路段一端"><Endpoints s={s} name="路段一端" value={e.a} set={a=>change({a})}/></Labeled>
      <Labeled name="路段另一端"><Endpoints s={s} name="路段另一端" value={e.b} set={b=>change({b})}/></Labeled>
      <Labeled name="双向长度（米）"><Num label="双向长度" value={e.metres} set={metres=>change({metres})} min={1} max={50000}/></Labeled>
      <Labeled name="通行状态">
        <select aria-label="通行状态" value={e.state} onChange={ev=>{
          const state=ev.currentTarget.value as Link['state']
          change({state,cost:state==='block'?e.cost:0,checked:state===e.state?e.checked:''})
        }}>{Object.entries(states).map(([k,v])=><option value={k}>{v}</option>)}</select>
      </Labeled>
      <Labeled name="最近核验日" hint={e.state==='pass'?'标记可通必须填写':'若尚未核验可留空'}>
        <input aria-label="最近核验日" type="date" value={e.checked} max={s.asOf} onInput={ev=>change({checked:ev.currentTarget.value})}/>
      </Labeled>
      <Labeled name="改造估价（元）" hint="障碍段填 0 元表示暂不参与改造">
        <Num label="改造估价" value={e.cost} max={5000000} disabled={e.state!=='block'} set={cost=>change({cost})}/>
      </Labeled>
    </div>
    <Labeled name="记录或障碍简述"><input aria-label="路段记录" value={e.note} maxLength={60} onInput={ev=>change({note:ev.currentTarget.value})}/></Labeled>
    {stale(s,e)&&e.checked&&<Notice type="warn">核验距评估日超过 {s.days} 天，将暂按待核验处理。</Notice>}
  </div>
}

export function Editor({request,apply,close}:{request:EditRequest;apply:(s:Campus)=>void;close:()=>void}){
  const [s,set]=useState(request.s),[part,tab]=useState(request.part)
  const [error,show]=useState(''),[ix,select]=useState(request.focus??0)
  const one=request.focus!==undefined
  function change(x:Partial<Campus>){set({...s,...x});show('')}
  function save(){
    try{apply(parseCampus(s))}catch(e){show(errorText(e))}
  }
  function removeNode(i:number){
    if(s.needs.some(t=>t.from===i||t.to===i)||s.links.some(e=>e.a===i||e.b===i)){show('该地点仍在使用，请先调整路段和需求。');return}
    const r=(v:number)=>v>i?v-1:v
    change({nodes:s.nodes.filter((_,j)=>j!==i),links:s.links.map(e=>({...e,a:r(e.a),b:r(e.b)})),needs:s.needs.map(t=>({...t,from:r(t.from),to:r(t.to)}))})
  }
  function addLink(){
    for(let a=0;a<s.nodes.length;a++)for(let b=a+1;b<s.nodes.length;b++){
      if(s.links.some(e=>e.a===a&&e.b===b||e.b===a&&e.a===b))continue
      select(s.links.length)
      change({links:[...s.links,{a,b,metres:100,note:'待补充',state:'unknown',checked:'',cost:0}]});return
    }
    show('现有地点之间已录完所有双向路段，可先增加地点。')
  }
  function addNode(){
    const used=new Set(s.nodes.map(q=>q.x+'-'+q.y))
    for(const y of [22,50,78,35,65,10,90])for(const x of [15,39,61,84,27,75]){
      if(!used.has(x+'-'+y)){change({nodes:[...s.nodes,{name:'地点'+(s.nodes.length+1),x,y}]});return}
    }
  }
  const link=s.links[ix]
  return <Modal title={one?'路段核验记录':request.create?'新建片区':'编辑片区'} wide={!one} onClose={close}
    desc={one?'按照同一通行条件记录。改变状态后请重新填写核验日。':'修改后点击保存，预算推演将按新路网重新计算。'}
    foot={<>{error&&<div class="editor-error" role="alert">{error}</div>}<DialogButtons close={close} confirm={save} text="保存并计算"/></>}>
    <div class="stack">
      {!one&&<Segments<Part> items={[[ 'base','评估设置'],['nodes','地点 '+s.nodes.length],['links','路段 '+s.links.length],['needs','需求 '+s.needs.length]]} value={part} change={tab} label="资料类型"/>}
      {part==='base'&&<>
        <div class="fields">
          <Labeled name="片区名称"><input aria-label="片区名称" value={s.name} maxLength={32} onInput={e=>change({name:e.currentTarget.value})}/></Labeled>
          <Labeled name="可通记录有效天数"><Num value={s.days} set={days=>change({days})} min={1} max={3650} label="可通记录有效天数"/></Labeled>
          <Labeled name="评估日"><input type="date" value={s.asOf} aria-label="评估日" onInput={e=>change({asOf:e.currentTarget.value})}/></Labeled>
        </div>
        <Labeled name="统一通行条件" hint="本片区的全部记录使用同一套现场判断标准。其他通行条件请另存文件。">
          <input value={s.profile} maxLength={80} aria-label="统一通行条件" onInput={e=>change({profile:e.currentTarget.value})}/>
        </Labeled>
        <Notice>先录地点，再录路段，最后填写各方向的汇总人次和距离上限。经费与优先目标可在「改造推演」中调整。示意图位置只用于展示。</Notice>
      </>}
      {part==='nodes'&&<>
        <div class="between responsive"><small>横向 6–94，纵向 8–92。左上角为原点。请留足文字间距。</small>
          <button class="btn secondary" disabled={s.nodes.length>=limits.nodes} onClick={addNode}><Plus/>添加地点</button></div>
        <div class="table-wrap edit"><table class="node-editor"><thead><tr><th>位置名称</th><th>横向 %</th><th>纵向 %</th><th>操作</th></tr></thead>
          <tbody>{s.nodes.map((q,i)=>{
            const patch=(v:Partial<typeof q>)=>change({nodes:s.nodes.map((p,j)=>i===j?{...p,...v}:p)})
            return <tr key={i}><td><input aria-label={'地点名称'+(i+1)} value={q.name} maxLength={14} onInput={e=>patch({name:e.currentTarget.value})}/></td>
              <td><Num value={q.x} label={'横向'+i} set={x=>patch({x})} min={6} max={94}/></td>
              <td><Num value={q.y} label={'纵向'+i} set={y=>patch({y})} min={8} max={92}/></td>
              <td><MiniButton label={'删除地点'+(i+1)} disabled={s.nodes.length<=2} onClick={()=>removeNode(i)}><Trash2/></MiniButton></td></tr>
          })}</tbody></table></div>
      </>}
      {part==='links'&&<>
        {!one&&<div class="wrap-row">
          <select class="fill" aria-label="选择路段" value={ix} onChange={e=>select(+e.currentTarget.value)}>{s.links.map((e,i)=><option value={i}>{(i+1)+'. '+segment(s,e)}</option>)}</select>
          <button class="btn secondary" disabled={s.links.length>=limits.links} onClick={addLink}><Plus/>添加路段</button>
          <MiniButton label="删除这条路段" disabled={s.links.length<=1} onClick={()=>{change({links:s.links.filter((_,j)=>j!==ix)});select(Math.max(0,ix-1))}}><Trash2/></MiniButton>
        </div>}
        <Fields s={s} e={link} change={v=>change({links:s.links.map((e,j)=>j===ix?{...e,...v}:e)})}/>
        <small>已估价 {s.links.filter(candidate).length} / 12 段　核验条件为「{s.profile}」</small>
      </>}
      {part==='needs'&&<>
        <div class="between responsive"><small>每条需求对应一组汇总出行。距离上限填 0 表示不限距离。</small>
          <button class="btn secondary" disabled={s.needs.length>=limits.needs} onClick={()=>change({needs:[...s.needs,{from:0,to:1,trips:1,limit:0}]})}><Plus/>添加需求</button></div>
        <div class="table-wrap edit"><table class="needs-editor"><thead><tr><th>起点</th><th>终点</th><th>每日人次</th><th>上限米</th><th>操作</th></tr></thead>
          <tbody>{s.needs.map((q,i)=>{
            const patch=(v:Partial<typeof q>)=>change({needs:s.needs.map((p,j)=>i===j?{...p,...v}:p)})
            return <tr key={i}><td><Endpoints s={s} name={'起点'+i} value={q.from} set={from=>patch({from})}/></td>
              <td><Endpoints s={s} name={'终点'+i} value={q.to} set={to=>patch({to})}/></td>
              <td><Num value={q.trips} label={'每日人次'+i} set={trips=>patch({trips})} min={1}/></td>
              <td><Num value={q.limit} label={'上限米'+i} set={limit=>patch({limit})} max={1000000}/></td>
              <td><MiniButton label={'删除需求'+i} disabled={s.needs.length<=1} onClick={()=>change({needs:s.needs.filter((_,j)=>j!==i)})}><Trash2/></MiniButton></td></tr>
          })}</tbody></table></div>
      </>}
    </div>
  </Modal>
}
