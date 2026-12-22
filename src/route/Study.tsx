import {useMemo,useState} from 'preact/hooks'
import {ArrowRight,Download,RotateCw} from 'lucide-preact'
import {Choose,Metric,Modal,Notice,Num,download} from '../common/ui.tsx'
import {allTasks,describeRoute,locations,replayCase,sampleFromZones,source,summary,transferCSV,zone} from './transfer.ts'
import type {Trip} from './engine.ts'
const fmt=(v:number)=>v.toLocaleString('zh-CN')
const minutes=(v:number)=>(v/60).toFixed(2)+' 分'
export function Study({close,apply}:{close:()=>void;apply:(t:Trip)=>void}){
  const [key,restart]=useState(0)
  const rows=useMemo(()=>allTasks().map((q,i)=>replayCase(i+1,q)),[key])
  const totals=useMemo(()=>summary(rows),[rows])
  const [condition,filter]=useState('all')
  const [selection,choose]=useState(1)
  const [draft,set]=useState(1)
  const list=useMemo(()=>rows.filter(t=>condition==='all'||(condition==='win'&&t.difference>0)||
    (condition==='tie'&&t.difference===0)||(condition==='lose'&&t.difference<0)),[condition,rows])
  const current=rows[selection-1],pos=list.findIndex(t=>t.number===selection)
  const next=(v:number)=>{set(v);if(Number.isInteger(v)&&v>=1&&v<=rows.length){
    if(!list.some(x=>x.number===v))filter('all')
    choose(v)
  }}
  const select=(mode:string)=>{
    const example=rows.find(x=>mode==='lose'?x.difference===-totals.maxSlower:mode==='win'?x.difference===totals.maxFaster:mode==='tie'?!x.difference:true)!
    filter(mode);choose(example.number);set(example.number)
  }
  const label=totals.improvementPct>=0?'少用':'多用'
  return <Modal wide title="用另一个月的行程检验排线" onClose={close}
    desc="纽约市公开出租车记录。用 2025 年 1 月排顺序，用 2 月估算同一顺序的时间。区域之间的单程记录组合成四站模拟任务。"
    foot={<><button class="btn" onClick={()=>download('归线-四站跨月复算.csv',transferCSV(rows))}><Download/>导出全部结果</button>
      <button class="btn primary" onClick={()=>apply(sampleFromZones(current.number,current.places))}>载入本组 1 月数据 <ArrowRight/></button></>}>
    <div class="stack study">
      <div class="between responsive">
        <h3>一位司机送四位乘客，每站停 1 分钟</h3>
        <button class="link" onClick={()=>restart(key+1)}><RotateCw/>重新枚举 {fmt(rows.length)} 组</button>
      </div>
      <div class="card metrics">
        <Metric title={'比最近优先'+label} value={Math.abs(totals.improvementPct).toFixed(2)+'%'} note="2 月总估计用时" accent/>
        <Metric title="推荐更快" value={fmt(totals.better)} suffix="组"/>
        <Metric title="两者持平" value={fmt(totals.equal)} suffix="组"/>
        <Metric title="推荐更慢" value={fmt(totals.worse)} suffix="组" negative/>
      </div>
      <div class="between responsive">
        <div class="wrap-row">
          <Choose label="跨月结果" options={[[ 'all','全部组合'],['lose','查看退步'],['win','查看改善'],['tie','查看持平']]} value={condition} onChange={select}/>
          <label class="row task-num">编号<Num label="组合编号" min={1} max={rows.length} value={draft} set={next}/></label>
          <button class="btn thin" disabled={pos<1} onClick={()=>next(list[pos-1].number)}>上一组</button>
          <button class="btn thin" disabled={pos<0||pos>=list.length-1} onClick={()=>next(list[pos+1].number)}>下一组</button>
        </div>
        <small>{draft!==selection?'请输入 1 至 '+rows.length+' 的编号':'筛选内第 '+(pos+1)+' 组，共 '+fmt(list.length)+' 组'}</small>
      </div>
      <div class="table-wrap edit"><table><thead><tr><th>1 月排线方法</th><th>分区顺序</th><th>1 月计划</th><th>2 月复算</th></tr></thead>
        <tbody>
          <tr class="highlight"><td>穷举推荐</td><td>{describeRoute(current,current.proposed)}</td><td>{current.january} 分</td><td>{minutes(current.viaProposed)}</td></tr>
          <tr><td>最近优先</td><td>{describeRoute(current,current.greedy)}</td><td>{current.janGreedy} 分</td><td>{minutes(current.viaGreedy)}</td></tr>
        </tbody></table></div>
      <Notice type={current.difference<0?'warn':current.difference>0?'ok':'info'}>第 {selection} 组在 2 月{current.difference?(current.difference<0?'多用 ':'少用 ')+Math.abs(current.difference)+' 秒':'用时持平'}。如果事先知道 2 月全部区间用时，本组最短为 {minutes(current.oracle)}。这个事后结果只作对照。</Notice>
      <details class="study-evidence"><summary>展开本组分区和逐段样本数</summary>
        <p>{current.places.map(i=>zone(i)+' '+locations[i].name).join('　')}</p>
        <div class="table-wrap edit"><table><thead><tr><th>建议区间</th><th>1 月趟数</th><th>中位秒数</th><th>2 月趟数</th><th>中位秒数</th></tr></thead>
          <tbody>{current.proposed.map((x,i)=>{
            const a=current.places[i?current.proposed[i-1]:0],b=current.places[x]
            return <tr><td>{zone(a)} → {zone(b)}</td><td>{fmt(source.jan.counts[a][b])}</td><td>{source.jan.seconds[a][b]}</td>
              <td>{fmt(source.feb.counts[a][b])}</td><td>{source.feb.seconds[a][b]}</td></tr>
          })}</tbody></table></div>
      </details>
      <div class="prose compact"><p>取周一至周五 9 时至 16 时前上车、用时 1 至 90 分钟的异区记录。只按 1 月上车量选 12 区，要求每对区两个方向均至少 30 趟。选中区间的 1 月记录共 {fmt(source.jan.selected)} 趟，2 月 {fmt(source.feb.selected)} 趟。</p>
        <p>每个起点搭配所有四终点组合。1 月各段中位数向上取整至分钟，最近优先同耗时取编号较小者。2 月使用原中位秒数并计停靠，不看 2 月重新选路。查看改善或退步时先显示极值，完整结果可导出。</p>
        <p>数据来自 NYC TLC Yellow Taxi Trip Records。不同旅次的分区中位数无法还原连续驾驶，重复利用相同区间的任务也不独立。此实验不能推断国内乡镇实际效果。</p>
      </div>
      <small>载入后将替换现有行程和已送记录。需要保留时请先导出完整 JSON。</small>
    </div>
  </Modal>
}
