/** Grid-like topology with variable ring chords. All numbers and places are synthetic. */
import {parseCampus} from '../src/access/engine.ts'
export const seed=193061
function makeRng(s) {
 return n=>Math.floor((s=(Math.imul(s,1664525)+1013904223)>>>0)*n/4294967296)
}
export function syntheticCampus(index){
  const rnd=makeRng(seed+index*1129)
  const k=4+index%6,n=9+rnd(7)
  const nodes=Array.from({length:n},(_,j)=>({name:'点位'+(1+j),x:12+24*(j%4),y:15+23*Math.floor(j/4)}))
  const path=[]
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const l=Math.hypot(nodes[i].x-nodes[j].x,nodes[i].y-nodes[j].y)
    path.push({a:i,b:j,metres:Math.round(l*3.1)+rnd(40),noise:l+rnd(20)})
  }
  path.sort((a,b)=>a.noise-b.noise)
  const pool=path.slice(0,n+k+3)
  for(let i=pool.length;i>1;i--){const j=rnd(i);[pool[i-1],pool[j]]=[pool[j],pool[i-1]]}
  const links=pool.map(({a,b,metres},i)=>({
    a,b,metres,note:'路段'+(i+1),state:i<k?'block':i===k?'unknown':i===k+1?'block':'pass',
    checked:i===k?'':i===k+2?'2026-06-05':'2026-12-03',cost:i<k?(3+rnd(22))*500:0
  }))
  const needs=Array.from({length:14+rnd(11)},()=>{
    const from=rnd(n),to=(from+1+rnd(n-1))%n
    return {from,to,trips:1+rnd(35),limit:rnd(5)?(4+rnd(18))*25:0}
  })
  const campus=parseCampus({name:'模拟片区 '+(index+1),asOf:'2026-12-22',days:50,profile:'同一通行条件',nodes,links,needs})
  const budget=Math.floor(links.reduce((v,e)=>v+e.cost,0)*(2+rnd(5))/10/500)*500
  return {campus,budget}
}
