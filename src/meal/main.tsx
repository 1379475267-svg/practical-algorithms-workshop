import {render} from 'preact'
import {useState} from 'preact/hooks'
import {CalendarRange, ChartLine, CookingPot, FlaskConical, Plus} from 'lucide-preact'
import {Choose,Confirm,FilePanel,Footer,Header,download,saveJSON,useToast} from '../common/ui.tsx'
import {Help} from '../common/Info.tsx'
import {defaultPolicy,parseSeries,shift} from './engine.ts'
import type {Day,Policy,Prediction} from './engine.ts'
import {attribution,campus,credit,parseMealFile,resultsCSV,seriesCSV} from './io.ts'
import {backtest} from './engine.ts'
import type {Session} from './io.ts'
import {catalogue,publicSeries,reference} from './library.ts'
import {Planner} from './Planner.tsx'
import {Backtest,PublicLab} from './Evaluation.tsx'
import {RecordEditor,Records} from './Records.tsx'
import {TrialPanel} from './TrialPanel.tsx'
import {localDate} from './trial.ts'
import type {Trial} from './trial.ts'
import './meal.css'

const tabs=[{id:'plan',name:'备餐计划',icon:<CookingPot/>},{id:'test',name:'历史回测',icon:<ChartLine/>},
  {id:'history',name:'就餐记录',icon:<CalendarRange/>},{id:'lab',name:'公开实验',icon:<FlaskConical/>}]
const campusState=():Session=>({origin:'synthetic',series:campus(),policy:{...defaultPolicy(),batch:5},request:{date:'2026-12-22',booked:480,adjust:0}})
function libraryData(i:number,policy=defaultPolicy()):Session{
  const series=publicSeries(i),last=series.days.at(-1)!
  return {origin:'nantes',series,policy,request:{date:last.date,booked:last.booked,adjust:0}}
}
function App(){
  const [s,set]=useState<Session>(campusState)
  const [mode,setMode]=useState('campus')
  const [page,setPage]=useState('plan')
  const [modal,show]=useState('')
  const [row,choose]=useState<Day|null>(null)
  const [next,queue]=useState<{state:Session;mode:string}|null>(null)
  const [key,reset]=useState(0)
  const {toast,say}=useToast()
  const close=()=>show('')
  const go=(id:string)=>{setPage(id);window.scrollTo(0,0)}
  const {series,request,policy}=s
  const update=(data:Partial<Session>)=>set({...s,...data})
  const open=(state:Session,newMode='custom')=>{
    set(state);setMode(newMode);reset(key+1);go('plan');close();say('已载入 '+state.series.days.length+' 条供餐日记录')
  }
  const change=(newMode:string,p=defaultPolicy())=>{
    if(newMode==='custom'){show('new');return}
    const state=newMode==='campus'?campusState():libraryData(Number(newMode),p)
    if(mode==='custom'){queue({state,mode:newMode});show('confirm')}
    else open(state,newMode)
  }
  const view=(d:Prediction|Day)=>{update({request:{date:d.date,booked:d.booked,adjust:0}});go('plan');reset(key+1)}
  const edit=(d:Day)=>{choose(d);show('edit')}
  const record=()=>{
    const match=series.days.find(d=>d.date===request.date)
    if(match)edit(match)
    else show('record')
  }
  const add=(d:Day,title:string)=>{
    const init=modal==='new'
    const old=init?[]:series.days.filter(prev=>modal!=='edit'||prev.date!==row?.date)
    const v=parseSeries({title,days:[...old,d]})
    const trials=s.trials?.map(t=>t.request.date===d.date?{...t,actualOn:localDate()}:t)
    update({series:v,request:{date:shift(v.days.at(-1)!.date,1),booked:null,adjust:0},
      ...(init?{policy:defaultPolicy(),origin:undefined,trials:undefined,revealed:undefined}:{trials})})
    setMode('custom');reset(key+1);close();go('history');say('已保存记录')
  }
  const preset:[string,string][]= [['campus','高校模拟样例'],
    ...['101','406','709'].map((id):[string,string]=>[String(catalogue.findIndex(x=>x.id===id)),'南特公开数据 '+id])]
  if(mode!=='custom'&&!preset.some(([k])=>k===mode))preset.push([mode,'南特公开数据 '+catalogue[Number(mode)].id])
  preset.push(['custom','自建数据集'])
  const sample=s.origin==='synthetic'
  const external=s.origin==='nantes'
  const filename=(external?'Nantes-2020-12-15-LO2-':'')+series.title
  const saveFile=()=>saveJSON('饭量簿-'+filename,{version:'meal/1',...s,source:external?reference:attribution(s.origin)})
  const savePlan=(t:Trial)=>{
    update({trials:[...(s.trials??[]),t]});setMode('custom');go('history')
    say('已留存到本页。关闭前请保存完整文件。')
  }
  function recordTrial(t:Trial,d?:Day){
    if(d){edit(d);return}
    choose({date:t.request.date,booked:t.request.booked,actual:NaN,flag:'normal'})
    show('trialActual')
  }
  const allResults=()=>backtest(series.days,policy,series.days[0].date,series.days.at(-1)!.date)
  return <>
    <Header kind="meal" tabs={tabs} active={page} select={go} openFiles={()=>show('files')} openHelp={()=>show('help')}/>
    <main class="workspace">
      {page!=='lab'&&<section class="page-title">
        <div><div class="wrap-row"><h1>{series.title}</h1>
          <span class="tag neutral">{sample?mode==='custom'?'含合成样例':'合成数据':external?mode==='custom'?'含公开记录':'公开数据':'本机数据'}</span></div>
          <p>{series.days[0].date} 至 {series.days.at(-1)!.date}　·　{series.days.filter(d=>d.flag==='normal').length} 个正常供餐日</p></div>
        <div class="wrap-row no-print">
          <Choose value={mode} onChange={k=>change(k)} options={preset} label="切换食堂"/>
          <button class="btn" onClick={()=>show('new')}><Plus/>新建食堂</button>
          {page!=='history'&&<button class="btn primary" onClick={record}>{series.days.some(d=>d.date===request.date)?'核对实到':'记录实到'}</button>}
        </div>
      </section>}
      {page==='plan'?<Planner key={key} s={s} update={update} go={go} record={record} savePlan={savePlan}/>:
       page==='test'?<Backtest session={s} openHistory={()=>go('history')} viewDay={view}/>:
       page==='history'?<div class="stack"><TrialPanel s={s} save={saveFile} record={recordTrial}/>
         <Records series={series} add={()=>show('add')} edit={edit} remove={d=>{choose(d);show('delete')}} select={view}/></div>:
       <PublicLab load={(i:number,p:Policy)=>change(String(i),p)}/>}
    </main>
    <Footer open={()=>show('help')}>{external||page==='lab'?credit:sample?'校园场景为合成样例，公开实验另用法国南特市的历史数据。':'请核实预报数和实到记录，结果仅用于备餐计划评估。'}</Footer>
    {modal==='confirm'&&next&&<Confirm close={close} message="切换后将替换本机当前数据。若要继续使用，请先用「文件」导出完整备餐任务。"
      confirm={()=>open(next.state,next.mode)}/>}
    {modal==='delete'&&row&&<Confirm close={close} message={'移除 '+row.date+' 的供餐记录后会重新计算相关结果。完整 JSON 可用来备份。'} text="移除记录"
      confirm={()=>{update({series:{...series,days:series.days.filter(d=>d.date!==row.date)}});setMode('custom');close();say('已移除该日记录')}}/>}
    {['new','edit','record','add','trialActual'].includes(modal)&&<RecordEditor s={series} close={close} apply={add} mode={modal}
      initial={(modal==='edit'||modal==='trialActual')&&row?row:{date:modal==='record'?request.date:modal==='new'?new Date().toLocaleDateString('sv-SE'):shift(series.days.at(-1)!.date,1),
      booked:modal==='record'?request.booked:null,actual:NaN,flag:'normal'}}/>}
    {modal==='files'&&<FilePanel close={close} load={text=>open(parseMealFile(text,policy))}
      description={<p>CSV 依次填写日期、预报份数、实到份数、状态。可保留第 5 列来源说明。日期形如 2026-12-01，状态可为正常、售罄、特殊活动或停餐。预报未知时留空。每个文件只放一个食堂同一餐次，最多 4,000 行。</p>}
      choices={[
        {title:'完整备餐任务 · JSON',desc:'保存当前食堂、所有供餐日、已应用条件和餐前对照。',act:saveFile},
        {title:'就餐记录及模板 · CSV',desc:'保留现有来源说明。新建本地数据请使用空白模板。',act:()=>download('饭量簿-'+filename+'.csv',seriesCSV(series,s.origin))},
        {title:'逐日回测明细 · CSV',desc:'按备餐页策略回测全部可用日期。含决策日和最晚样本日。',act:()=>download('饭量簿-'+filename+'-回测.csv',resultsCSV(allResults(),policy,s.origin))},
        {title:'空白模板 · CSV',desc:'只含四列表头，填好新食堂数据后再导入。',act:()=>download('饭量簿-空白模板.csv',seriesCSV({title:'空白',days:[]}))}
      ]}/>}
    {modal==='help'&&<Help title="饭量簿 · 从食堂记录到备餐建议" close={close}>
      <h3>先分清两组数据</h3>
      <p>「高校模拟样例」用固定随机种子生成，只演示操作。「公开实验」读取南特市学校食堂的历史原预报与实到数据，可在本机回放 2019 年并切换到一个站点。实测校园成效需要本地试点。</p>
      <h3>如何录入</h3>
      <p>每个窗口每餐单独管理。至少 8 个正常日才能测算，第 9 天起可回测。预报数指决策时已知的预约量或人工计划量，未知则留空。活动增减为人工修正，例如另有 30 人参会可加 30，已含在预报里的增量不要重复填。</p>
      <h3>如何计算</h3>
      <p>提前天数填 0 表示供餐当天开餐前做决定。提前 14 天表示决策日在供餐日前 14 天的开始，实到记录只用至决策日的前一天。预报数须在做决定时已知。</p>
      <p>从目标日前取最近一段正常记录。已知预报且配对不少于 8 个时，用当日预报加各历史日「实到减预报」的差值。否则使用历史实到。负数截为 0。同星期权重为 3 倍，时间每往前半个样本窗，权重减半。</p>
      <p>根据少备与多备权重计算经验分位数。比较上下整批对应的加权损失，并限制在产能范围。无产能上限时留空。P10 至 P90 是加权经验区间。首批试取 P25 向上取整批且不超过总量，补餐试算只处理已知需求缺口，未验证分批效果。</p>
      <h3>回测参照</h3>
      <p>等权情景取消星期和时间加权，其余记录、分位点和批量约束保持一致。可在公开实验页切换决策时点、查看退步站点或逐日复核。</p>
      <p>原预报参照按批量向上取整。预报缺失或关闭时，取回看窗口中最近 4 个同星期正常日的实到中位数，若无同星期则取最近 4 个正常日。全部方案使用相同产能。活动增减不带入回测。权重分值没有货币含义。</p>
      <h3>餐前留存与餐后登记</h3>
      <p>自建食堂首次测算未登记日，先把条件应用好，再选「先填人工计划」。留存后揭晓建议。只想查看时可直接揭晓，该日不计入同期汇总。每个文件最多留存 60 日。导出完整 JSON，餐后再次导入，在「就餐记录」补录实到。</p>
      <p>只汇总先报人工、在决策日留存、实到登记日不早于供餐日的本地正常日。特殊日、含演示数据、次序不明的旧记录均排除。本机时钟和文件可修改，未能证明实施成效。</p>
      <h3>公开数据与开源参考</h3>
      <p>{credit}。按编号、校名和日期筛选。编号曾调整，统计单位为记录序列。原始目录与处理脚本在源码中，数据来自法国，预报与实到差异不直接表示实际厨余。</p>
      <p>参考 GitHub 上 StatsForecast 的季节性基线与 skforecast 的按时间回测设计。情景加权、整批优化及补餐试算均在本机执行。</p>
    </Help>}
    {toast}
  </>
}
render(<App/>,document.getElementById('app')!)
