import type {ComponentChildren, JSX} from 'preact'
import {useEffect, useRef, useState} from 'preact/hooks'
import { ArrowLeft, ArrowRight, BookOpen, Check, CircleCheck, CloudOff, Download, FileUp, Info,
  Printer, TriangleAlert, X, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-preact'
import {errorText} from './check.ts'
import {readFile, exportJSON} from './csv.ts'
import './ui.css'
import './responsive.css'

export type Kind='route'|'stock'|'meal'|'access'
export const brand={
  route:{name:'归线',descriptor:'乡镇预约接驳',mono:'GUILINE'},
  stock:{name:'余尺',descriptor:'型材下料与余料管理',mono:'YUCHI'},
  meal:{name:'饭量簿',descriptor:'食堂备餐助手',mono:'FANLIANG'},
  access:{name:'连步',descriptor:'校园无障碍改造推演',mono:'LIANBU'}
}
export function Logo({kind}:{kind:Kind}){
  return <svg class="logo" viewBox="0 0 44 44" fill="none" aria-hidden="true">
    <rect width="44" height="44" rx={kind==='stock'?9:14} fill="currentColor"/>
    {kind==='route'?<g stroke="white" stroke-width="3.3" stroke-linecap="round">
      <path d="M10 30V17a5 5 0 0 1 5-5h12m7 2v13a5 5 0 0 1-5 5H17"/><path d="M15 25l7-7 6 1" stroke="#a9f5da"/>
      <circle cx="33" cy="12" r="4.7" fill="#aff4d5" stroke="none"/><circle cx="11" cy="32" r="4.7" fill="white" stroke="none"/>
    </g>:kind==='stock'?<g fill="white">
      <path d="M8 10h28l-4 6H8zm0 9h22l-4 6H8zm0 9h16l-4 6H8z"/><path d="M35 20 25 35h10z" fill="#ffd691"/>
    </g>:kind==='access'?<g stroke="white" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 31h9v-9h8v-9h7"/><path d="M11 20l8-8m7 20 8-8" stroke="#d8fa9d"/>
      <circle cx="10" cy="31" r="2.3" fill="white"/><circle cx="34" cy="13" r="2.3" fill="white"/>
    </g>:<g stroke="white" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 22h26a13.2 12 0 0 1-26 0Zm8 13h10"/><path d="M14 17c0-4 5-3 5-7m3 7c1-4 6-3 6-8" stroke="#f8d69d"/>
    </g>}
  </svg>
}

type Tab={id:string;name:string;icon:ComponentChildren}
export function Header({kind,tabs,active,select,openFiles,openHelp}:{kind:Kind;tabs:Tab[];active:string;select:(id:string)=>void;openFiles:()=>void;openHelp:()=>void}){
  const b=brand[kind]
  return <header class="appbar">
    <div class="bar-inner">
      <button class="wordmark" onClick={()=>select(tabs[0].id)} aria-label={b.name+' 首页'}>
        <Logo kind={kind}/><span class="brand-line">{b.name}</span><span class="descriptor">{b.descriptor}</span>
      </button>
      <nav aria-label="主功能">{tabs.map(t=><button key={t.id} aria-current={active===t.id?'page':undefined} onClick={()=>select(t.id)}>{t.icon}{t.name}</button>)}</nav>
      <div class="top-actions"><span class="local"><CloudOff size={15}/>离线运行</span>
        <button class="btn thin" onClick={openFiles}><FileUp/>文件</button>
        <button class="btn thin" onClick={()=>window.print()} title="打印当前页面或保存为 PDF" aria-label="打印当前页"><Printer/><span class="hide-md">打印</span></button>
        <button class="icon-btn" onClick={openHelp} title="操作说明与计算方法" aria-label="使用说明"><BookOpen/></button>
      </div>
    </div>
  </header>
}

export function Footer({children,open}:{children:ComponentChildren;open:()=>void}){
  return <footer class="site-foot"><span>{children}</span><button class="link" onClick={open}>计算方法与数据来源 <ArrowRight/></button></footer>
}

export function Modal({title,onClose,children,wide=false,foot,desc}:{title:string;onClose:()=>void;children:ComponentChildren;wide?:boolean;foot?:ComponentChildren;desc?:string}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    return ()=>{el.close()}
  },[])
  return <dialog class={'modal'+(wide?' wide':'')} aria-label={title} ref={ref}
    onCancel={e=>{e.preventDefault();onClose()}}
    onClick={e=>{if(e.target===ref.current){
      const r=ref.current!.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose()
    }}}>
    <div class="modal-head"><div><h2>{title}</h2>{desc&&<p>{desc}</p>}</div>
      <button class="icon-btn" title="关闭" aria-label="关闭" onClick={onClose}><X/></button></div>
    <div class="modal-body">{children}</div>
    {foot&&<div class="modal-foot">{foot}</div>}
  </dialog>
}

export function Notice({type='info',children}:{type?:'info'|'warn'|'ok';children:ComponentChildren}){
  return <div class={'notice '+type} role={type==='warn'?'alert':undefined}>
    {type==='warn'?<TriangleAlert/>:type==='ok'?<CircleCheck/>:<Info/>}<div>{children}</div>
  </div>
}

export function Metric({title,value,suffix,note,accent=false,negative=false}:{title:string;value:ComponentChildren;suffix?:string;note?:ComponentChildren;accent?:boolean;negative?:boolean}){
  return <div class={'metric'+(accent?' marked':'')+(negative?' negative':'')}><span>{title}</span>
    <div class="figure">{value}{suffix&&<small>{suffix}</small>}</div>
    {note!=null&&<small>{note}</small>}
  </div>
}

export function Toggle({value,onChange,children,disabled=false}:{value:boolean;onChange:(x:boolean)=>void;children:ComponentChildren;disabled?:boolean}){
  return <button class="toggle-label" type="button" disabled={disabled} role="switch" aria-checked={value} onClick={()=>onChange(!value)}>
    <span class="switch"><span/></span>{children}</button>
}
export function Choose<T extends string>({value,options,onChange,label}:{value:T;options:readonly (readonly [T,string])[];onChange:(val:T)=>void;label:string}){
  return <label class="chooser">
    <select aria-label={label} value={value} onChange={e=>onChange(e.currentTarget.value as T)}>
      {options.map(([k,s])=><option key={k} value={k}>{s}</option>)}
    </select><ChevronDown size={15}/></label>
}

export function Stepper({page,pages,onPage}:{page:number;pages:number;onPage:(n:number)=>void}){
  if (pages<=1) return null
  return <div class="pager">
    <button class="icon-btn" onClick={()=>onPage(page-1)} disabled={page===1} aria-label="上一页"><ChevronLeft/></button>
    <span>{page} / {pages}</span>
    <button class="icon-btn" onClick={()=>onPage(page+1)} disabled={page===pages} aria-label="下一页"><ChevronRight/></button>
  </div>
}

export type DownloadChoice={title:string;desc:string;act:()=>void}
export function FilePanel({description,close,load,choices,extra}:{description:ComponentChildren;close:()=>void;load:(text:string)=>void;choices:DownloadChoice[];extra?:ComponentChildren}){
  const [message,setMessage]=useState(''),[reading,setReading]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const [draft,setDraft]=useState('')
  function apply(s:string){
    try{load(s);close()}catch(e){setMessage(errorText(e))}
  }
  async function read(f:File){
    setReading(true)
    try{const s=await readFile(f);apply(s)}
    catch(e){setMessage(errorText(e))}
    finally {setReading(false);if(file.current)file.current.value=''}
  }
  return <Modal title="导入与导出" onClose={close} desc="文件在当前设备上处理。导入会替换当前工作内容，建议先保存完整文件。">
    <div class="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const f=e.dataTransfer?.files[0];if(f&&!reading)void read(f)}}>
      <input type="file" hidden ref={file} accept=".csv,.tsv,.txt,.json" onChange={e=>{const f=e.currentTarget.files?.[0];if(f)void read(f)}}/>
      <button class="btn primary" disabled={reading} onClick={()=>file.current?.click()}><FileUp/>{reading?'正在读取':'选择文件'}</button>
      <p>也可拖入 CSV 或 JSON，最大 2.5 MB</p>
    </div>
    <div class="prose compact">{description}</div>
    <details class="paste"><summary>从表格粘贴数据</summary>
      <textarea rows={5} aria-label="粘贴表格" placeholder="复制含表头的表格，或粘贴 JSON 数据" value={draft} onInput={e=>setDraft(e.currentTarget.value)}/>
      <button class="btn" disabled={!draft.trim()} onClick={()=>apply(draft)}>读取粘贴内容 <ArrowRight/></button>
    </details>
    {message&&<Notice type="warn">{message}</Notice>}
    <h3 class="section-title">导出到本机</h3>
    <div class="export-list">{choices.map(c=><button class="file-row" key={c.title} onClick={()=>{try{c.act()}catch(e){setMessage(errorText(e))}}}>
      <div><b>{c.title}</b><small>{c.desc}</small></div><Download/>
    </button>)}</div>{extra}
  </Modal>
}

export function download(filename:string,content:string){
  const blob=new Blob([content],{type:filename.endsWith('.csv')?'text/csv;charset=utf-8':'application/json;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=filename.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_')
  document.body.appendChild(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),2500)
}
export function saveJSON(name:string,data:unknown){download(name+'.json',exportJSON(data))}

export function DialogButtons({close,confirm,text='应用更改',disabled=false}:{close:()=>void;confirm:()=>void;text?:string;disabled?:boolean}){
  return <><button class="btn" onClick={close}>取消</button>
    <button class="btn primary" disabled={disabled} onClick={confirm}><Check/>{text}</button></>
}

export function Confirm({message,confirm,close,text='确定切换'}:{message:ComponentChildren;confirm:()=>void;close:()=>void;text?:string}){
  return <Modal title="确认操作" onClose={close} foot={<DialogButtons close={close} confirm={confirm} text={text}/>}>
    <div class="prose">{message}</div>
  </Modal>
}

export function BackButton({onClick,text}:{onClick:()=>void;text:string}){
  return <button class="btn" onClick={onClick}><ArrowLeft/>{text}</button>
}

/** Edits remain visible while typing and are validated by the caller on apply. */
type NumberProps={value:number|null;set:(x:number)=>void;label:string;min?:number;max?:number;placeholder?:string;step?:string|number;disabled?:boolean;class?:string}
export function Num({value,set,label,min=0,max=100000,placeholder,step=1,disabled=false,...rest}:NumberProps){
  return <input type="number" {...rest} inputMode={step===1?'numeric':'decimal'} min={min} max={max} step={step}
    aria-label={label} placeholder={placeholder} disabled={disabled}
    value={value===null||Number.isNaN(value)?'':value}
    onInput={e=>set(e.currentTarget.valueAsNumber)} onFocus={e=>e.currentTarget.select()}/>
}
export function Labeled({name,children,hint}:{name:string;children:ComponentChildren;hint?:string}){
  return <label class="field"><span>{name}</span>{children}{hint&&<small>{hint}</small>}</label>
}
export function useToast(){
  const [message,setMessage]=useState('')
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  function say(x:string){
    clearTimeout(timer.current);setMessage(x);timer.current=setTimeout(()=>setMessage(''),3200)
  }
  return {say,toast:message?<div class="toast" role="status"><CircleCheck/>{message}</div>:null}
}

export function Segments<T extends string>({value,items,change,label}:{value:T;items:[T,ComponentChildren][];change:(s:T)=>void;label:string}){
  return <div class="segments" role="group" aria-label={label}>{items.map(([id,name])=><button aria-pressed={value===id} key={id} onClick={()=>change(id)}>{name}</button>)}</div>
}
export function MiniButton({label,children,...props}:{label:string;children:ComponentChildren}&JSX.IntrinsicElements['button']){
  return <button class="icon-btn" title={label} aria-label={label} {...props}>{children}</button>
}
