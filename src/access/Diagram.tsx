import {useState} from 'preact/hooks'
import {ArrowRight,CornerDownRight,Focus,MoveRight,ZoomIn,ZoomOut} from 'lucide-preact'
import {available,needName,stale,states,trace,unknown,works} from './engine.ts'
import type {Bundle,Campus,Portfolio} from './engine.ts'
import {mark} from './io.ts'
import {Choose,Segments} from '../common/ui.tsx'
export const measure=(v:number|null)=>v===null?'未连通':v+' m'
export function Diagram({s,db,b,selected,pick,edit}:{s:Campus;db:Portfolio;b:Bundle;selected:number;pick:(i:number)=>void;edit:(i:number)=>void}){
  const [before,showBefore]=useState(false)
  const [big,zoom]=useState(false)
  const target=before?db.now:b
  const t=s.needs[selected],way=trace(s,target,t.from,t.to)
  const legs=new Set(way?.edgeIds),pts=s.nodes.map(p=>({x:p.x*8,y:p.y*3.6}))
  const after=b.lengths[selected],qualified=works(after,t)
  return <section class="card diagram-card">
    <div class="card-head">
      <h2><Focus/>片区示意图<button class="icon-btn zoom-map" aria-label={big?'显示全图':'放大路网'} onClick={()=>zoom(!big)}>{big?<ZoomOut/>:<ZoomIn/>}</button></h2>
      <Segments label="显示方案" value={before?'now':'after'} items={[[ 'now','看现状'],['after','看推演']]} change={v=>showBefore(v==='now')}/>
    </div>
    <div class={'drawing'+(big?' enlarged':'')}>
      <svg viewBox="0 0 800 360" role="group" aria-label="不按比例的双向路网，可选择路段查看记录">
        <defs>
          <pattern id="smallGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.1" fill="#d6d1e8"/>
          </pattern>
          <filter id="elevate" x="-100%" y="-100%" width="300%" height="300%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#332469" flood-opacity=".17"/>
          </filter>
        </defs>
        <rect width="800" height="360" fill="url(#smallGrid)"/>
        <g stroke-linecap="round" stroke-linejoin="round" fill="none">
          {s.links.map((e,i)=><line key={i} x1={pts[e.a].x} y1={pts[e.a].y} x2={pts[e.b].x} y2={pts[e.b].y} stroke="#fff" stroke-width="17"/>)}
          {s.links.map((e,i)=>{
            const added=target.ids.includes(i),isOpen=available(s,e),toCheck=unknown(s,e)
            return <line key={i} x1={pts[e.a].x} y1={pts[e.a].y} x2={pts[e.b].x} y2={pts[e.b].y}
              stroke={added?'#6f50c9':isOpen?'#72a79e':toCheck?'#9391a7':'#d27443'}
              stroke-width={added?8:isOpen?5:4} stroke-dasharray={isOpen||added?undefined:toCheck?'2 9':'8 8'}/>
          })}
          {way&&<polyline stroke={works(way.metres,t)?'#44248f':'#a3491d'} stroke-width="4.2" points={way.nodes.map(i=>pts[i].x+','+pts[i].y).join(' ')}/>}
          {way&&<polyline stroke="white" opacity=".92" stroke-width="1.6" stroke-dasharray="13 9" points={way.nodes.map(i=>pts[i].x+','+pts[i].y).join(' ')}/>}
        </g>
        {s.links.map((e,i)=>{
          const a=pts[e.a],v=pts[e.b],k=db.actions.indexOf(i),chosen=target.ids.includes(i)
          const note=e.note+' · '+e.metres+' m · '+(stale(s,e)?'核验过期':states[e.state])
          return <g key={i} class="map-edge" role="button" aria-label={'路段记录 '+e.note} tabIndex={0}
            onKeyDown={ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();edit(i)}}} onClick={()=>edit(i)}>
            <title>{note}</title>
            <line x1={a.x} y1={a.y} x2={v.x} y2={v.y} stroke="transparent" stroke-width="24"/>
            <g transform={'translate('+((a.x+v.x)/2)+','+((a.y+v.y)/2)+')'} text-anchor="middle">
              {k>=0?<g filter="url(#elevate)">
                <rect x="-16" y="-16" rx="9" width="32" height="32" fill={chosen?'#6044af':'#fff4eb'} stroke={chosen?'white':'#c97648'} stroke-width="2.2"/>
                <text y="6.6" font-size="19" font-weight="750" fill={chosen?'white':'#a04114'}>{mark(k)}</text></g>
              :!available(s,e)?<g>
                <circle r="11.5" fill="white" stroke={unknown(s,e)?'#9490a3':'#ce7846'} stroke-width="2"/>
                <text y="6" font-size="18" font-weight="700" fill={unknown(s,e)?'#706b85':'#a3491d'}>{unknown(s,e)?'?':'×'}</text>
              </g>:legs.has(i)?null:<circle r="3.2" fill="#57928b"/>}
            </g>
          </g>
        })}
        {s.nodes.map((p,i)=>{
          const isFrom=t.from===i,isEnd=t.to===i,isOD=isFrom||isEnd
          const tx=pts[i].x,ty=pts[i].y
          const side=ty>127&&ty<235&&((tx<123&&tx>=p.name.length*18+18)||(tx>650&&800-tx>=p.name.length*18+18))
          const height=side?6:ty<125?-25:ty>317?-24:37
          const half=Math.min(82,p.name.length*8.9)
          const x=side?tx+(tx<123?-1:1)*(22+half):Math.max(half+6,Math.min(794-half,tx))
          return <g key={i} class="location">
            <title>{p.name}</title>
            <circle cx={tx} cy={ty} r={isOD?17:10} fill={isOD?isFrom?'#21675f':'#322659':'white'} stroke={isOD?'white':way?.nodes.includes(i)?'#5339a3':'#605c76'} stroke-width={isOD?3:3.5}/>
            {isOD&&<text x={tx} y={ty+5.5} text-anchor="middle" font-size="16" font-weight="700" fill="white">{isFrom?'起':'终'}</text>}
            <text class={side?'side-label':'map-label'} x={x} y={ty+height} text-anchor="middle" fill={isOD?'#382471':'#353346'} stroke="#f6f5fc" stroke-width="7" paint-order="stroke"
              font-size="17.5" font-weight={isOD?750:600}>{p.name.length>9?p.name.slice(0,8)+'…':p.name}</text>
          </g>
        })}
      </svg>
      <div class="map-legend"><span><i class="lg-pass"/>已核可通</span><span><i class="lg-block"/>有障碍</span><span><i class="lg-unknown"/>待核验</span>{!before&&<span><i class="lg-future"/>模拟改造</span>}<span class="legend-hint">点击路段查看记录</span>{big&&<span class="swipe-hint">左右滑动查看</span>}</div>
    </div>
    <div class="one-demand">
      <div class="between responsive">
        <div class="row fill">
          <Choose label="查看需求" options={s.needs.map((a,i)=>[String(i),needName(s,a)])} value={String(selected)} onChange={v=>pick(Number(v))}/>
        </div>
        <div class="row distances"><span>{measure(db.now.lengths[selected])}</span><MoveRight/><b class={qualified?'accent':'warn-text'}>{measure(after)}</b></div>
      </div>
      <div class="path-note"><CornerDownRight size={16}/>
        <div><b>{before?'现状':'模拟'}路径</b>　{way?way.nodes.map(i=>s.nodes[i].name).join(' → '):'按当前记录没有连通路径'}</div>
      </div>
      <small>每天 {t.trips} 人次　{t.limit?'上限 '+t.limit+' m':'不限距离'}　{qualified?'方案可满足':after===null?'方案仍不连通':'方案超过距离上限'}</small>
    </div>
  </section>
}

export function Details({s,b,db,selected,pick}:{s:Campus;b:Bundle;db:Portfolio;selected:number;pick:(i:number)=>void}){
  return <section class="card demand-card"><div class="card-head"><h2>逐条核对通行需求</h2><small class="no-print">选择一行在图中查看</small></div>
    <div class="table-wrap"><table><thead><tr><th>起点与终点</th><th>人次 / 日</th><th>上限</th><th>现状</th><th>模拟</th><th>结果</th></tr></thead>
      <tbody>{s.needs.map((t,i)=>{
        const after=b.lengths[i],ok=works(after,t),before=db.now.lengths[i],change=ok&&!works(before,t)
        return <tr key={i} class={i===selected?'highlight':''} onClick={()=>pick(i)}>
          <td><button class="demand-btn">{needName(s,t)} <ArrowRight/></button></td><td>{t.trips}</td>
          <td>{t.limit?t.limit+' m':'不限'}</td><td>{measure(before)}</td><td>{measure(after)}</td>
          <td><span class={'tag '+(ok?change?'':'neutral':'amber')}>{ok?change?'新增满足':'已满足':after===null?'未连通':'超上限'}</span></td>
        </tr>
      })}</tbody></table></div>
  </section>
}
