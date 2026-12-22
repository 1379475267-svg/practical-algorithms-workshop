import {test} from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {readRows,csvText} from '../src/common/csv.ts'
import {readPlan,table,initialSession} from '../src/access/io.ts'
import {school} from '../src/access/examples.ts'
import {seriesFromCSV} from '../src/meal/io.ts'
import {fromCSV} from '../src/route/io.ts'
import {listsFromCSV} from '../src/stock/io.ts'

test('Excel TSV 末行空白一列或多列，含或不含 BOM、CRLF、LF',()=>{
 for(const bom of ['','\ufeff'])for(const nl of ['\r\n','\n','\r'])for(const end of ['',nl,nl+nl]){
   const h=bom+'品名\t数量\t备注'+nl
   assert.deepEqual(readRows(h+'木条\t2\t'+end),[['品名','数量','备注'],['木条','2','']])
   assert.deepEqual(readRows(h+'铝管\t\t'+end),[['品名','数量','备注'],['铝管','','']])
 }
})
test('首列空、引号内制表符和换行均保留，空白表、错引号和超限表可辨认',()=>{
 assert.deepEqual(readRows('\ufeff\t名称\t备注\r\n\t"含,逗号\t与引号"""\t\r\n'),[['','名称','备注'],['','含,逗号\t与引号"','']])
 assert.deepEqual(readRows('名称\t说明\t数量\r\n铝管\t"第一行\r\n第二行"\t'),[['名称','说明','数量'],['铝管','第一行\r\n第二行','']])
 assert.deepEqual(readRows('a;b;c\r\n1;2;'),[['a','b','c'],['1','2','']])
 assert.deepEqual(readRows(csvText([['a','b','c'],[1,2,null]])),[['a','b','c'],['1','2','']])
 assert.throws(()=>readRows('\ufeff\t\t\r\n'),/为空/)
 assert.throws(()=>readRows('名称\t数量\t说明\n木条\t"2\t'),/无法解析/)
 assert.throws(()=>readRows('a\tb\n1\t\n2\t',1),/最多/)
})
test('连步现场记录最后三格为空仍可完整复导，真正缺列仍拒绝',()=>{
 const original=initialSession(school)
 const rows=readRows(table(original))
 rows.at(-1)[11]=''
 const tsv=Papa.unparse(rows,{delimiter:'\t',newline:'\r\n'})
 assert.ok(tsv.endsWith('\t\t\t\t'))
 const expected=structuredClone(original)
 expected.campus.needs.at(-1).limit=0
 assert.deepEqual(readPlan(tsv),expected)
 assert.deepEqual(readPlan(tsv+'\r\n'),expected)
 assert.throws(()=>readPlan(tsv.slice(0,-1)),/列数/)
})
test('空白单元格与缺列分开处理，另三项目必填值不会被默认为 0',()=>{
 assert.throws(()=>seriesFromCSV('日期\t预报份数\t实到份数\t状态\r\n2026-12-12\t\t10\t'),/状态/)
 assert.throws(()=>listsFromCSV('类型\t名称或编号\t毫米\t数量\r\n零件\t支脚\t15\t'),/数量/)
 assert.throws(()=>fromCSV('站点\t人数\t最迟分钟\t停靠分钟\t甲\t乙\r\n甲\t0\t\t0\t0\t5\r\n乙\t1\t\t1\t4\t'),/用时/)
})
