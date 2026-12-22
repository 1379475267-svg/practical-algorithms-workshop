import {useState} from 'preact/hooks'
import {Choose,Modal,Notice,Segments} from '../common/ui.tsx'
import series from '../../evidence/stock-chains.json' with {type:'json'}

const fmt=(x:number)=>x.toLocaleString('zh-CN')
export function Sequences({close}:{close:()=>void}){
  const [phase,setPhase]=useState<'initial'|'holdout'>('holdout')
  const [gap,setGap]=useState<'0'|'5'>('0')
  const s=series.result.find(x=>x.phase===phase&&x.gap===Number(gap))!
  const a=s.totals
  const rows=[
    ['常规排法',a.greedy_bars,a.greedy_loss,a.greedy_inventory,0,0],
    ['单笔节料',a.new_bars,a.loss,a.inventory,s.fewerBars,s.moreBars],
    ['连续周转',a.rotating,a.rotating_loss,a.rotating_inventory,s.rotationFewer,s.rotationMore],
  ] as const
  return <Modal title="连续订单对照" wide onClose={close} desc="固定模拟结果 · 三种排法分别结转自己的库存">
    <div class="stack">
      <div class="between responsive">
        <Segments value={phase} change={setPhase} label="订单组" items={[[ 'holdout','新一组' ],['initial','开发组']]}/>
        <Choose value={gap} label="模拟实测偏差" options={[[ '0','尾段按计划入库' ],['5','每根可留尾段缩短 5 mm']]} onChange={setGap}/>
      </div>
      <div class="prose">
        <h3>{s.series} 组 × 每组 12 单，共 {a.orders} 单</h3>
        <p>从零库存开始，原料每根 3,000 mm，留用下限 300 mm。三种排法交付相同的 {fmt(a.product)} mm 成品。后续订单对排料器不可见。</p>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>排法</th><th>购入 / 根</th><th>损耗 / mm</th><th>期末库存 / mm</th><th>少买 / 持平 / 多买</th></tr></thead>
        <tbody>{rows.map(([label,bars,loss,end,less,more],i)=><tr key={label} class={i===2?'highlight':''}>
          <td>{label}</td><td>{fmt(bars)}</td><td>{fmt(loss)}</td><td>{fmt(end)}</td>
          <td>{i?less+' / '+(s.series-less-more)+' / '+more+' 组':'参照'}</td>
        </tr>)}</tbody>
      </table></div>
      <Notice>相对常规排法，连续周转有 {s.rotationLessLoss} 组损耗更低，{s.rotationMoreLoss} 组更高，其余 {s.series-s.rotationLessLoss-s.rotationMoreLoss} 组持平。单笔节料有 {s.moreBars} 组多买了新料。期末余料仍在库，不计入损耗。</Notice>
      <div class="prose">
        <h3>为什么少浪费不一定少买料</h3>
        <p>如果留下一堆刚过下限的短料，下一单可能用不上。连续周转给每根期末库存扣除一次留用下限，负数按零计。采购量相同时，优先保留扣减后合计更长的方案，可能增加当单损耗。</p>
        <p>损耗含修边、锯缝、短废段及模拟缩短造成的差额。仅比较同一生成规则下的订单，不代表实物节省。随机种子 {s.seed}，复算命令 npm run audit:stock。</p>
      </div>
    </div>
  </Modal>
}
