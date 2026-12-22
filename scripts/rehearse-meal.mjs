/** Offline, isolated real-browser rehearsal. No browser profile or external service is used. */
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import assert from 'node:assert/strict'
import {openBrowser,pageURL} from './browser.mjs'
import {readRows} from '../src/common/csv.ts'
import {experiments,timing} from '../src/meal/library.ts'
const audit=JSON.parse(readFileSync('evidence/meal-audit.json','utf8'))
const independent=JSON.parse(readFileSync('evidence/meal-independent.json','utf8'))
assert.equal(independent.primary.daily_predictions,audit.count)
assert.equal(independent.primary.first_differences.length,0)
const dist=process.argv[2]||'dist'
const save=process.argv[3]||'evidence/meal-rehearsal.json'
const report={file:'饭量簿.html',sha256:createHash('sha256').update(readFileSync(path.join(dist,'饭量簿.html'))).digest('hex'),
 offline:true,runs:[]}
const engines=[
 ['Chrome',process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'],
 ['Edge',process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']
]
const out='.qa/rehearse'
mkdirSync(out,{recursive:true})
const fmt=n=>n.toLocaleString('zh-CN')
const key=(h,i)=>h+'-'+i
const expected=(h,i)=>audit.summary.find(x=>x.setting===experiments[i].key&&x.timing===timing[h].id)
const failures=[]
for(const [engine,exe] of engines){
 const entry={engine,checks:[],errors:[],externalRequests:[],runs:[]}
 report.runs.push(entry)
 if(!existsSync(exe)){entry.skipped='Not installed or path unset';continue}
 let browser,ctx,page
 const btn=name=>page.getByRole('button',{name,exact:true}).first()
 const click=async name=>btn(name).click()
 const field=name=>page.getByLabel(name,{exact:true}).first()
 const ok=message=>{entry.checks.push(message);console.log(engine,message)}
 const has=async value=>assert.ok((await page.locator('body').innerText()).includes(value),value)
 const fresh=async(w,h)=>{
   if(ctx)await ctx.close()
   ctx=await browser.newContext({viewport:{width:w,height:h},offline:true,locale:'zh-CN',acceptDownloads:true})
   page=await ctx.newPage()
   page.setDefaultTimeout(8000)
   page.on('pageerror',e=>entry.errors.push(e.message))
   page.on('console',msg=>{if(msg.type()==='error')entry.errors.push(msg.text())})
   page.on('request',r=>{if(/^https?:/.test(r.url()))entry.externalRequests.push(r.url())})
   await page.goto(pageURL('meal',dist))
   await page.locator('main').waitFor()
 }
 const readout=async(h,i,record=true)=>{
   const item=expected(h,i),m=item.stats.model,b=item.stats.base
   const row=page.locator('.evaluation-table tbody tr').first()
   await row.waitFor({timeout:25000})
   const observed=await page.locator('.evaluation-table tbody').evaluate(el=>Array.from(el.rows,r=>Array.from(r.cells,c=>c.innerText)))
   const wanted=[m,b,item.stats.simple,...(item.policy.useBooked?[item.stats.same]:[])]
   assert.equal(observed.length,wanted.length)
   for(const [j,v] of wanted.entries()){
     const fields=[v.mae.toFixed(2)+' 份',(v.bias>=0?'+':'')+v.bias.toFixed(2)+' 份',fmt(v.over),fmt(v.short),(100*v.shortDays/v.n).toFixed(1)+'%',fmt(v.cost)]
     assert.deepEqual(observed[j].slice(1),fields,engine+' '+key(h,i)+' row '+j)
   }
   await has(item.wins+' 组加权损失更低，'+item.losses+' 组更高')
   assert.equal(await field('决策时点').inputValue(),String(h))
   assert.equal(await btn(experiments[i].label).getAttribute('aria-pressed'),'true')
   if(record)entry.runs.push({timing:item.timing,setting:item.setting,rows:observed.length,checkedCells:wanted.length*6,cost:m.cost})
 }
 try{
   browser=await openBrowser(exe)
   entry.version=browser.version()
   await fresh(1366,768)
   await click('餐前留存对照')
   await field('原人工计划量').fill('492')
   await click('留存本日计划')
   const [file]=await Promise.all([page.waitForEvent('download'),click('保存完整文件')])
   const saved=path.resolve(out,engine+'-plan.json')
   await file.saveAs(saved)
   await fresh(1280,800)
   await click('文件');await page.locator('input[type=file]').setInputFiles(saved)
   await page.locator('dialog').waitFor({state:'detached'})
   await click('就餐记录');await click('补录实到')
   await field('记录实到').fill('468')
   await click('保存记录')
   await has('合成演练')
   const [table]=await Promise.all([page.waitForEvent('download'),click('对照明细')])
   const csv=path.resolve(out,engine+'-actual.csv')
   await table.saveAs(csv)
   assert.deepEqual(readRows(readFileSync(csv,'utf8'))[1].slice(14,21),['492','465','正常','468','24','3','否'])
   ok('关闭浏览器上下文，在全新上下文重开文件并完成餐后对照')
   await fresh(1440,900)
   await click('公开实验')
   // Rapid changes while the previous chunked replays have pending work.
   await field('决策时点').selectOption('1')
   await click('优先保供')
   await field('决策时点').selectOption('2')
   await click('优先控余')
   await field('决策时点').selectOption('3')
   await readout(3,2,false)
   ok('短时间连续切换决策时点和权重，最终结果未串组')
   await click('同等权重')
   for(const h of [0,1,2,3]){
     await field('决策时点').selectOption(String(h))
     for(const i of [0,1,2]){
       await click(experiments[i].label)
       await readout(h,i)
     }
   }
   ok('全部 12 组实验与归档逐行逐项一致，包含站点得失计数')
   await click('本机重新计算')
   await readout(3,2,false)
   await field('决策时点').selectOption('0')
   await click('同等权重')
   await readout(0,0,false)
   ok('强制重算和缓存切换后数据一致')
   await page.setViewportSize({width:390,height:844})
   await field('搜索站点').fill('705')
   await click('复核 705')
   await click('最大退步日')
   await click('查看当天实到与偏差')
   await has('本日实际就餐')
   assert.ok(await page.locator('dialog .modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await click('完成核对')
   await click('跨年复核')
   await has('上升 16.72%')
   await click('返回实验')
   ok('窄屏逐日核对、揭晓偏差和查看跨年退步结果')
   assert.deepEqual(entry.errors,[])
   assert.deepEqual(entry.externalRequests,[])
   entry.passed=true
 }catch(e){
   entry.passed=false
   failures.push(engine)
   entry.failure=e.message
   console.error(e.stack)
   await page?.screenshot({path:out+'/'+engine+'-failure.png'}).catch(()=>{})
 }finally{
   await browser?.close()
 }
}
writeFileSync(save,JSON.stringify(report,null,2)+'\n')
if(failures.length||!report.runs.some(x=>x.passed))process.exitCode=1
