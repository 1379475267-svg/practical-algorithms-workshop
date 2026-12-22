import {useState} from 'preact/hooks'
import type {Forecast} from './engine.ts'
import {weekdayText} from './engine.ts'

export function DemandShape({f}:{f:Forecast}){
  const n=26
  const floor=Math.min(f.qty,f.points[0].value,f.low)
  const ceiling=Math.max(f.qty,f.points.at(-1)!.value,f.high)
  const span=Math.max(10,ceiling-floor)
  const bin=(v:number)=>Math.round((v-floor)/span*(n-1))
  const height=Array<number>(n).fill(0)
  f.points.forEach(pt=>{height[bin(pt.value)]+=pt.weight})
  const max=Math.max(...height)
  const pos=bin(f.qty)
  return <div class="demand-chart" role="img" aria-label={'加权历史情景分布。建议 '+f.qty+' 份，历史情景范围 '+floor+' 至 '+ceiling+' 份。'}>
    <div class="between"><small>历史情景分布</small><small>建议 {f.qty} 份</small></div>
    <div class="demand-columns">
      {height.map((v,i)=><div key={i} class={'bin'+(i===pos?' target-bin':'')+(i>pos?' after-bin':'')}
        title={Math.round(floor+span*i/(n-1))+' 份附近'}>
        <div style={{height:Math.max(3,Math.round(77*v/max))+'%'}}/>
        {i===pos&&<span/>}
      </div>)}
    </div>
    <div class="between"><small>{floor}</small><small>{floor+span} 份</small></div>
  </div>
}

export type TrendDatum={date:string;actual:number;planned:number|null;low?:number;high?:number}
export function Trend({rows,label,band=false}:{rows:TrendDatum[];label:string;band?:boolean}){
  const [hover,point]=useState<number|null>(null)
  if(rows.length<2)return <div class="pad muted">至少两条记录才可绘制趋势图。</div>
  const W=860,H=222,x0=53,x1=W-27,y0=19,y1=H-36
  const all=rows.flatMap(d=>[d.actual,d.planned??d.actual,d.low??d.actual,d.high??d.actual])
  const min=Math.min(...all),max=Math.max(...all)
  const step=Math.max(1,Math.ceil((max-min+2)/4/5))*5
  const lo=Math.max(0,Math.floor((min-2)/step)*step)
  const hi=Math.max(lo+step*3,Math.ceil((max+2)/step)*step)
  const x=(i:number)=>x0+i/(rows.length-1)*(x1-x0)
  const y=(n:number)=>y1-(n-lo)/(hi-lo)*(y1-y0)
  const path=(which:'planned'|'actual')=>rows.map((d,i)=>{
    const v=d[which]
    return v===null?'':(i&&rows[i-1][which]!==null?' L':' M')+x(i)+' '+y(v)
  }).join(' ')
  const shade=rows.map((d,i)=>x(i)+','+y(d.high??d.actual)).concat(rows.map((d,i)=>x(i)+','+y(d.low??d.actual)).reverse()).join(' ')
  const idx=hover===null?rows.length-1:Math.max(0,Math.min(hover,rows.length-1))
  const selected=rows[idx]
  const labels=new Set(Array.from({length:Math.min(rows.length,7)},(_,i)=>Math.round(i*(rows.length-1)/Math.min(6,rows.length-1))))
  return <div class="trend-area">
    <div class="trend-legend">
      <div class="row"><span class="legend-solid"/>实到<span class="legend-dash"/>{label}{band&&<><span class="legend-band"/>P10–P90</>}</div>
      <span class="trend-detail" aria-live="polite">{selected.date.slice(5).replace('-','/')} {weekdayText(selected.date)}　实到 <b>{selected.actual}</b>　{label} <b>{selected.planned??'—'}</b></span>
    </div>
    <svg viewBox={'0 0 '+W+' '+H} class="trend" role="img" aria-label={'实到和'+label+'的逐日对照'} onPointerLeave={()=>point(null)}
      onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();point(Math.round(((e.clientX-b.left)/b.width*W-x0)/(x1-x0)*(rows.length-1)))}}>
      {Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step).map(t=><g key={t}>
        <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke="#dbe1d6" stroke-dasharray="4,5"/>
        <text x={x0-11} y={y(t)+5} text-anchor="end">{t}</text>
      </g>)}
      {band&&<polygon points={shade} fill="#e8f3df" opacity=".86"/>}
      <path d={path('planned')} fill="none" stroke="#ba7034" stroke-width="2.6" stroke-linejoin="round" stroke-dasharray="6 5"/>
      <path d={path('actual')} fill="none" stroke="#377953" stroke-width="3.1" stroke-linejoin="round"/>
      <line x1={x(idx)} y1={y0} x2={x(idx)} y2={y1} stroke="#85a88c" stroke-width="1.5" stroke-dasharray="3 4"/>
      {rows.map((d,i)=><g key={i}>
        {rows.length<=32&&<circle cx={x(i)} cy={y(d.actual)} r="3.9" fill="#fff" stroke="#34754d" stroke-width="2.2"/>}
        {labels.has(i)&&<text x={x(i)} y={H-9} text-anchor="middle">{d.date.slice(5).replace('-','/')}</text>}
      </g>)}
      {selected.planned!==null&&<circle cx={x(idx)} cy={y(selected.planned)} r="5.8" fill="#ba7034" stroke="white" stroke-width="2"/>}
      <circle cx={x(idx)} cy={y(selected.actual)} r="6.4" fill="#326945" stroke="white" stroke-width="2"/>
    </svg>
    <input class="trend-access" aria-label="逐日查看曲线" type="range" min={0} max={rows.length-1} value={idx} onInput={e=>point(e.currentTarget.valueAsNumber)}/>
  </div>
}
