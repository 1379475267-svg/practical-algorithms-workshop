import {useState} from 'preact/hooks'
import {BookCheck,Download,Eye} from 'lucide-preact'
import {DialogButtons,download,Labeled,Modal,Notice,Num,Stepper} from '../common/ui.tsx'
import {errorText} from '../common/check.ts'
import {flags,shift} from './engine.ts'
import type {Day} from './engine.ts'
import {attribution} from './io.ts'
import type {Session} from './io.ts'
import {compareTrials,localDate,planRecord,trialCSV} from './trial.ts'
import type {Trial} from './trial.ts'

export function RecordPlan({s,qty,save,close,manualFirst=false}:{s:Session;qty:number;save:(v:Trial)=>void;close:()=>void;manualFirst?:boolean}){
  const [manual,fill]=useState(NaN),[error,notify]=useState('')
  function commit(){try{save(planRecord(s,manual,localDate(),manualFirst))}catch(e){notify(errorText(e))}}
  const {date}=s.request
  const cutoff=shift(date,-s.policy.lead)
  return <Modal title="餐前留存对照" onClose={close} desc="先请窗口按原流程独立报出计划量。程序仅平行记录，实际出餐仍由食堂决定。"
    foot={<DialogButtons close={close} confirm={commit} text="留存本日计划"/>}>
    <div class="stack">
      <div class="day-timeline"><div>本机留存日<b>{localDate()}</b></div><div>计划决策日<b>{cutoff}</b></div><div>供餐日<b>{date}</b></div></div>
      <Labeled name="原人工计划量（份）" hint="在看到建议前已独立确定的数量。请勿照抄建议值。"><Num label="原人工计划量" value={manual} set={fill} placeholder="输入食堂原计划份数"/></Labeled>
      <p>{manualFirst?'留存后会揭晓程序建议。':<>建议备餐 <b>{qty} 份</b>。</>}留存后本日计划不再随参数改变。请从「文件」导出完整 JSON，餐后再导入并记录实到。</p>
      {(s.origin||cutoff!==localDate()||!manualFirst)&&<Notice type="warn">{s.origin?'当前使用公开或模拟数据。':!manualFirst?'该日建议已经显示。':'留存日与计划决策日不一致。'}本次只作演练或补记，不进入本地同期汇总。</Notice>}
      {error&&<Notice type="warn">{error}</Notice>}
    </div>
  </Modal>
}

export function TrialPanel({s,record,save}:{s:Session;record:(t:Trial,day?:Day)=>void;save:()=>void}){
  const [page,to]=useState(1)
  const [detail,inspect]=useState<Trial|null>(null)
  const {stats,rows}=compareTrials(s)
  const pages=Math.ceil(rows.length/6)
  if(!rows.length)return null
  return <section class="card trials">
    <div class="card-head">
      <div><h2><BookCheck/>餐前计划对照</h2><small>已留存 {rows.length} 日。仅汇总决策日先报人工、供餐日或之后登记实到的本地正常日。</small></div>
      <div class="wrap-row no-print">
        <button class="btn thin" onClick={()=>download('饭量簿-计划对照.csv',trialCSV(s,attribution(s.origin)))}><Download/>对照明细</button>
        <button class="btn primary thin" onClick={save}><Download/>保存完整文件</button>
      </div>
    </div>
    <div class="trial-message">{stats.n?<Notice>已核对 {stats.n} 个同期日。绝对偏差合计为人工 {stats.manual} 份、程序 {stats.model} 份。程序改善 {stats.won} 天，持平 {stats.ties} 天，退步 {stats.n-stats.won-stats.ties} 天。</Notice>:
      <Notice>暂无可计入的本地同期记录。售罄、停餐、特殊活动、演练和事后补记均不计入。修改原始记录后，已留存的建议保持不变。</Notice>}</div>
    <div class="table-wrap"><table>
      <thead><tr><th>供餐日</th><th>来源</th><th>人工</th><th>建议</th><th>实到</th><th>人工偏差</th><th>建议偏差</th><th>状态</th><th class="no-print">操作</th></tr></thead>
      <tbody>{rows.slice((page-1)*6,6*page).map(({t,day,kind,manualError,modelError,sampleChanged})=><tr key={t.request.date}>
        <td>{t.request.date}</td><td>{kind}</td><td>{t.manual}</td><td><b>{t.model}</b></td><td>{day?.actual??'—'}</td>
        <td>{manualError??'—'}</td><td>{modelError??'—'}</td><td><span class={'tag '+(day?.flag==='normal'?'':'neutral')}>{day?flags[day.flag]:'待填实到'}</span>{sampleChanged&&<small class="warn-text"> 样本有变</small>}</td>
        <td class="no-print"><div class="row"><button class="link" onClick={()=>record(t,day)}>{day?'核对记录':'补录实到'}</button>
          <button class="link" aria-label={'留存依据 '+t.request.date} onClick={()=>inspect(t)}><Eye/>依据</button></div></td>
      </tr>)}</tbody>
    </table></div>
    <Stepper page={page} pages={pages} onPage={to}/>
    {detail&&<Modal title="留存时的计算依据" onClose={()=>inspect(null)}>
      <div class="prose"><p>本机记录日 {detail.savedOn}，目标日 {detail.request.date}。提前 {detail.policy.lead} 天，预报 {detail.policy.useBooked?detail.request.booked??'未填':'关闭'}，活动增减 {detail.request.adjust}。单批 {detail.policy.batch} 份，产能 {detail.policy.cap||'不限'}，少备与多备权重 {detail.policy.penalty} ∶ {detail.policy.surplus}。</p>
        <p>{detail.manualFirst?'先录入人工计划后揭晓建议':'建议已显示或留存顺序未知'}。实到登记日 {detail.actualOn??'尚无记录'}。历史窗含 {detail.training.length} 个正常日，从 {detail.training[0].date} 至 {detail.training.at(-1)!.date}。导入 JSON 时会重新核对建议。文件和本机时间均可改动，无法证明第三方见证或真实试点。</p>
      </div>
    </Modal>}
  </section>
}
