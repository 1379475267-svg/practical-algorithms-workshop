import sites from './nantes.json' with {type:'json'}
import source from './nantes-source.json' with {type:'json'}
import {backtest,defaultPolicy,metrics} from './engine.ts'
import type {Series, Policy, Prediction} from './engine.ts'

export const catalogue=sites as {id:string;name:string;days:[string,number,number][]}[]
export const reference=source
export const experiments=[
  {key:'equal',label:'同等权重',penalty:1,surplus:1},
  {key:'supply',label:'优先保供',penalty:3,surplus:1},
  {key:'excess',label:'优先控余',penalty:1,surplus:2}
] as const
export function publicSeries(index:number):Series {
  const site=catalogue[index]
  return {title:'南特 '+site.id+' · '+site.name,days:site.days.map(([date,booked,actual])=>({date,booked,actual,flag:'normal'}))}
}

export function predictSite(i:number,p:Policy){
  return backtest(publicSeries(i).days,p,'2019-01-01','2019-12-31')
}

export function scores(rows:Prediction[],p:Policy){
  const metric=(k:'base'|'qty'|'same'|'mid'|'simple')=>metrics(rows,k,p.penalty,p.surplus)
  return {base:metric('base'),model:metric('qty'),same:metric('same'),median:metric('mid'),simple:metric('simple')}
}
export const difference=(before:number,after:number)=>before ? 100*(before-after)/before : 0
export const fixedPolicy=(i:number):Policy=>({...defaultPolicy(),penalty:experiments[i].penalty,surplus:experiments[i].surplus})
export const timing=[
  {id:'sameDay',label:'供餐当天修正',lead:0,useBooked:true},
  {id:'twoWeeks',label:'提前 14 天',lead:14,useBooked:true},
  {id:'threeWeeks',label:'提前 21 天',lead:21,useBooked:true},
  {id:'blind',label:'提前 21 天，无预报',lead:21,useBooked:false}
] as const
export function studyPolicy(experiment:number,horizon:number):Policy{
  const {lead,useBooked}=timing[horizon]
  return {...fixedPolicy(experiment),lead,useBooked}
}
export type SiteScore={idx:number;id:string;name:string;n:number;plan:number;base:number;diff:number;over:number;short:number}
export function siteScore(i:number,rows:Prediction[],p:Policy):SiteScore{
  const {model,base}=scores(rows,p)
  return {idx:i,id:catalogue[i].id,name:catalogue[i].name,n:rows.length,plan:model.cost,base:base.cost,
    diff:difference(base.cost,model.cost),over:model.over,short:model.short}
}
