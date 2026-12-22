import { useMemo } from 'preact/hooks'
import { graph, points, roads } from './network.ts'
import type { Point } from './network.ts'
import { clock, titleOf } from './engine.ts'
import type { Leg,Trip } from './engine.ts'

function poly(P:Point[]) {return 'M'+P.map(p=>p.join(',')).join(' L')}

// Small, deterministic cartographic details. All coordinates are fictional.
function Land({blocked}:{blocked:boolean}){
  const plots=[
    'M-60 52L111 8l79 69-81 90-150 12Z','M138 -20l142 5-56 87-66-15Z',
    'M318 -24L474 0l-14 66-111 34-57-45Z','M254 182l53-5 13 49-48 10-33-20Z',
    'M207 411l117-35 36 109-139 20Z','M45 357l90 13 45 107-136 29Z',
    'M587 0l120-12-83 78-56-9Z','M659 268l53-16 10 47-57 10Z',
    'M652 376l57 2 28 96-104 20Z','M820 7l122-11-48 125-77-28Z',
    'M836 284l100-44-22 181-71-33Z','M342 184l34-8 23 33-41 27Z',
    'M414 350l64 12-14 54-58 3Z','M629 155l26-11 14 33-25 19Z'
  ]
  const secondary=[
    'M-20 204L46 191 95 121 131 86 183 79 251 105 266 62 275 -10',
    'M-10 251L114 246 108 190 46 191 44 290 130 341 185 388 215 333 239 304 322 246',
    'M-10 380L64 350 130 341 114 410 178 460 186 501 M193 164L160 220 185 278 222 237',
    'M367 -10L342 82 338 139 357 214 322 246 342 289 300 343 255 424 180 460',
    'M411 316L458 365 439 431 362 392 360 495 M190 80L193 164 245 182 268 157 322 246',
    'M412 94L451 114 406 157 434 171 449 224 377 263 411 316 356 297 343 289',
    'M559 -10L594 79 570 156 645 191 684 112 724 44 804 -10 M813 219L926 145',
    'M571 156L542 212 585 251 627 272 673 221 748 158 815 219 856 268 907 232',
    'M665 340L691 266 744 276 816 316 859 267 836 164 801 143 750 158 693 87',
    'M580 327L563 428 574 490 M653 338L601 412 668 452 758 363 824 394 916 369',
    'M758 363L734 415 770 448 792 501 M814 219L802 255 819 317 826 395 866 473'
  ]
  const settlements=[[77,212,12],[278,80,6],[383,406,-12],[717,90,-14],[785,369,-12],[845,183,-16],[333,303,24],[666,277,-12],[605,213,-4],[188,366,-25]]
  return <g>
    <defs>
      <pattern id="crop" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
        <rect height="10" width="10" fill="#deead5"/><path d="M2 0V10M6 0V10" stroke="#d1e2c7" stroke-width="1.35"/>
      </pattern>
      <pattern id="cropB" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)">
        <rect height="14" width="14" fill="#e8ead8"/><path d="M0 2H14M0 9H14" stroke="#dde2c8" stroke-width="1.4"/>
      </pattern>
    </defs>
    <rect x="-10" y="-10" width="930" height="510" fill="#edf0e5"/>
    <path d="M-60-20H238Q217 64 100 110T-20 229ZM869 498H534Q541 396 617 382T869 498ZM710-36H944V212Q801 199 710-36ZM218 490H-20V384Q159 383 218 490Z" fill="#dcebd9"/>
    {plots.map((d,i)=><path key={i} d={d} fill={i%3?'url(#crop)':'url(#cropB)'} stroke="#faf8ec" stroke-width="2"/>)}
    {Array.from({length:7},(_,i)=><g fill="none" stroke="#c8dfc6" stroke-width="1" key={i}>
      <path transform={'translate('+(-i*12)+' '+(-i*7)+')'} d="M-20 159Q43 85 75 73T166 -20"/>
      <path transform={'translate('+i*14+' '+(-i*9)+')'} d="M734 -30C749 71 820 184 930 147"/>
    </g>)}
    <g fill="none" stroke-linecap="round">
      <path d="M499 -40 C435 101 526 112 493 204 S542 319 522 391 S481 446 535 541" stroke="#c3ddd4" stroke-width="55"/>
      <path d="M499 -40 C435 101 526 112 493 204 S542 319 522 391 S481 446 535 541" stroke="#aedce1" stroke-width="43"/>
      <path d="M498 -40 C434 101 525 112 492 204 S541 319 521 391 S480 446 534 541" stroke="#c9ebee" stroke-width="1.5" stroke-dasharray="14 18 44 18"/>
      <path d="M-50 494Q227 384 284 441 C362 506 406 416 512 433" stroke="#b9e0e1" stroke-width="8"/>
    </g>
    {settlements.map(([x,y,r],i)=><g transform={'translate('+x+' '+y+') rotate('+r+')'} key={i} fill="#d8dacf" stroke="#f5f4eb">
      {Array.from({length:i===0?25:10},(_,j)=><rect key={j} x={(j%5)*13-25} y={Math.floor(j/5)*11-9} width={j%3===0?11:8} height={j%4===0?8:6} rx="1"/>)}
    </g>)}
    <g fill="none" stroke="#fffefa" stroke-width="4" stroke-linejoin="round">
      {secondary.map((d,i)=><path key={i} d={d}/>)}
    </g>
    {[0,1].map(k=><g key={k} fill="none" stroke={k?'#fffefa':'#d7dbd1'} stroke-width={k?9:12} stroke-linejoin="round" stroke-linecap="round">
      {roads.map(([a,b],i)=><path key={i} d={poly([points[a],points[b]])}/>)}
    </g>)}
    <text x="491" y="252" transform="rotate(74 491 252)" font-size="13" letter-spacing="5" fill="#407f8a">青水河</text>
    {blocked&&<g>
      <path d="M436 158L540 159" stroke="#b84d31" stroke-width="5" stroke-dasharray="7 5"/>
      <circle cx="493" cy="159" r="13" fill="#b84d31" stroke="white" stroke-width="3"/>
      <path d="M486 159H500" stroke="white" stroke-width="4"/>
      <text x="493" y="188" font-size="15" fill="#9c4427" text-anchor="middle" font-weight="bold" stroke="#fff4ed" stroke-width="4" paint-order="stroke">北桥封闭</text>
    </g>}
  </g>
}

function Arrow({P,color}:{P:Point[];color:string}){
  const arrows=[]
  for(let i=1;i<P.length;i++){
    const [x,y]=P[i-1],dx=P[i][0]-x,dy=P[i][1]-y
    if(Math.hypot(dx,dy)<70 && P.length>2) continue
    const transform='translate('+(x+dx*.54)+' '+(y+dy*.54)+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')'
    arrows.push(<g key={i} transform={transform}><path d="M-3-4L2 0-3 4" fill="none" stroke={color} stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g>)
  }
  return <>{arrows}</>
}

type MapProps={trip:Trip;legs:Leg[];mode:number;active:number;select:(n:number)=>void;playing:boolean}
export function MapDrawing({trip,legs,mode,active,select,playing}:MapProps){
  const real=mode!==-1
  const land=useMemo(()=>real?<Land blocked={mode===1}/>:null,[mode])
  const nodes=[0,...legs.filter(l=>l.to).map(l=>l.to)]
  const loc:Point[]=real?points:[]
  if(!real)nodes.forEach((id,i)=>{
    const a=(i/nodes.length)*Math.PI*2-Math.PI
    loc[id]=[450+Math.cos(a)*310,237+Math.sin(a)*149]
  })
  const segments=legs.map(l=>real?graph[mode].via[l.from][l.to].map(id=>loc[id]):[loc[l.from],loc[l.to]])
  const color=(i:number)=>legs[i].done?'#687c7a':active===i?'#00614e':'#008160'
  const bus=playing&&active>=0?segments[active]:null
  return <svg class="route-map" viewBox="0 0 900 480" role="group" aria-label={real?'虚构村镇路线图':'送达顺序示意图'}>
    {real?land:<g>
      <defs><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.5" fill="#d8e4df"/></pattern></defs>
      <rect width="900" height="480" fill="#f3f8f5"/><rect width="900" height="480" fill="url(#dots)"/>
      {nodes.length>2&&<><text x="450" y="232" fill="#2f6658" font-size="23" text-anchor="middle" font-weight="650">送达顺序</text>
        <text x="450" y="259" fill="#53766d" font-size="16" text-anchor="middle">位置及线长不代表实际距离</text></>}
    </g>}
    {[false,true].map(top=>segments.map((p,i)=>{
      if((active===i)!==top)return null
      return <g key={i} class="leg-path" opacity={active<0||active===i?1:.33} onClick={()=>select(i)}>
        <path d={poly(p)} fill="none" stroke={active===i?'#94e6c4':'#ffffff'} stroke-width={active===i?21:15} stroke-linejoin="round" stroke-linecap="round"/>
        <path d={poly(p)} fill="none" stroke={color(i)} stroke-width={active===i?11:9} stroke-linejoin="round" stroke-linecap="round" stroke-dasharray={legs[i].done?'12 5':undefined}/>
        <Arrow P={p} color="#ffffff"/>
        <path d={poly(p)} fill="none" stroke="transparent" stroke-width="29"/>
      </g>
    }))}
    {nodes.map((id,idx)=>{
      const [x,y]=loc[id], l=legs[idx-1]
      const title=titleOf(trip,id)
      const short=title.length>7?title.slice(0,6)+'…':title
      const width=Math.max(82,short.length*18+25)
      const captionY=real?([5,48,-48,48,-48,46,-48,-47,-47][id]):(y>240?48:-47)
      const captionX=real&&id===0?-6:0
      const isActive=!!l&&active===idx-1
      const c=!idx?'#172f32':l.done?'#657875':l.late?'#b75227':'#007e5b'
      return <g key={id} transform={'translate('+x+' '+y+')'} role="button" aria-label={title+(l?' '+clock(trip.start+l.arrival):' 发车')} tabIndex={0}
        onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(idx-1)}}} class="map-stop" onClick={()=>select(idx-1)}>
        <title>{title+(idx?' · 预计 '+clock(trip.start+l.arrival):' · 起点')}</title>
        <g class="map-pin-size">
        {isActive&&<circle r="31" fill={c} opacity=".18"/>}
        <circle cy="2" r="23" fill="#193a2f" opacity=".13"/>
        <circle r="21" fill={c} stroke="white" stroke-width="4"/>
        <text text-anchor="middle" y="7.5" font-size={idx?'22':'17'} fill="white" font-weight="700">{idx||'起'}</text>
        <g transform={'translate('+captionX+' '+(!idx&&real?-47:captionY)+')'}>
          <rect x={-width/2} y="-17" width={width} height="34" rx="9" fill={isActive?c:'#fff'} stroke={isActive?c:'#d8e3d9'}/>
          <text text-anchor="middle" y="6.5" fill={isActive?'#fff':'#1b3633'} font-size="18" font-weight="650">{short}</text>
        </g></g>
      </g>
    })}
    {bus&&<g key={'bus-'+active} pointer-events="none"><animateMotion {...{path:poly(bus),dur:'2.5s',fill:'freeze',rotate:'auto'}}/>
      <rect x="-19" y="-11" height="22" width="38" rx="6" fill="#173b38" stroke="white" stroke-width="3"/>
      <path d="M6-7H12V7H6ZM-12-7H-7V7H-12Z" fill="#a0efd6"/>
    </g>}
  </svg>
}
