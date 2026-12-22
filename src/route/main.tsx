import { render } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { CarFront, ChartNoAxesCombined, FlaskConical, MapPinned, PencilLine, Plus, Route, Settings2 } from 'lucide-preact'
import { Choose, Confirm, FilePanel, Footer, Header, Notice, Toggle, download, saveJSON, useToast } from '../common/ui.tsx'
import { Help } from '../common/Info.tsx'
import { baseRules, clock, goals, headcount, sequence, solve, titleOf } from './engine.ts'
import type { Goal, Rules, Score, Trip } from './engine.ts'
import { graphMode, sampleTrip } from './network.ts'
import { comparisonCSV, manifest, readTripFile, tripCSV } from './io.ts'
import { emptyTrip, TripEditor } from './Editor.tsx'
import { Compare, same } from './Compare.tsx'
import { Plan } from './Plan.tsx'
import { Dispatch } from './Dispatch.tsx'
import { Study } from './Study.tsx'
import './route.css'

const tabs=[{id:'plan',name:'行程规划',icon:<MapPinned/>},{id:'compare',name:'方案对照',icon:<ChartNoAxesCombined/>},{id:'drive',name:'司机行程单',icon:<CarFront/>}]
const preset=[['4','四人返村'],['8','八站时限冲突'],['custom','自定义行程']] as const

function App(){
  const [t,trip]=useState<Trip>(()=>sampleTrip())
  const [r,rules]=useState<Rules>(baseRules)
  const [page,setPage]=useState('plan')
  const [modal,show]=useState('')
  const [preview,setPreview]=useState<Score|null>(null)
  const [advanced,more]=useState(false)
  const [edited,dirty]=useState(false)
  const {say,toast}=useToast()
  const close=()=>show('')
  const go=(id:string)=>{setPage(id);window.scrollTo(0,0)}
  const plan=useMemo(()=>solve(t,r),[t,r])
  const mode=graphMode(t)
  const s=preview||plan.best
  const sample=mode!==-1&&[4,8].includes(t.stops.length)?String(t.stops.length):'custom'
  const auto=(v:Partial<Rules>)=>{rules({...r,...v});setPreview(null);dirty(true)}
  const apply=(v:Trip,opts=baseRules(),isSample=false)=>{
    trip(v);rules(opts);setPreview(null);go('plan');close();dirty(!isSample)
    more(!!opts.first||opts.traffic!==100)
    say(isSample?'已切换演示班次':'已根据行车数据重新计算')
  }
  const see=(x:Score)=>{setPreview(same(x,plan.best)?null:x);go('plan')}
  const toggle=()=>{
    if(mode<0||r.done.length)return
    const g=sampleTrip(t.stops.length,!mode)
    trip({...t,minutes:g.minutes,metres:g.metres})
    setPreview(null);dirty(true)
    say(mode?'北桥已恢复通行':'已避开北桥并重算路网')
  }
  const next=sequence(t).filter(id=>!r.done.some(d=>d.id===id))
  const changeSample=(val:string)=>{
    if(val==='custom'){show('new');return}
    if(edited)show('sample'+val)
    else apply(sampleTrip(Number(val)),baseRules(),true)
  }
  return <>
    <Header kind="route" tabs={tabs} active={page} select={go} openFiles={()=>show('files')} openHelp={()=>show('help')}/>
    <main class="workspace">
      <div class="page-title">
        <div><div class="wrap-row"><h1>{t.title}</h1>
          <span class="tag neutral">{mode===-1?'录入数据':'示例班次'}</span>
        </div>
        <p>{t.origin}　·　{clock(t.start)} 发车　·　{headcount(t)} / {t.seats} 个乘客座位</p></div>
        <div class="wrap-row no-print">
          <button class="btn secondary" onClick={()=>show('study')}><FlaskConical/>跨月复算</button>
          <Choose value={sample} options={preset} onChange={changeSample} label="切换班次"/>
          <button class="btn" onClick={()=>show('new')}><Plus/>新建</button>
          <button class="btn primary" onClick={()=>show('edit')}><PencilLine/>编辑行程</button>
        </div>
      </div>
      <div class="route-controls no-print">
        <div class="wrap-row control-main">
          <div class="row rule-title"><Route size={17}/>优化目标</div>
          <div class="row targets" role="group" aria-label="优化目标">
            {(Object.keys(goals) as Goal[]).map(id=>
              <button key={id} aria-pressed={r.goal===id} onClick={()=>auto({goal:id})}
                disabled={id==='km'&&!t.metres} title={id==='km'&&!t.metres?'请在编辑行程中补充距离数据':goals[id]}>
                {({time:'全程最快',fair:'少绕行',people:'人均最省时',km:'里程最短'})[id]}</button>)}
          </div>
        </div>
        <div class="wrap-row toggle-options">
          <Toggle value={r.respect} onChange={respect=>auto({respect})}>准点优先</Toggle>
          <Toggle value={r.back} onChange={back=>auto({back})}>送完返程</Toggle>
          <button class={'btn thin '+(advanced?'secondary':'')} aria-expanded={advanced} onClick={()=>more(!advanced)}><Settings2/>路况与指定站{r.traffic!==100||r.first?' •':''}</button>
        </div>
      </div>
      {advanced&&<div class="card adjust-controls no-print">
        <div class="row traffic-adjust">
          <label for="traffic">待行路段耗时</label>
          <input id="traffic" type="range" min={50} max={300} step={1} value={r.traffic} onChange={e=>auto({traffic:e.currentTarget.valueAsNumber})}/>
          <b>{r.traffic}%</b>
        </div>
        <div class="row"><span>下一站</span>
          <Choose value={String(r.first??'auto')} options={([['auto','自动选择'],...next.map(id=>[String(id),titleOf(t,id)])]) as [string,string][]}
            label="指定下一站" onChange={v=>auto({first:v==='auto'?null:Number(v)})}/></div>
        <button class="link" onClick={()=>auto({traffic:100,first:null})}>恢复默认</button>
      </div>}
      <div class="print-only">排序条件　{r.respect?'准点优先 · ':''}{goals[r.goal]}　|　行车耗时倍率 {r.traffic}%　|　{r.back?'返程':'单程'}</div>
      {preview&&<div class="route-warning between responsive">
        <b>当前查看第 {plan.all.indexOf(s)+1} 名方案。调整条件或记录到站后将按新条件重新推荐。</b>
        <button class="btn thin no-print" onClick={()=>setPreview(null)}>恢复推荐</button>
      </div>}
      {!!s.latePeople&&<div class="route-alert"><Notice type="warn">
        {plan.onTime===0?'当前条件下没有全部准点的顺序。':'当前顺序存在超时，仍有全部准点的其他顺序。'}
        此方案有 {s.latePeople} 人迟到，共 {s.lateBy} 人分钟。请核对最迟到达时间或考虑拆分班次。
      </Notice></div>}
      {page==='plan'?<Plan trip={t} r={r} s={s} plan={plan} mode={mode} go={go} toggleBridge={toggle} update={auto} preview={!!preview}/>:
       page==='compare'?<Compare t={t} r={r} plan={plan} see={see}/>:<Dispatch t={t} r={r} s={s} update={auto}/>}
    </main>
    <Footer open={()=>show('help')}>{mode!==-1?'虚构村镇与模拟路网，仅用于算法演示。':'按录入的行车数据估算，顺序图只表示先后关系。'}请勿用于实时导航。</Footer>
    {['edit','new'].includes(modal)&&<TripEditor trip={modal==='new'?emptyTrip():t} close={close}
      apply={v=>apply(v,modal==='new'?baseRules():{...r,done:[],first:null,goal:!v.metres&&r.goal==='km'?'time':r.goal})}
      isNew={modal==='new'} hasDone={!!r.done.length}/>}
    {modal.startsWith('sample')&&<Confirm message="切换样例将替换当前行程和到站记录。需要保留时请先用「文件」导出。" confirm={()=>apply(sampleTrip(Number(modal.slice(6))),baseRules(),true)} close={close}/>}
    {modal==='study'&&<Study close={close} apply={v=>apply(v)}/>}
    {modal==='files'&&<FilePanel close={close} load={text=>{const x=readTripFile(text);apply(x.trip,x.rules)}}
      description={<p>完整行程用 JSON。CSV 第一行为表头，前四列依次为站点、人数、最迟分钟、停靠分钟，后接包含起点的各站名。也支持 OSRM Table 的完整方阵 JSON，首个坐标为起点，秒向上取整为分钟，距离按米读取。导入后请核对座位和站名。</p>}
      choices={[
        {title:'完整行程 · JSON',desc:'保存站点、矩阵、排序条件和到站记录。重新打开时按条件推荐。',act:()=>saveJSON('归线-'+t.title,{version:'route/1',trip:t,rules:r})},
        {title:'时间矩阵模板 · CSV',desc:'以当前行程为例，含站名、人数、时限和分钟数，不含里程。',act:()=>download('归线-时间矩阵.csv',tripCSV(t))},
        {title:'当前司机行程单 · CSV',desc:'逐站到达时间、下车人数与估计延误。',act:()=>download('归线-司机行程单.csv',manifest(t,r,s))},
        {title:'所有顺序对照 · CSV',desc:plan.all.length.toLocaleString()+' 条候选的用时、里程和准点指标。',act:()=>download('归线-全部方案.csv',comparisonCSV(t,r,plan.all))}
      ]}/>}
    {modal==='help'&&<Help title="归线 · 预约接驳" close={close}>
      <h3>四位乘客，先送谁</h3>
      <p>适合预约接驳和小型班车出发前排线。先选「四人返村」，切换少绕行或模拟北桥封闭，再到「方案对照」查看取舍。自己录入时点击新建，或先导出时间矩阵模板，填完重新导入。</p>
      <h3>最优的范围</h3>
      <p>限定一辆车、同一出发点、1 至 8 个不同终点和固定的两两行车数据。假定车辆及线路可通行、乘客均已在车上。枚举未锁定站点的全部顺序，最多 40,320 种。虚构路网按最快时间求两点路径，同速时选较短里程。导入矩阵直接按所给路段估算，里程最短仅指这些路段组合。</p>
      <h3>准点、停靠和多坐时间</h3>
      <p>打开准点优先会先最小化迟到人数，再最小化各乘客迟到分钟之和，然后比较所选目标。全程耗时包括各站停靠及可选返程。少绕行最小化单个乘客多坐时间的最大值，人均最省时按人数加权。多坐取到达用时减去原直达分钟数，负值计零。改变路况倍率只调整待行路段的用时，逐段向上取整。</p>
      <p>同分按总用时、最大多坐、加权多坐总量、总米数、录入序号依次打破平局。迟到预警不自动改变班次。时间跨日以 +1天 等标注。回放只示意顺序，画面时长不代表行车速度。</p>
      <h3>司机行程单</h3>
      <p>确认到站后，该站的顺序和实际到达时长会固定。余下行程可以指定下一站。已送行程可逐站撤销，行程进行中为避免追溯改写演示路网，封桥开关暂时隐藏。</p>
      <h3>参考项目</h3><p>参考 GitHub 上的 Google OR-Tools 时间窗案例、VROOM 服务时间模型与 OSRM Table 数据结构。顺序枚举与公平性比较在本机执行，未连接地图服务。</p>
      <p>「跨月复算」使用纽约市出租车与网约车管理委员会（NYC TLC）2025 年 1 月和 2 月黄色出租车公开记录的分区汇总。结果仅为跨区模拟。数据出处、过滤和独立复核脚本在随附源码中。</p>
    </Help>}
    {toast}
  </>
}
render(<App/>,document.getElementById('app')!)
