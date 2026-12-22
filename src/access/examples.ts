import type {Campus,Link,Need,Place} from './engine.ts'
import {parseCampus} from './engine.ts'
const point=(name:string,x:number,y:number):Place=>({name,x,y})
const edge=(a:number,b:number,metres:number,note:string,state:Link['state']='pass',cost=0,checked=state==='unknown'?'':'2026-12-17'):Link=>({a,b,metres,state,note,cost,checked})
const demand=(from:number,to:number,trips:number,limit:number):Need=>({from,to,trips,limit})

export const school=parseCampus({
  name:'清禾校园',profile:'假设全程无台阶，沿途坡道和通道可独立使用',asOf:'2026-12-22',days:90,
  nodes:[point('松园宿舍',13,21),point('北广场',33,21),point('连廊',56,21),point('教学楼',85,21),
         point('校南门',13,78),point('食堂',33,78),point('图书馆',56,78),point('体育馆',85,78),
         point('东侧门',85,49),point('竹园宿舍',13,49)],
  links:[edge(0,1,110,'广场北侧步道'),edge(9,0,80,'宿舍区小路'),edge(4,9,100,'南门步道'),edge(4,5,125,'食堂西侧通道'),
         edge(5,6,140,'馆前步道'),edge(7,8,75,'体育馆外廊'),edge(8,3,85,'教学楼东侧通道'),
         edge(1,2,110,'北廊西口高差','block',5000),edge(2,3,140,'教学楼侧门台阶','block',7000),
         edge(6,7,134,'馆外缘石断点','block',4000),edge(9,5,124,'食堂近道门槛','block',3500),
         edge(2,8,155,'东廊入口台阶','block',9000),edge(1,5,165,'广场南口施工，需复核','unknown'),
         edge(2,6,135,'中庭连廊，记录已过期','pass',0,'2026-07-01'),edge(6,8,123,'东阶梯，暂无估价','block')],
  needs:[demand(0,3,32,470),demand(9,3,18,540),demand(4,5,12,200),demand(0,6,6,390),demand(5,7,5,320),
         demand(6,3,4,330),demand(9,5,15,250),demand(6,7,6,250)]
} satisfies Campus)
export function minimal():Campus{
  const d=new Date()
  const asOf=new Date(d.getTime()-60000*d.getTimezoneOffset()).toISOString().slice(0,10)
  return {name:'新建片区',profile:'待填写统一通行条件',asOf,days:90,
    nodes:[point('起点',18,50),point('终点',82,50)],
    links:[edge(0,1,100,'待核实路段','unknown')],needs:[demand(0,1,1,0)]}
}
