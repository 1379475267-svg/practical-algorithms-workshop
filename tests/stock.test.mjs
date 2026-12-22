import {test} from 'node:test'
import assert from 'node:assert/strict'
import {audit, optimize, restock, validateOrder, pieceCount} from '../src/stock/engine.ts'
import {stockSample, orderCSV, importOrder, cutCSV, inventoryCSV} from '../src/stock/io.ts'
import {readRows} from '../src/common/csv.ts'
import {tupleCompare} from '../src/common/check.ts'

test('12 件展示架，采购、锯缝、不可留用短段、下次库存各自守恒',()=>{
 const o=stockSample(), r=optimize(o)
 assert.deepEqual(r.best.key,[3,222,5,-364])
 assert.equal(r.proven,true)
 assert.equal(r.greedy.fresh,4);assert.equal(r.noReuse.fresh,4)
 assert.equal(r.best.kept,728)
 assert.equal(r.best.sawLoss,36);assert.equal(r.best.trimLoss,50);assert.equal(r.best.scrap,136)
 assert.equal(r.best.product,10710)
 assert.equal(r.best.length,11660)
 assert.deepEqual(restock(o,r.best,1),[{id:'R01-01',mm:364},{id:'R01-02',mm:364}])
 assert.equal(readRows(cutCSV(o,r.best)).length,1+pieceCount(o))
 assert.equal(readRows(inventoryCSV(restock(o,r.best,1))).length,3)
 assert.deepEqual(importOrder(orderCSV(o),o),{...o,title:'导入的下料单'})
})

test('端面恰好吻合可少占一个锯缝，尾端余量不足一个锯缝时禁止强行拼入',()=>{
 const o=stockSample('exact')
 let s=optimize(o).best
 assert.equal(s.fresh,2);assert.equal(s.cuts,2)
 assert.equal(optimize({...o,flush:false}).best.fresh,3)
 o.parts[1].mm=815
 assert.equal(optimize(o).best.fresh,3)
 o.parts[1].mm=812
 s=optimize(o).best
 assert.equal(s.fresh,2);assert.equal(s.cuts,4)
 assert.equal(optimize({...o,kerf:0}).best.fresh,2)
})

test('超长零件仅能匹配较短余料的精确端面，不能依赖虚构原料',()=>{
 const o={...stockSample('exact'),parts:[{name:'全长',mm:1998,count:1}],offcuts:[{id:'X',mm:1998}]}
 const r=optimize(o)
 assert.equal(r.best.fresh,0);assert.equal(r.best.loss,0)
 assert.equal(r.noReuse,null)
 assert.throws(()=>optimize({...o,offcuts:[]}),/无法/)
 assert.throws(()=>optimize({...o,trim:10}),/无法/)
})

test('达到预算只返回已验证可行解，不冒充最优，余料编号不复用',()=>{
 const o=stockSample();o.offcuts.push({id:'R01-01',mm:155})
 const r=optimize(o,0)
 assert.equal(r.proven,false)
 assert.ok(audit(o,r.best));assert.deepEqual(r.best,r.greedy)
 const x=restock(o,r.best,1)
 assert.equal(x.filter(b=>b.id==='R01-01').length,1)
 assert.equal(new Set(x.map(b=>b.id)).size,x.length)
 const invalid=structuredClone(r.best);invalid.bars[0].tail++
 assert.throws(()=>audit(o,invalid),/守恒/)
})

test('拒绝重复编号、非法数量、异构列和长度越界',()=>{
 const o=stockSample()
 assert.throws(()=>validateOrder({...o,offcuts:[o.offcuts[0],o.offcuts[0]]}),/唯一/)
 assert.throws(()=>validateOrder({...o,parts:[{name:'无',mm:200,count:0}]}),/数量/)
 assert.throws(()=>validateOrder({...o,kerf:-1}),/锯缝/)
 assert.throws(()=>importOrder('类型,名称或编号,毫米,数量\n零件,放样,450.1,2',o),/整数/)
 assert.throws(()=>importOrder('类型,名称或编号,毫米,数量\n余料,001,450,2',o),/单独/)
})

// Independent finite sequence assignment, deliberately without memoisation or lower bounds.
function brute(o){
 const lengths=o.parts.flatMap(p=>Array(p.count).fill(p.mm))
 const bars=o.offcuts.map(b=>({size:b.mm,values:[],old:true}))
 let key=null
 function go(i){
   if(i===lengths.length){
     let fresh=0,loss=0,n=0,longest=0,excess=0
     for(const b of bars){
       if(!b.values.length){longest=Math.max(longest,b.size);excess+=Math.max(0,b.size-o.keep);continue}
       n++
       if(!b.old) fresh++
       const len=b.values.reduce((a,x)=>a+x,0)
       const cap=b.size-o.trim
       let cuts=b.values.length
       if(o.flush && len+o.kerf*(cuts-1)===cap) cuts--
       const tail=cap-len-o.kerf*cuts
       if(tail<0)return
       if(tail>=o.keep) longest=Math.max(longest,tail)
       excess+=Math.max(0,tail-o.keep)
       loss+=o.trim+o.kerf*cuts+(tail<o.keep?tail:0)
     }
     const candidate=[fresh,...(o.turnover?[excess?-excess:0]:[]),loss,n,-longest]
     if(key===null||tupleCompare(candidate,key)<0)key=candidate
     return
   }
   for(const b of bars){
     if(b.values.reduce((a,x)=>a+x,0)+lengths[i]>b.size)continue
     b.values.push(lengths[i]);go(i+1);b.values.pop()
   }
   bars.push({size:o.raw,values:[lengths[i]],old:false});go(i+1);bars.pop()
 }
 go(0);return key
}
test('随机小单分别穷举复核四级目标和采购下界',()=>{
 let state=1949
 const random=n=>Math.floor((state=Math.imul(state,1664525)+1013904223>>>0)*n/4294967296)
 for(let trial=0;trial<160;trial++){
   const o={...stockSample(),raw:100,trim:random(5),kerf:random(6),keep:10+random(35),flush:Boolean(random(2)),
     parts:Array.from({length:2+random(5)},(_,i)=>({name:'P'+i,mm:5+random(85),count:1})),
     offcuts:Array.from({length:random(3)},(_,i)=>({id:'S'+i,mm:2+random(98)}))}
   const r=optimize(o)
   assert.ok(r.proven)
   assert.deepEqual(r.best.key,brute(o),JSON.stringify(o))
   const branch=optimize(o,180000,false)
   assert.equal(branch.proven,true)
   assert.deepEqual(branch.best.key,r.best.key)
   assert.ok(r.bound<=r.best.fresh)
   const option={...o,turnover:true}
   const alternate=optimize(option).best
   assert.deepEqual(alternate.key,brute(option),'周转 '+JSON.stringify(option))
   assert.deepEqual(alternate.key,optimize(option,180000,false).best.key)
   assert.equal(alternate.fresh,r.best.fresh)
 }
})
