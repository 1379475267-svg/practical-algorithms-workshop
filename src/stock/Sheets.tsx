import {useState} from 'preact/hooks'
import {ArrowRight, ClipboardList, Download, FilePlus2, ListChecks, PackageCheck, Undo2, Warehouse} from 'lucide-preact'
import {sum} from '../common/check.ts'
import { Notice, download } from '../common/ui.tsx'
import {inventory,historyCSV} from './ledger.ts'
import type {Job} from './ledger.ts'
import {cutCSV,inventoryCSV,money} from './io.ts'
import type {Result} from './engine.ts'
import {code,color,fmt} from './Board.tsx'

export function CheckSheet({job,r,posted,submit,onNext}:{job:Job;r:Result;posted:boolean;submit:()=>void;onNext:()=>void}){
  const [checks,setChecks]=useState<number[]>([])
  const [filter,pick]=useState(-1)
  const o=job.order
  const checked=(n:number)=>posted||checks.includes(n)
  const flip=(n:number)=>setChecks(checked(n)?checks.filter(i=>i!==n):[...checks,n])
  return <div class="stack">
    <section class="card cut-sheet">
      <div class="card-head">
        <h2><ClipboardList/>逐根核对 <span class="tag neutral">{posted?r.bars.length:checks.length} / {r.bars.length} 根</span></h2>
        <div class="wrap-row no-print">
          <button class="btn thin" onClick={()=>download('余尺-切割清单.csv',cutCSV(o,r))}><Download/>切割清单</button>
          {posted?<button class="btn primary" onClick={onNext}>开下一单 <ArrowRight/></button>:
            <button class="btn primary" onClick={submit}><PackageCheck/>登记余料</button>}
        </div>
      </div>
      <div class="sheet-controls">
        <div class="wrap-row"><span>锯缝 {o.kerf} mm</span><span>总修边 {o.trim} mm / 根</span><span>留用 ≥ {o.keep} mm</span>
          <span>{o.flush?'端面恰合可免末刀':'每件预留一刀'}</span></div>
        <div class="wrap-row no-print">
          <button class={'filter-chip'+(filter<0?' chosen':'')} onClick={()=>pick(-1)}>全部</button>
          {o.parts.map((p,i)=><button key={i} class={'filter-chip'+(filter===i?' chosen':'')} onClick={()=>pick(i)}>
            <i class="swatch" style={{backgroundColor:color(i)}}/>{p.name} × {p.count}
          </button>)}
        </div>
      </div>
      <div class="table-wrap"><table class="sheet-table"><thead><tr><th>核对</th><th>材料及原长</th><th>所需零件 / 净长 mm</th>
        <th class="num">切口数</th><th class="num">合计占长</th><th class="num">尾长</th><th>处理</th></tr></thead>
        <tbody>{r.bars.map((b,i)=><tr key={i} class={(checked(i)?'checked ':'')+((filter!==-1&&!b.pieces.includes(filter))?'filtered':'')}>
          <td><input type="checkbox" checked={checked(i)} onChange={()=>flip(i)} disabled={posted} aria-label={'核对'+b.id}/></td>
          <td><b>{b.old?'余料 ':''}{b.id}</b><small>{fmt(b.mm)} mm</small></td>
          <td><div class="wrap-row piece-numbers">{b.pieces.map((v,k)=><span key={k} class={filter===v?'emphasis':''}>
            <i class="swatch" style={{backgroundColor:color(v)}}/>{code(v)} {o.parts[v].name} {o.parts[v].mm}
          </span>)}</div></td>
          <td class="num">{b.cuts}</td><td class="num">{fmt(b.mm-b.tail)} mm</td><td class="num">{fmt(b.tail)} mm</td>
          <td>{b.reuse?<span class="tag good">留用</span>:b.tail?<span class="tag amber">短废段</span>:'无剩余'}</td>
        </tr>)}</tbody>
      </table></div>
      <div class="pad"><Notice>表中占长含净长、修边和锯缝，端面例外按设置计算。请复核来料和工艺公差。勾选仅供本页核对，登记后才会更新库存。打印时列出整单。</Notice></div>
    </section>
  </div>
}

export function Ledger({job,r,next,submit,undo}:{job:Job;r:Result;next:()=>void;submit:()=>void;undo:()=>void}){
  const {posted,ledger,order}=job
  const stock=inventory(job)
  const planned=new Set(r.bars.filter(b=>b.old).map(b=>b.id))
  return <div class="stack">
    <div class="card">
      <div class="card-head"><h2><Warehouse/>{posted?'登记后库存':'本单可用库存'} <span class="tag">{stock.length} 根 · {fmt(sum(stock.map(b=>b.mm)))} mm</span></h2>
        <div class="wrap-row no-print">
          <button class="btn thin" disabled={!stock.length} onClick={()=>download('余尺-余料库存.csv',inventoryCSV(stock))}><Download/>库存表</button>
          {posted?<><button class="btn thin" onClick={undo}><Undo2/>撤销本次</button>
            <button class="btn primary" onClick={next}><FilePlus2/>沿用库存开下一单</button></>:
          <button class="btn primary" onClick={submit}><PackageCheck/>登记完成情况</button>}
        </div>
      </div>
      <div class="pad lots-view">
        {stock.length?stock.map(b=><div class="lot-card" key={b.id}>
          <div class="between"><span class="lot-code old">{b.id}</span><strong>{fmt(b.mm)} mm</strong></div>
          <div class="lot-meter"><div style={{width:(b.mm/order.raw)*100+'%'}}/></div>
          <div class="between"><small>{order.material}</small><small>{posted?'已在库':planned.has(b.id)?'计划使用':'本单保留'}</small></div>
        </div>):<span class="muted">当前没有余料。</span>}
      </div>
      <div class="pad"><Notice type={posted?'ok':'info'}>{posted?'已按实测值核销和入库。沿用库存开下一单后，上一单的登记将留在本文件内。':'当前仍为试排，库存尚未扣减。完成核对后再登记。'}关闭页面前请导出完整 JSON，下次可导入续用。</Notice></div>
    </div>
    <div class="card">
      <div class="card-head">
        <h2><ListChecks/>登记历史</h2>
        <button class="btn thin no-print" onClick={()=>download('余尺-登记历史.csv',historyCSV(ledger))} disabled={!ledger.length}><Download/>导出明细</button>
      </div>
      {!ledger.length?<p class="pad muted">尚未登记。登记后可查看出库编号、新料购入量和实测尾长。</p>:
        <div class="table-wrap"><table><thead><tr><th>批次</th><th>任务</th><th>新料</th><th>已用库存</th><th>尾段记录（计划 → 实测）</th><th>登记后</th></tr></thead>
          <tbody>{ledger.slice().reverse().map(e=><tr key={e.batch}>
            <td>{e.batch}</td><td><b>{e.title}</b><br/><small>{e.material} · {e.turnover?'连续周转':'单笔节料'}</small></td><td>{e.fresh} 根 · ¥ {money(e.fresh*e.price)}</td>
            <td>{e.spent.map(b=>b.id).join('、')||'—'}</td><td>
              {e.receipts.length?e.receipts.map(b=><div key={b.id}>{b.source} · {b.planned} → {b.measured} mm　{e.inventory.some(x=>x.id===b.id)?b.id:'未留用'}</div>):'—'}
            </td><td>{e.inventory.length} 根</td>
          </tr>)}</tbody>
        </table></div>}
    </div>
  </div>
}
