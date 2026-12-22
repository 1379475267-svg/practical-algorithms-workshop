import {useState} from 'preact/hooks'
import { ArrowRight, BadgeCheck, CircleCheck, ClipboardList, Layers3, Minus, Plus, Ruler, ScanLine, ScissorsLineDashed, Warehouse, X } from 'lucide-preact'
import { Metric, MiniButton, Segments } from '../common/ui.tsx'
import {pieceCount} from './engine.ts'
import type {Order,Report,Result} from './engine.ts'
import {money} from './io.ts'

export const color=(i:number)=>['#315fae','#168486','#7357ac','#bf652d','#8a4966','#405779','#677b29','#927130'][i%8]
export const fmt=(n:number)=>n.toLocaleString('zh-CN')
export const pct=(x:number)=>Math.round(x*1000)/10+'%'
export const code=(n:number)=>'P'+String(n+1).padStart(2,'0')
export const seq=(o:Order)=>o.parts.map((_,i)=>i)

type BoardProps={o:Order;report:Report;edit:()=>void;openCuts:()=>void;compare:()=>void;change:(i:number,d:number)=>void;locked:boolean}
export function Board({o,report,edit,openCuts,compare,change,locked}:BoardProps){
  const [selected,pick]=useState(-1)
  const [view,setView]=useState<'bars'|'compare'>('bars')
  const r=report.best
  const delta=report.greedy.fresh-r.fresh
  const count=pieceCount(o)
  const active=selected<o.parts.length?selected:-1
  const select=(i:number)=>{pick(active===i?-1:i);setView('bars')}
  return <div class="stock-grid">
    <aside class="stack stock-side">
      <section class="card requirements">
        <div class="card-head"><h2><ClipboardList/>零件需求</h2><span class="tag neutral">{count} 件</span></div>
        <div class="part-heading"><span>零件 / 净长</span><span>数量</span></div>
        {o.parts.map((p,i)=><div key={i} class={'part-row'+(active===i?' current':'')}>
          <button class="part-pick" aria-pressed={active===i} onClick={()=>select(i)} title="突出显示相应零件">
            <span class="swatch" style={{backgroundColor:color(i)}}/>
            <span><strong>{p.name}</strong><small>{code(i)}　{fmt(p.mm)} mm</small></span>
          </button>
          <div class="qty">
            <MiniButton label={'减少'+p.name} disabled={locked||p.count<=1} onClick={()=>change(i,-1)}><Minus/></MiniButton>
            <b>{p.count}</b>
            <MiniButton label={'增加'+p.name} disabled={locked||count>=180} onClick={()=>change(i,1)}><Plus/></MiniButton>
          </div>
        </div>)}
        <div class="between parts-total"><span>成品总长</span><b>{fmt(r.product)} mm</b></div>
      </section>
      <section class="card stock-params">
        <div class="card-head"><h2><Ruler/>材料参数</h2>{!locked&&<button class="link no-print" onClick={edit}>编辑</button>}</div>
        <dl>
          <dt>原料定长</dt><dd>{fmt(o.raw)} mm</dd><dt>每刀锯缝</dt><dd>{o.kerf} mm</dd>
          <dt>每根修边</dt><dd>{o.trim} mm</dd><dt>余料留用</dt><dd>≥ {fmt(o.keep)} mm</dd>
          <dt>末端处理</dt><dd>{o.flush?'端面重合免末刀':'每件预留一刀'}</dd>
        </dl>
        <div class="stock-existing"><div class="row"><Warehouse size={16}/>原有库存 · {o.offcuts.length} 根</div>
          {!o.offcuts.length?<small>此单仅用新料</small>:<div class="wrap-row">{o.offcuts.map(b=><span key={b.id} class="tag neutral">{b.id}　{b.mm} mm</span>)}</div>}
        </div>
      </section>
    </aside>
    <div class="stack result-pane">
      <section class="card stock-metrics">
        <div class="purchase">
          <span>预计购入新料</span><div><strong>{r.fresh}</strong> 根<span class="purchase-price">¥ {money(r.fresh*o.price)}</span></div>
          <small>{delta?'较常规排法少买 '+delta+' 根':'与常规排法采购量相同'}</small>
        </div>
        <div class="metrics">
          <Metric title="用掉库存" value={r.bars.length-r.fresh} suffix="根" note={o.offcuts.length?'原有 '+o.offcuts.length+' 根余料':'无可用余料'}/>
          <Metric title="可留尾料" value={fmt(r.kept)} suffix="mm" note={r.bars.filter(b=>b.reuse).length+' 根达到留用下限'}/>
          <Metric title="计划损耗" value={fmt(r.loss)} suffix="mm" note={'占用料 '+pct(r.loss/r.length)}/>
        </div>
      </section>
      <section class="card cutting-layout">
        <div class="card-head">
          <h2><Layers3/>排料结果</h2>
          <Segments value={view} change={setView} label="结果视图" items={[[ 'bars','排料图' ],['compare','方案比较']]}/>
        </div>
        {view==='bars'?<>
          <div class="board-top">
            <div class="wrap-row cut-legend">
              <span><i class="legend-piece"/>成品</span>
              <span><i class="hatched"/>可留用</span>
              <span><i class="waste"/>短废段</span>
              <span><i class="kerf"/>锯缝与修边</span>
            </div>
            {active>=0?<button class="link" onClick={()=>pick(-1)}>{o.parts[active].name}<X/></button>:<small>按实际长度比例 · mm</small>}
          </div>
          <BarChart o={o} result={r} active={active} select={select}/>
          <div class="cut-status">
            <div class="row"><CircleCheck size={17}/>长度核对通过</div><span>{fmt(r.product)} 成品 + {fmt(r.kept)} 可留 + {fmt(r.loss)} 损耗 = {fmt(r.length)} mm 投入</span>
          </div>
          <div class="between cut-footer responsive">
            <span class="small">锯缝 {r.sawLoss}　·　修边 {r.trimLoss}　·　短废段 {r.scrap} mm</span>
            <button class="btn primary no-print" onClick={openCuts}><ScissorsLineDashed/>核对切割清单 <ArrowRight/></button>
          </div>
        </>:<StockCompare o={o} report={report} compare={compare}/>}
      </section>
      <section class="solve-note">
        {report.proven?<BadgeCheck/>:<ScanLine/>}
        <div>
          <b>{report.proven?'本单已证最优':report.bound===r.fresh?'采购根数达到下界，其余目标未证最优':'已达搜索上限，当前为可行方案'}</b>
          <p>{report.method==='pattern'?'按切割组合计算了 '+fmt(report.nodes)+' 个需求状态':'按零件逐个试排，搜索了 '+fmt(report.nodes)+' 个节点'}，按总长估算至少需要 {report.bound} 根新料。{o.turnover?'先少买，再优先留长料，不保证多单总采购最少。':'先少买，再减少损耗，随后比较用料根数与最长可用余段。'}</p>
        </div>
      </section>
    </div>
  </div>
}

function BarChart({o,result,active,select}:{o:Order;result:Result;active:number;select:(i:number)=>void}){
  return <div class="stock-chart">
    <div class="ruler-line">{Array.from({length:7},(_,i)=><span key={i}>{Math.round(i*o.raw/6)}</span>)}</div>
    {result.bars.map((b,bi)=>{
      const len=(n:number)=>({width:n/o.raw*100+'%'})
      const dense=b.pieces.length>14
      return <div class="cut-line" key={bi}>
        <div class="stick-top">
          <div class="row"><span class={'lot-code'+(b.old?' old':'')}>{b.old?'余料 '+b.id:b.id}</span><span>{fmt(b.mm)} mm</span></div>
          <div class="stick-note"><span>{b.pieces.length} 件 · {b.cuts} 刀</span><span class={b.reuse?'reuse-text':b.tail>0?'scrap-text':''}>{b.reuse?'可留 ':b.tail?'短尾 ':'无剩余'}{b.tail?b.tail+' mm':''}</span></div>
        </div>
        <div class="cut-track">
          {b.trim>0&&<div class="trim kerf" style={len(b.trim)} title={'修边合计 '+b.trim+' mm'}/>}
          {b.pieces.map((id,j)=>{
            const part=o.parts[id]
            return <div key={j} class="track-frag" style={len(part.mm+(j<b.cuts?o.kerf:0))}>
              <button class={'track-button'+(active>=0&&active!==id?' fading':'')}
                style={{backgroundColor:color(id),width:100*part.mm/(part.mm+(j<b.cuts?o.kerf:0))+'%'}} title={code(id)+' · '+part.name+' '+part.mm+' mm'}
                onClick={()=>select(id)} aria-label={b.id+' 第'+(j+1)+'件 '+part.name+' '+part.mm+'毫米'} aria-pressed={active===id}>
                <span>{part.mm}</span><small>{part.name}</small>
              </button>
            </div>
          })}
          {!!b.tail&&<div class={'end-piece '+(b.reuse?'hatched':'waste')} style={len(b.tail)} title={(b.reuse?'可留 ':'短废段 ')+b.tail+' mm'}><b>{b.tail}</b></div>}
        </div>
        {dense&&<small>尺寸较密，请到切割清单查看全部零件。</small>}
      </div>
    })}
  </div>
}

function StockCompare({o,report,compare}:{o:Order;report:Report;compare:()=>void}){
  const {best,greedy,noReuse}=report
  const rows:[string,Result|null][]=[['当前推荐',best],['常规排法',greedy],['不使用余料',noReuse]]
  return <div class="stock-compare">
    <div class="table-wrap"><table><thead><tr>
      <th>排法</th><th>新料</th><th>用库存</th><th>预计采购</th><th>可留尾料</th><th>损耗</th>
    </tr></thead><tbody>{rows.map(([label,r],i)=><tr key={label} class={!i?'highlight':''}><td>{label}</td>
      {r?<><td>{r.fresh} 根</td><td>{r.bars.length-r.fresh} 根</td><td>¥ {money(o.price*r.fresh)}</td>
        <td>{fmt(r.kept)} mm</td><td>{fmt(r.loss)} mm</td></>:<td colSpan={5}>无法单独使用新料完成</td>}
    </tr>)}</tbody></table></div>
    <div class="pad prose">
      <div class="between responsive"><h3>较常规排法少购 {greedy.fresh-best.fresh} 根，采购差额 ¥ {money(o.price*(greedy.fresh-best.fresh))}</h3>
        <button class="btn thin no-print" onClick={compare}>连续订单对照 <ArrowRight/></button></div>
      <p>常规排法将零件按长度从大到小排列，先试较短的库存，再试已开的新料，能放进哪一根就放进去。第三行使用相同策略，但不提供库存。</p>
      <h3>下一单还能用多少</h3>
      <p>本单按计划结转 {best.untouched.length+best.bars.filter(b=>b.reuse).length} 根。将每根期末库存超出 {o.keep} mm 下限的部分相加，当前推荐共 {fmt(best.excess)} mm，常规排法共 {fmt(greedy.excess)} mm。均含未用库存。{o.turnover?'连续周转优先让这部分更长，可能增加本单损耗。':'单笔节料先少买新料，再减少本单损耗。'}</p>
      <h3>每一毫米去了哪里</h3>
      <div class="stock-breakdowns">
        {rows.map(([name,z])=>z&&<div key={name}>
          <div class="between"><b>{name}</b><small>投入 {fmt(z.length)} mm</small></div>
          <div class="track-breakdown">
            <div style={{width:pct(z.product/z.length),background:'#315fae'}}/>
            <div style={{width:pct(z.kept/z.length)}} class="hatched"/>
            <div style={{width:pct(z.loss/z.length)}} class="waste"/>
          </div>
          <p class="small">成品 {fmt(z.product)}　·　可留 {fmt(z.kept)}　·　损耗 {fmt(z.loss)} mm</p>
        </div>)}
      </div>
      <p>投入只统计本单开用的材料。可留尾段仍有利用价值，损耗含总修边、锯缝和过短尾段。少买新料不一定让损耗最低。采购差额未扣除人工、耗材和库存成本。</p>
    </div>
  </div>
}
