import {useState} from 'preact/hooks'
import {Plus, Trash2} from 'lucide-preact'
import {errorText} from '../common/check.ts'
import {DialogButtons,Labeled,MiniButton,Modal,Notice,Num,Toggle} from '../common/ui.tsx'
import {LIMITS,optimize,validateOrder} from './engine.ts'
import type {Item,Offcut,Order,Result} from './engine.ts'
import type {Job} from './ledger.ts'
import {post,propose} from './ledger.ts'

export function Editor({initial,close,submit,mode}:{initial:Order;close:()=>void;submit:(o:Order)=>void;mode:string}){
  const [o,set]=useState(()=>structuredClone(initial))
  const [err,error]=useState('')
  const change=(d:Partial<Order>)=>{set({...o,...d});error('')}
  function item(i:number,d:Partial<Item>){change({parts:o.parts.map((p,k)=>k===i?{...p,...d}:p)})}
  function lot(i:number,d:Partial<Offcut>){change({offcuts:o.offcuts.map((p,k)=>k===i?{...p,...d}:p)})}
  function newId(names:string[],prefix:string){
    let i=names.length+1
    while(names.includes(prefix+i))i++
    return prefix+i
  }
  function run(){
    try{
      const v=validateOrder(o)
      optimize(v,0)
      submit(v)
    }catch(e){error(errorText(e))}
  }
  return <Modal title={mode==='edit'?'编辑下料单':mode==='next'?'沿用库存开下一单':'新建下料单'} onClose={close} wide
    desc="单次处理同一材质和截面。所有长度均为整数毫米，单价精确到分。"
    foot={<>{err&&<span class="warn-text fill" role="alert">{err}</span>}<DialogButtons close={close} confirm={run} text="生成排料图"/></>}>
    <div class="fields four">
      <Labeled name="任务名称"><input value={o.title} maxLength={28} aria-label="任务名称" onInput={e=>change({title:e.currentTarget.value})}/></Labeled>
      <Labeled name="材料规格"><input value={o.material} aria-label="材料规格" maxLength={28} disabled={mode==='next'&&o.offcuts.length>0} onInput={e=>change({material:e.currentTarget.value})}/></Labeled>
      <Labeled name="新料每根总长"><Num label="新料每根总长" min={10} value={o.raw} set={raw=>change({raw})}/></Labeled>
      <Labeled name="每根单价 / 元"><Num step={0.01} label="每根单价" value={o.price/100} set={x=>change({price:Math.round(x*100)})}/></Labeled>
      <Labeled name="每刀锯缝"><Num label="每刀锯缝" value={o.kerf} max={100} set={kerf=>change({kerf})}/></Labeled>
      <Labeled name="每根总修边量"><Num label="每根总修边量" value={o.trim} set={trim=>change({trim})}/></Labeled>
      <Labeled name="尾料留用下限"><Num label="尾料留用下限" min={1} value={o.keep} set={keep=>change({keep})}/></Labeled>
      <div class="field"><span>末件与端面恰好重合</span><div style="padding-top:8px"><Toggle value={o.flush} onChange={flush=>change({flush})}>允许少计一刀</Toggle></div></div>
    </div>
    <div class="between section-title"><h3>零件需求</h3><button class="link" onClick={()=>change({parts:[...o.parts,{name:newId(o.parts.map(p=>p.name),'零件 '),mm:NaN,count:1}]})}
      disabled={o.parts.length>=LIMITS.parts}><Plus/>添加零件</button></div>
    <div class="table-wrap edit"><table class="parts-edit"><thead><tr><th>零件名称</th><th>净长 / mm</th><th>数量</th><th/></tr></thead><tbody>
      {o.parts.map((p,i)=><tr key={i}>
        <td><input aria-label={'零件名称'+(i+1)} maxLength={20} value={p.name} onInput={e=>item(i,{name:e.currentTarget.value})}/></td>
        <td><Num label={p.name+'净长'} min={1} value={p.mm} set={mm=>item(i,{mm})}/></td>
        <td><Num label={p.name+'数量'} min={1} max={180} value={p.count} set={count=>item(i,{count})}/></td>
        <td><MiniButton label={'移除'+p.name} disabled={o.parts.length<=1} onClick={()=>change({parts:o.parts.filter((_,j)=>i!==j)})}><Trash2/></MiniButton></td>
      </tr>)}
    </tbody></table></div>
    <div class="between section-title"><h3>可用余料</h3>
      <button class="link" onClick={()=>change({offcuts:[...o.offcuts,{id:newId(o.offcuts.map(x=>x.id),'R-'),mm:NaN}]})} disabled={o.offcuts.length>=LIMITS.offcuts}><Plus/>添加余料</button></div>
    {o.offcuts.length?<div class="table-wrap edit"><table class="lots-edit"><thead><tr><th>库存编号</th><th>实测总长 / mm</th><th/></tr></thead><tbody>
      {o.offcuts.map((b,i)=><tr key={i}>
        <td><input aria-label={'余料编号'+(i+1)} value={b.id} maxLength={20} onInput={e=>lot(i,{id:e.currentTarget.value})}/></td>
        <td><Num label={b.id+'实测总长'} value={b.mm} min={1} set={mm=>lot(i,{mm})}/></td>
        <td><MiniButton label={'移除'+b.id} onClick={()=>change({offcuts:o.offcuts.filter((_,j)=>i!==j)})}><Trash2/></MiniButton></td>
      </tr>)}
    </tbody></table></div>:<p class="small">无库存，将仅使用新料。</p>}
    <Notice>每根余料需使用唯一编号，长度不得超过新料。总修边量按使用的每根材料统一扣除，含修边本身造成的锯缝损耗。更改规格时请同步核实库存。</Notice>
  </Modal>
}

export function ReceiptEditor({job,plan,close,commit}:{job:Job;plan:Result;close:()=>void;commit:(result:Job)=>void}){
  const [rows,set]=useState(()=>propose(job.order,plan,job.ledger.length+1))
  const [err,error]=useState('')
  const [verified,verify]=useState(false)
  const keep=job.order.keep
  function submit(){
    try{commit(post(job,plan,rows))}catch(e){error(errorText(e))}
  }
  return <Modal title="核对出库和留用" desc="请根据实际完工情况登记。样例任务中的数据仅用于演练。" onClose={close} wide
    foot={<>{err&&<span role="alert" class="warn-text fill">{err}</span>}
      <DialogButtons close={close} confirm={submit} text="确认登记" disabled={!verified}/></>}>
    <div class="stack">
      <Notice>将登记 {plan.fresh} 根新料，核销 {plan.bars.length-plan.fresh} 根已用库存。剩下的 {plan.untouched.length} 根原有余料保持不变。</Notice>
      {rows.length?<div class="table-wrap edit"><table><thead><tr><th>来源</th><th>拟用编号</th><th>预计尾长</th><th>实测毫米</th><th>处理</th></tr></thead>
        <tbody>{rows.map((r,i)=><tr key={r.id}>
          <td>{r.source}</td><td>{r.id}</td><td>{r.planned} mm</td>
          <td style="min-width:100px"><Num label={r.id+'实测毫米'} value={r.measured} max={r.planned} set={measured=>{
            set(rows.map((x,k)=>i===k?{...x,measured}:x));verify(false);error('')
          }}/></td>
          <td>{r.measured>=keep?<span class="tag">留用</span>:<span class="tag amber">不入库</span>}</td>
        </tr>)}</tbody>
      </table></div>:<p>没有满足留用下限的尾料。</p>}
      <small>实测低于 {keep} mm 的尾料不再入库。若实长超过计划，请先核对完工清单和参数。切割位次和损耗比较仍然采用原计划值。</small>
      <label class="row"><input type="checkbox" checked={verified} onChange={e=>verify(e.currentTarget.checked)}/>我已核对零件完成情况、余料编号和实测长度</label>
    </div>
  </Modal>
}
