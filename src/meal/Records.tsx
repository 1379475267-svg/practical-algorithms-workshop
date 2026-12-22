import {useState} from 'preact/hooks'
import {CalendarDays, PencilLine, Plus, Trash2} from 'lucide-preact'
import {ensure,errorText,label} from '../common/check.ts'
import {Choose,DialogButtons,Labeled,MiniButton,Modal,Num,Stepper} from '../common/ui.tsx'
import {flags,parseDay,weekdayText} from './engine.ts'
import type {Day, Flag, Series} from './engine.ts'

export const flagList=Object.entries(flags) as [Flag,string][]
export function Records({series:s,add,edit,remove,select}:{series:Series;add:()=>void;edit:(d:Day)=>void;remove:(d:Day)=>void;select:(d:Day)=>void}){
  const [filter,setFilter]=useState('all')
  const [page,to]=useState(1)
  const rows=s.days.filter(d=>filter==='all'||d.flag===filter).reverse()
  const pages=Math.ceil(rows.length/12),at=Math.min(pages,page)
  return <section class="card">
    <div class="card-head">
      <div><h2><CalendarDays/>供餐日记录 · {s.days.length} 条</h2>
        <small>由早到晚计算，仅正常日参与建模。售罄只代表需求至少达到实到值。{pages>0&&'明细第 '+at+' / '+pages+' 页'}</small></div>
      <div class="wrap-row no-print">
        <Choose options={[[ 'all','全部状态' ],...flagList]} label="筛选状态" value={filter} onChange={x=>{setFilter(x);to(1)}}/>
        <button class="btn primary" onClick={add}><Plus/>新增记录</button>
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>供餐日期</th><th>星期</th><th>预报份数</th><th>实到份数</th><th>实到减预报</th><th>状态</th><th class="no-print">操作</th></tr></thead>
        <tbody>{rows.slice((at-1)*12,at*12).map(d=>
          <tr key={d.date}>
            <td>{d.date}</td><td>{weekdayText(d.date)}</td><td>{d.booked??'—'}</td><td><b>{d.actual}</b></td>
            <td>{d.booked===null?'—':(d.actual>d.booked?'+':'')+(d.actual-d.booked)}</td>
            <td><span class={'tag '+(d.flag==='normal'?'':d.flag==='sold'?'amber':'neutral')}>{flags[d.flag]}</span></td>
            <td class="no-print"><div class="row">
              <button class="link" onClick={()=>select(d)}>复算当天</button>
              <MiniButton label={'编辑 '+d.date} onClick={()=>edit(d)}><PencilLine/></MiniButton>
              <MiniButton label={'移除 '+d.date} disabled={s.days.length<=1} onClick={()=>remove(d)}><Trash2/></MiniButton>
            </div></td>
          </tr>
        )}</tbody>
      </table>
    </div>
    {!rows.length&&<p class="pad muted">没有这种状态的供餐日。</p>}
    <Stepper page={at} pages={pages} onPage={to}/>
  </section>
}

export function RecordEditor({s,initial,mode,close,apply}:{s:Series;initial:Day;mode:string;close:()=>void;apply:(d:Day,title:string)=>void}){
  const [data,set]=useState(initial)
  const [name,rename]=useState(mode==='new'?'我的食堂':s.title)
  const [err,error]=useState('')
  const change=(d:Partial<Day>)=>{set({...data,...d});error('')}
  const submit=()=>{
    try {
      ensure(mode==='new'||!s.days.some(d=>d.date===data.date&&(mode!=='edit'||initial.date!==d.date)),'这天已有记录，请改用编辑或换一个日期')
      apply(parseDay(data),label(name,'食堂名称',80))
    }catch(e){error(errorText(e))}
  }
  return <Modal title={mode==='new'?'新建食堂并记录第一天':mode==='edit'?'编辑供餐记录':'新增供餐记录'} onClose={close}
    desc={mode==='new'?'将开始新的数据集。请先导出需保留的旧记录。':'同一食堂一天一条。只填就餐汇总，不录入个人信息。'}
    foot={<>{err&&<span class="fill warn-text" role="alert">{err}</span>}<DialogButtons text="保存记录" confirm={submit} close={close}/></>}>
    <div class="stack">
      <Labeled name="食堂或窗口名"><input aria-label="食堂名称" maxLength={80} value={name} onInput={e=>rename(e.currentTarget.value)}/></Labeled>
      <div class="fields">
        <Labeled name="供餐日期"><input aria-label="记录日期" value={data.date} disabled={mode==='trialActual'} type="date" onInput={e=>change({date:e.currentTarget.value})}/></Labeled>
        <Labeled name="状态"><select aria-label="供餐状态" value={data.flag} onChange={e=>{
          const flag=e.currentTarget.value as Flag
          change({flag,...(flag==='closed'?{actual:0}:{})})
        }}>{flagList.map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></Labeled>
        <Labeled name="事先预报份数"><Num label="记录预报" value={data.booked} placeholder="没有则留空" set={x=>change({booked:isNaN(x)?null:x})}/></Labeled>
        <Labeled name="实际就餐份数"><Num label="记录实到" value={data.actual} disabled={data.flag==='closed'} set={actual=>change({actual})}/></Labeled>
      </div>
      <small>供餐量卖完且仍有顾客时请标为售罄。大型活动或暂停营业要单独标记，避免异常情况被当作常规消费。</small>
    </div>
  </Modal>
}
