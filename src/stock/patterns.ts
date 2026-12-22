import type {Order} from './engine.ts'

type Pattern = {counts:number[];code:number;loss:number;retained:number}
type Result = {fresh:number;excess:number;loss:number;bars:number;longest:number;take:Pattern|null;next:Result|null}
type Placement = {oldIndex:number;pieces:number[]}
type Cache = {counts:number[];code:number;load:number;n:number}
const LIMIT = 5_000_000

/** Pattern DP for repeated part lengths. Mixed-radix digit i is the outstanding multiplicity of size i.
 * Inventory is considered in a fixed order. Once it is exhausted, each new bar must include
 * the longest outstanding part. Permuting identical new bars never changes the objective.
 */
export function patternPlan(o:Order,stock:number[],maxStates:number){
  if(maxStates<=0)return null
  const above=(mm:number)=>o.turnover?Math.max(0,mm-o.keep):0
  const suffix=Array(stock.length+1).fill(0)
  for(let i=stock.length-1;i>=0;i--)suffix[i]=suffix[i+1]+above(stock[i])
  const sizes=Array.from(new Set(o.parts.map(p=>p.mm))).sort((a,b)=>b-a)
  const ids=sizes.map(mm=>o.parts.flatMap((p,i)=>p.mm===mm?Array<number>(p.count).fill(i):[]))
  const radix=ids.map(a=>a.length+1)
  const volume=radix.reduce((a,b)=>a*b,1)
  // Larger state spaces switch to the piece-by-piece branch and bound solver.
  if(volume>45000 || volume*(stock.length+1)>220000)return null
  const types:Cache[]=Array.from({length:volume},(_,code)=>{
    let rest=code,n=0,load=0
    const counts=radix.map((k,i)=>{
      const amount=rest%k
      rest=Math.floor(rest/k)
      n+=amount
      load+=amount*(sizes[i]+o.kerf)
      return amount
    })
    return {counts,code,load,n}
  })
  const patterns=new Map<number,Pattern[]>()
  function candidates(mm:number){
    if(patterns.has(mm))return patterns.get(mm)!
    const allowed:Pattern[]=[]
    for(const v of types){
      if(!v.code)continue
      const spare=mm-o.trim-v.load
      const saves=o.flush && spare===-o.kerf
      if(spare<0 && !saves)continue
      const tail=saves?0:spare
      const retained=tail>=o.keep?tail:0
      const loss=o.trim+(v.n-Number(saves))*o.kerf+tail-retained
      allowed.push({code:v.code,counts:v.counts,loss,retained})
    }
    patterns.set(mm,allowed)
    return allowed
  }
  const newPatterns=candidates(o.raw)
  const mandatory=sizes.map((_,i)=>newPatterns.filter(v=>v.counts[i]>0))
  const used=stock.map(candidates)
  const memo=new Map<number,Result|null>()
  let visited=0,checks=0,stopped=false
  function rec(at:number,remaining:number):Result|null {
    if(stopped)return null
    const key=at*volume+remaining
    const cached=memo.get(key)
    if(cached!==undefined)return cached
    if(visited>=maxStates){stopped=true;return null}
    visited++
    if(remaining===0){
      const done={fresh:0,excess:suffix[at],loss:0,bars:0,longest:Math.max(0,...stock.slice(at)),take:null,next:null}
      memo.set(key,done);return done
    }
    const buy=at===stock.length, following=buy?at:at+1
    const {counts}=types[remaining]
    const options=buy?mandatory[counts.findIndex(c=>c>0)]:used[at]
    let best:Result|null=null
    if(!buy){
      const idle=rec(following,remaining)
      if(idle)best={fresh:idle.fresh,excess:idle.excess+above(stock[at]),loss:idle.loss,bars:idle.bars,longest:Math.max(stock[at],idle.longest),take:null,next:idle}
    }
    variants:for(const v of options){
      if(stopped || ++checks>LIMIT){stopped=true;return null}
      for(let i=0;i<counts.length;i++)if(v.counts[i]>counts[i])continue variants
      const next=rec(following,remaining-v.code)
      if(!next)continue
      const fresh=next.fresh+Number(buy)
      const loss=next.loss+v.loss
      const bars=next.bars+1
      const longest=Math.max(next.longest,v.retained)
      const excess=next.excess+above(v.retained)
      if(!best||fresh<best.fresh||fresh===best.fresh&&(excess>best.excess||excess===best.excess&&
        (loss<best.loss||loss===best.loss&&(bars<best.bars||bars===best.bars&&longest>best.longest)))){
        best={fresh,excess,loss,bars,longest,take:v,next}
      }
    }
    memo.set(key,best)
    return best
  }
  const first=rec(0,volume-1)
  if(stopped || !first)return null
  const place:Placement[]=[]
  let cur:Result|null=first
  let at=0
  while(cur){
    if(cur.take){
      const pieces=cur.take.counts.flatMap((n,i)=>ids[i].splice(0,n))
      place.push({oldIndex:at<stock.length?at:-1,pieces})
    }
    cur=cur.next;at++
  }
  return {place,visited,checks}
}
