import {render} from 'preact'
import {useMemo, useState} from 'preact/hooks'
import {ArrowRight, Files, PencilLine, Plus, ScissorsLineDashed, Warehouse} from 'lucide-preact'
import {errorText} from '../common/check.ts'
import {Choose, Confirm, FilePanel, Footer, Header, Modal, Notice, download, saveJSON, useToast} from '../common/ui.tsx'
import {Help} from '../common/Info.tsx'
import {LIMITS,optimize,validateOrder} from './engine.ts'
import type {Order} from './engine.ts'
import {freshJob,historyCSV,inventory,readJob,startNext,undo} from './ledger.ts'
import type {Job} from './ledger.ts'
import {stockSample, orderCSV, cutCSV, inventoryCSV} from './io.ts'
import {Editor,ReceiptEditor} from './Editor.tsx'
import {Board} from './Board.tsx'
import {Sequences} from './Sequences.tsx'
import {CheckSheet,Ledger} from './Sheets.tsx'
import './stock.css'

const tabs=[{id:'board',name:'排料工作台',icon:<ScissorsLineDashed/>},{id:'cuts',name:'切割清单',icon:<Files/>},{id:'stock',name:'余料台账',icon:<Warehouse/>}]
const presets=[['frame','展示架 · 12 件'],['exact','端面配对 · 4 件'],['large','组装架 · 50 件'],['custom','自定义订单']] as const
function App(){
  const [job,put]=useState<Job>(()=>freshJob(stockSample()))
  const [sample,setSample]=useState('frame')
  const [page,setPage]=useState('board')
  const [modal,show]=useState('')
  const [err,error]=useState('')
  const {toast,say}=useToast()
  const {order:o,posted}=job
  const report=useMemo(()=>optimize(o),[o])
  const r=report.best
  const close=()=>show('')
  const go=(id:string)=>{setPage(id);window.scrollTo(0,0)}
  const switchJob=(j:Job,key='custom')=>{put(j);setSample(key);go('board');close();say('排料结果已更新')}
  const changeSample=(key:string)=>{
    if (key==='custom')show('new')
    else if(sample==='custom'||posted)show('preset-'+key)
    else switchJob(freshJob(stockSample(key as 'frame'|'exact'|'large')),key)
  }
  const submit=(order:Order)=>{
    if(modal==='new')switchJob(freshJob(order))
    else switchJob({order,posted:false,ledger:job.ledger})
  }
  const record=()=>{
    if(r.untouched.length+r.bars.filter(b=>b.reuse).length>LIMITS.offcuts){
      error('预计留用库存超过单份台账上限 '+LIMITS.offcuts+' 根，可导出本次清单分批处理。');show('error');return
    }
    if(job.ledger.length>=100){error('当前文件已记录 100 批，请先导出台账，再新建任务。');show('error');return}
    show('post')
  }
  const delta=(i:number,d:number)=>{
    if(posted)return
    try{
      const v=validateOrder({...o,parts:o.parts.map((p,j)=>i===j?{...p,count:p.count+d}:p)})
      optimize(v,0)
      put({...job,order:v});setSample('custom')
    }catch(e){error(errorText(e));show('error')}
  }
  const editSeed=modal==='next'?startNext(job):modal==='new'?{...stockSample(),title:'新下料单',parts:[{name:'零件 1',mm:500,count:1}],offcuts:[]}:o
  const stock=inventory(job)
  return <>
    <Header kind="stock" tabs={tabs} active={page} select={go} openFiles={()=>show('files')} openHelp={()=>show('help')}/>
    <main class="workspace">
      <div class="page-title">
        <div><div class="wrap-row"><h1>{o.title}</h1><span class={'tag '+(posted?'good':'neutral')}>{posted?'已登记':sample==='custom'?'待核对':'演示订单'}</span></div>
          <p>{o.material}　·　每根 {o.raw} mm　·　¥ {(o.price/100).toFixed(2)} / 根　·　{o.turnover?'连续周转':'单笔节料'}</p>
        </div>
        <div class="wrap-row no-print">
          {!posted&&<Choose<'single'|'turnover'> value={o.turnover?'turnover':'single'} label="优化方式"
            options={[[ 'single','单笔节料' ],['turnover','连续周转']]} onChange={v=>{
              put({...job,order:validateOrder({...o,turnover:v==='turnover'})});setSample('custom')
            }}/>}
          <Choose value={sample} options={presets} label="切换订单" onChange={changeSample}/>
          <button class="btn" onClick={()=>show('new')}><Plus/>新建</button>
          {posted?<button class="btn primary" onClick={()=>show('next')}>沿用库存开下一单 <ArrowRight/></button>:
          <button class="btn primary" onClick={()=>show('edit')}><PencilLine/>编辑订单</button>}
        </div>
      </div>
      {posted&&page!=='stock'&&<div class="posted-note"><Notice type="ok">该单已登记，计划已锁定。需要修改时，可到余料台账撤销本次登记。</Notice></div>}
      {page==='board'?<Board o={o} report={report} edit={()=>show('edit')} openCuts={()=>go('cuts')} compare={()=>show('sequences')} change={delta} locked={posted}/>:
        page==='cuts'?<CheckSheet key={o.turnover?'turnover':'single'} job={job} r={r} posted={posted} submit={record} onNext={()=>show('next')}/>:
        <Ledger job={job} r={r} next={()=>show('next')} submit={record} undo={()=>show('undo')}/>}
    </main>
    <Footer open={()=>show('help')}>单规格直线下料 · 仅用于材料规划，完工前请复核参数与工艺余量。</Footer>
    {['edit','new','next'].includes(modal)&&<Editor initial={editSeed} submit={submit} close={close} mode={modal}/>}
    {modal==='post'&&<ReceiptEditor job={job} plan={r} close={close} commit={j=>{
      put(j);setSample('custom');go('stock');close();say('已登记用料并更新库存')
    }}/>}
    {modal==='undo'&&<Confirm message="撤销本次登记会恢复本单之前的库存，本次实测记录将移除。只应用于纠正记账错误。" text="撤销登记" close={close} confirm={()=>{
      put(undo(job));close();say('已恢复登记前的库存')
    }}/>}
    {modal==='error'&&<Modal title="请复核数据" onClose={close}><Notice type="warn">{err}</Notice></Modal>}
    {modal==='sequences'&&<Sequences close={close}/>}
    {modal.startsWith('preset-')&&<Confirm message="新样例将替换当前订单和台账。要保留现有记录，请先导出完整任务。" close={close}
      confirm={()=>{const k=modal.slice(7) as 'frame'|'exact'|'large';switchJob(freshJob(stockSample(k)),k)}}/>}
    {modal==='files'&&<FilePanel close={close} load={text=>switchJob(readJob(text,o))}
      description={<p>可导入余尺 JSON 或需求表 CSV。需求表按类型、名称或编号、毫米、数量四列填写。类型填零件或余料，每根余料数量填 1。CSV 将沿用当前新料参数并新建台账，请核对规格。</p>}
      choices={[
        {title:'完整任务 · JSON',desc:'含订单、材料参数、登记状态与台账，用于下次继续。',act:()=>saveJSON('余尺-'+o.title,{version:'stock/2',...job})},
        {title:'需求与余料模板 · CSV',desc:'本单所需零件和开单时的库存，适合粘贴或修改。',act:()=>download('余尺-订单模板.csv',orderCSV(o))},
        {title:'逐件切割清单 · CSV',desc:'所属材料、零件净长、切口、每根余段与处理。',act:()=>download('余尺-切割清单.csv',cutCSV(o,r))},
        ...(stock.length?[{title:'当前库存 · CSV',desc:'只含余料，需和零件需求合并后导入。',act:()=>download('余尺-当前库存.csv',inventoryCSV(stock))}]:[]),
        ...(job.ledger.length?[{title:'登记明细 · CSV',desc:'按批次展开出库、尾料和实测值。',act:()=>download('余尺-登记明细.csv',historyCSV(job.ledger))}]:[])
      ]}/>}
    {modal==='help'&&<Help title="余尺 · 一维下料" close={close}>
      <h3>从需求到余料台账</h3>
      <p>为实验室制作铝型材框架、木条展架等单规格任务排料。新建或编辑一批零件，输入可用余料。点零件名称高亮相应位置。切换到方案比较查看采购、损耗和余段。核对清单后登记实长，可把尚未使用和新留用的材料带到下一单。</p>
      <h3>长度怎么算</h3>
      <p>统一使用整数毫米。每根投入长度等于零件净长合计、修边、锯缝和尾长之和。每根修边量包含两端修边及其锯缝。一件默认扣一个锯缝，只有允许利用端面且最后一个零件恰好用完整个剩余长度时，才少计一刀。</p>
      <p>短于留用下限的尾料计入损耗。已存在的短余料仍可作为输入。图中修边合并显示在一侧，颜色分隔仅示意切割关系。图示比例和净长不能替代实际测量，也不输出机床指令。</p>
      <h3>为什么能少开料</h3>
      <p>先用长件优先的首次适配排法得到可行解。再逐件试排，以剩余容量推导新料采购下界，合并对后续分配等价的状态。依次最小化新料根数、不可留用长度、投入根数，此后保留尽可能长的余段。相同规格一单最多 25 行、180 件及 {LIMITS.offcuts} 根库存。</p>
      <p>以上是单笔节料的目标。连续周转也先少买新料，随后优先保留较长的库存，再比较损耗、投入根数和最长余段。对每根期末余料计算 max(0, 余长 − 留用下限) 后相加，包括未开用的库存。此规则无需知道下一单，不能保证整个序列最优。方案比较页可查看两组模拟结果。</p>
      <p>同长件较多时，优先枚举单根可行组合，按库存和剩余需求做动态规划。状态空间或组合检查过大时转入逐件分支搜索，最多 18 万节点。完整求解才标记全目标最优。若提前停止但采购数达到下界，则仅证明采购根数最少。单价按新料整根计，未加入人工或残值。示例是构造数据。</p>
      <h3>库存与参考</h3>
      <p>排料图是计划。台账按实测更新，实测差异不反写计划损耗。点击新建会从空台账开始。余料编号只在当前库存内唯一，历史追踪请同时核对批次。参考 GitHub 上 emadehsan/csp、PackingSolver 与 OR-Tools，求解器独立编写并在浏览器运行。</p>
    </Help>}
    {toast}
  </>
}
render(<App/>,document.getElementById('app')!)
