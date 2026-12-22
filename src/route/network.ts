import type { Trip } from './engine.ts'

export type Point = [number, number]
/** Fictional, non-geographic road graph in display coordinates. First nodes are service points. */
export const points: Point[] = [
  [114,246], [756,363], [249,105], [362,392], [684,112],
  [215,333], [410,94], [814,219], [585,251],
  [222,237], [268,157], [322,246], [406,157], [411,316],
  [300,343], [570,156], [582,323], [673,221], [743,276], [653,338],
  [338,139], [193,164], [130,341], [449,224]
]
// Junction A, junction B, minutes A→B, minutes B→A, metres. Some legs are asymmetric.
export const roads: number[][] = [
  [0,9,4,4,1480],[9,10,3,4,1050],[10,2,1,1,530],[0,21,4,4,1210],[21,2,3,3,850],
  [9,11,4,3,1090],[10,20,2,2,640],[20,12,2,2,740],[12,6,2,2,690],[20,6,3,3,1060],
  [11,12,4,4,1390],[12,15,3,4,1360],[12,23,3,3,825],[23,13,3,3,940],
  [11,13,4,4,1320],[11,14,3,3,870],[14,13,3,3,1080],[13,3,2,2,880],[14,3,2,2,760],
  [9,5,3,3,940],[5,14,2,2,840],[0,22,3,3,970],[22,5,2,2,950],[5,3,5,5,1610],
  [13,16,4,4,1580],[15,4,3,3,1060],[15,8,3,3,940],[15,17,3,3,1280],
  [8,16,2,2,650],[8,17,3,3,970],[16,19,2,2,800],[19,1,3,3,1040],
  [19,18,3,3,1120],[4,17,3,3,1090],[17,18,2,3,910],[18,1,3,3,930],
  [17,7,4,4,1360],[7,18,3,3,870],[4,7,5,5,1650]
]
export const bridge = (a:number,b:number) => Math.min(a,b)===12 && Math.max(a,b)===15

/** Floyd–Warshall with a distance tie-break. Save real edge paths to draw precisely what was scored. */
export function pathsFor(blocked: boolean) {
  const min = points.map((_,i)=>points.map((_,j)=>i===j ? 0 : Infinity))
  const m = min.map(row=>row.slice())
  const via: number[][][] = points.map((_,i)=>points.map(()=>[i]))
  for (const [a,b,go,back,d] of roads) {
    if (blocked && bridge(a,b)) continue
    min[a][b]=go; min[b][a]=back
    m[a][b]=m[b][a]=d
    via[a][b]=[a,b]; via[b][a]=[b,a]
  }
  for(let k=0;k<points.length;k++) for(let i=0;i<points.length;i++) for(let j=0;j<points.length;j++){
    const t = min[i][k]+min[k][j], dist = m[i][k]+m[k][j]
    if (t < min[i][j] || (t === min[i][j] && dist < m[i][j])) {
      min[i][j]=t; m[i][j]=dist
      via[i][j]=via[i][k].concat(via[k][j].slice(1))
    }
  }
  return {min,m,via}
}

export const graph = [pathsFor(false), pathsFor(true)]
export function sampleTrip(count = 4, blocked = false): Trip {
  const {min,m} = graph[Number(blocked)]
  const part = (a:number[][])=>a.slice(0,count+1).map(r=>r.slice(0,count+1))
  return {
    title: count===4 ? '赶集返村班次' : '傍晚联村接驳',
    start: count===4 ? 11*60+20 : 17*60+10,
    origin:'镇客运站', seats:count===4 ? 4 : 12,
    stops: ['石桥村','竹溪口','新田社','荷塘村','青山院','茶坪口','东场','桂花湾'].slice(0,count).map((name,i)=>({
      name, people: count>4 && [1,4,6].includes(i) ? 2 : 1, dwell:1,
      due: count>4 ? ([null,22,42,32,18,null,35,null][i]) : (i===3 ? 43 : null)
    })),
    minutes:part(min), metres:part(m)
  }
}

/** A geographic sketch can only be used for an exact match to the synthetic network. */
export function graphMode(t: Trip): number {
  const n = t.stops.length
  for(const mode of [0,1]){
    const p = sampleTrip(n,Boolean(mode))
    if(t.minutes.every((row,i)=>row.every((v,j)=>v===p.minutes[i][j])) &&
      t.metres?.every((row,i)=>row.every((v,j)=>v===p.metres![i][j])) &&
      t.origin===p.origin && t.stops.every((s,i)=>s.name===p.stops[i].name)) return mode
  }
  return -1
}
