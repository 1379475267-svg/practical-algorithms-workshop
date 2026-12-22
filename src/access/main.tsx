import {render} from 'preact'
import {useMemo,useState} from 'preact/hooks'
import {ChartNoAxesCombined,ClipboardList,FilePlus2,Map,MapPin,PenLine,RefreshCcw,ScanLine,Settings2} from 'lucide-preact'
import {Choose,Confirm,FilePanel,Footer,Header,Notice,download,saveJSON,useToast} from '../common/ui.tsx'
import {Help} from '../common/Info.tsx'
import {minimal,school} from './examples.ts'
import {available,candidate,checks,fnum,planFor,portfolio,segment,stale,states,unknown} from './engine.ts'
import type {Campus} from './engine.ts'
import {initialSession,mark,readPlan,resultCSV,snapshot,table} from './io.ts'
import type {Session} from './io.ts'
import {Editor} from './Editor.tsx'
import type {EditRequest,Part} from './Editor.tsx'
import {Plan,money} from './Plan.tsx'
import type {Context} from './Plan.tsx'
import {Compare} from './Compare.tsx'
import './access.css'

const tabs=[{id:'plan',name:'改造推演',icon:<Map/>},{id:'compare',name:'方案比较',icon:<ChartNoAxesCombined/>},{id:'survey',name:'走访记录',icon:<ClipboardList/>}]
function Survey({ctx,open}:{ctx:Context;open:(part:Part)=>void}){
  const {db,b,p,edit}=ctx,s=p.campus
  const [focus,filter]=useState('all')
  const pending=checks(s,b)
  const visible=s.links.map((e,id)=>({e,id,extra:pending.find(x=>x.id===id)?.extra})).filter(({e})=>
    focus==='all'||(focus==='check'&&unknown(s,e))||(focus==='block'&&e.state==='block')||(focus==='pass'&&available(s,e)))
  return <div class="stack">
    <div class="card survey-head">
      <div><h2><ScanLine/>核验条件</h2><p>{s.profile}</p><small>评估日期 {s.asOf}　可通记录有效期 {s.days} 天</small></div>
      <div class="wrap-row">{([['nodes','地点'],['links','路段'],['needs','需求']] as const).map(([k,v])=><button class="btn" onClick={()=>open(k)}>{v} {s[k].length} <PenLine/></button>)}</div>
    </div>
    <section class="card survey-list">
      <div class="card-head"><h2><MapPin/>路段清单</h2>
        <Choose label="路段筛选" options={[[ 'all','全部路段'],['check','需要核验'],['block','有障碍'],['pass','有效可通']]} value={focus} onChange={filter}/></div>
      <div class="table-wrap"><table><thead><tr><th>两端地点</th><th>长度</th><th>核验状态</th><th>核验日</th><th>现场记录</th><th>改造估价</th><th>核通增量</th><th class="no-print">操作</th></tr></thead>
        <tbody>{visible.map(({e,id,extra})=><tr key={id}>
          <td>{candidate(e)&&<b class="action-letter">{mark(db.actions.indexOf(id))}</b>}{segment(s,e)}</td>
          <td>{e.metres} m</td>
          <td><span class={'tag '+(available(s,e)?'':unknown(s,e)?'neutral':'amber')}>{stale(s,e)?'记录过期':states[e.state]}</span></td>
          <td>{e.checked||'未登记'}</td><td class="survey-note">{e.note}</td><td>{e.cost?money(e.cost):'—'}</td>
          <td>{extra===undefined?'—':'+'+fnum(extra)+' 人次'}</td>
          <td class="no-print"><button class="link" onClick={()=>edit(id)} aria-label={'核验 '+e.note}><PenLine/>更新</button></td>
        </tr>)}</tbody></table>{!visible.length&&<div class="pad muted">没有符合筛选条件的路段。</div>}</div>
    </section>
    <Notice>核通增量按当前组合逐段独立估算。现场请记录判断依据和核验日期。暂时无法确认的路段保持「待核验」，不要记录个人身份信息。</Notice>
  </div>
}

function About({close}:{close:()=>void}){
  return <Help title="连步使用说明" close={close}>
    <h3>先看通行条件，再看预算</h3>
    <p>「清禾校园」全部为虚构演示。每个地点只表示图上的一个节点。每条路段都是双向的。模拟假设所选改造均成功，且路长不变。结果只供现场复核和方案讨论，不能代替无障碍标准审查、施工设计或出行导航。</p>
    <h3>建立自己的片区</h3>
    <p>新建时请替换两个初始地点、待核实路段和一条示例需求。可录入 2–22 个地点、1–56 条双向路段和 1–36 条汇总需求。请分别建档不同通行条件。不同方向的人次分别录入，避免重复。需求的距离上限为 0 表示不限。</p>
    <p>「已核可通」且核验未过期的路段才计入现状。未核验、过期、有障碍均无法通行。有障碍且有正估价的路段可以试选，最多 12 段。无估价请填 0。改造方案不修改原始核验记录。</p>
    <h3>预算怎样影响结果</h3>
    <p>先算现状各点间最短路，再逐条加边更新距离矩阵，穷举最多 4,096 个子集。满足指有路且未超过距离上限。人次优先时，按满足人次、需求条数从多到少排序。条数优先时先后对调。</p>
    <p>再依次选总价更低、已满足出行的总人米更少、路段更少、组合编号更小的方案。总人米是人次乘最短距离求和。人次与去重人数不同。逐段挑选按主要目标的增量除以价格比较，零收益时停止。选中的路径用 Dijkstra 算法再次求解。</p>
    <h3>现场复核</h3>
    <p>点击图中路段可更新。待核验路段的潜在增量只是假设该段可通，在当前组合下重新计算。多个结果不能相加。系统没有判断道路危险性或改造可行性的能力。</p>
  </Help>
}

function App(){
  const [p,replace]=useState(initialSession(school))
  const [tab,changeTab]=useState('plan')
  const [dialog,show]=useState(''),[request,editor]=useState<EditRequest|null>(null)
  const {say,toast}=useToast()
  const close=()=>show('')
  const s=p.campus
  const db=useMemo(()=>portfolio(s),[s])
  const r=useMemo(()=>planFor(db,p.budget,p.target),[db,p.budget,p.target])
  const b=p.custom===null?r.best:db.all[p.custom]
  function go(id:string){changeTab(id);window.scrollTo(0,0)}
  function set(x:Partial<Session>){replace(old=>({...old,...x}))}
  function select(part:Part,focus?:number){editor({s,part,focus})}
  function swap(next:Session){replace(next);go('plan');close()}
  function save(campus:Campus){
    if(request?.create)swap(initialSession(campus,0))
    else set({campus,custom:null,selected:Math.min(p.selected,campus.needs.length-1)})
    editor(null);say('已更新片区，推荐组合已重算')
  }
  const ctx:Context={p,db,b,r,set,go,edit:i=>select('links',i)}
  const isDemo=JSON.stringify(s)===JSON.stringify(school)
  return <>
    <Header kind="access" tabs={tabs} active={tab} select={go} openHelp={()=>show('help')} openFiles={()=>show('files')}/>
    <main class="workspace">
      <div class="page-title">
        <div class="fill access-title">
          <div class="wrap-row"><h1>{s.name}</h1><span class={'tag '+(isDemo?'':'neutral')}>{isDemo?'模拟片区':'自定义片区'}</span></div>
          <p>{s.asOf}　{tab==='survey'?'按相同条件现场核查，待核验路段不计入现状。':s.profile}</p>
        </div>
        <div class="wrap-row no-print">
          {!isDemo&&<button class="btn" onClick={()=>show('reset')}><RefreshCcw/>恢复示例</button>}
          <button class="btn" onClick={()=>editor({s:minimal(),part:'base',create:true})}><FilePlus2/>新建</button>
          <button class="btn secondary" onClick={()=>select('base')}><Settings2/>编辑片区</button>
        </div>
      </div>
      <div class="print-only print-config">预算 {money(p.budget)}　{p.target==='trips'?'人次':'需求条数'}优先　{p.custom===null?'推荐方案':b.cost>p.budget?'手动试选，超出预算':'手动试选'}　{tab==='survey'?s.profile:''}</div>
      {tab==='plan'?<Plan ctx={ctx}/>:tab==='compare'?<Compare ctx={ctx}/>:<Survey ctx={ctx} open={part=>select(part)}/>}
    </main>
    <Footer open={()=>show('help')}>图示不按比例。模拟结果仅供走访复核与预算讨论，请勿用于实际导航或施工。</Footer>
    {dialog==='help'&&<About close={close}/>}
    {dialog==='reset'&&<Confirm close={close} message="恢复清禾校园示例将替换当前记录和试选方案。请先导出需要保留的数据。" confirm={()=>swap(initialSession(school))}/>}
    {dialog==='files'&&<FilePanel close={close} description={<p>完整 JSON 可恢复试选与预算。CSV 请按示范表填写，同一片区只用一种通行条件。CSV 导入后默认人次优先，系统将重新推荐。</p>}
      load={t=>{swap(readPlan(t));say('已载入片区')}}
      choices={[
        {title:'完整片区 JSON',desc:'含路网、记录、优先目标、预算和手动试选',act:()=>saveJSON('连步-'+s.name,snapshot(p))},
        {title:'走访与需求 CSV',desc:'当前片区，可修改后重新导入',act:()=>download('连步-'+s.name+'-走访.csv',table(p))},
        {title:'模拟结果 CSV',desc:'逐项列出现状、路径、距离与满足情况',act:()=>download('连步-'+s.name+'-模拟结果.csv',resultCSV(p,db,b))},
        {title:'示范表格 CSV',desc:'虚构校园的填写示范',act:()=>download('连步-模拟片区.csv',table(initialSession(school)))}
      ]}/>}
    {request&&<Editor request={request} apply={save} close={()=>editor(null)}/>}
    {toast}
  </>
}
render(<App/>,document.getElementById('app')!)
