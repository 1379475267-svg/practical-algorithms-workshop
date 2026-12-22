/** Check an unpacked release before installing any dependencies in it. */
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {openBrowser} from './browser.mjs'
const arg=process.argv[2]
const last=arg?{}:JSON.parse(readFileSync('tmp/last-package.json','utf-8'))
const dir=arg?path.resolve(arg):last.directory
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const report={archive:last.archive,sha256:last.sha256,crc:last.crc,files:last.files_including_manifest,
 verified:last.verified_files,localReferences:last.local_references,noNodeModules:!existsSync(path.join(dir,'node_modules')),browsers:[]}
assert.ok(report.noNodeModules)
const reportPath=process.argv[3]||'tmp/portable-check.json'
mkdirSync(path.dirname(reportPath),{recursive:true})
function save(result){
 report.result=result
 writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n')
}
save('running')
try {
const url=pathToFileURL(path.join(dir,'打开作品集.html')).href
const browsers=[
 ['Chrome',process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'],
 ['Edge',process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']]
for(const [name,binary] of browsers){
 if(!existsSync(binary))continue
 const b=await openBrowser(binary)
 try{
 const ctx=await b.newContext({viewport:{width:1366,height:768},offline:true,locale:'zh-CN',acceptDownloads:true})
 const page=await ctx.newPage()
 page.setDefaultTimeout(7000)
 const entry={browser:name,version:b.version(),checks:[],errors:[],requests:[]}
 report.browsers.push(entry)
 page.on('pageerror',e=>entry.errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')entry.errors.push(e.text().slice(0,150))})
 page.on('request',r=>{if(/^https?:/.test(r.url()))entry.requests.push(r.url())})
 const go=()=>page.goto(url)
 const check=async s=>{
   await page.waitForFunction(value=>document.body.innerText.includes(value),s)
   assert.ok((await page.locator('body').innerText()).includes(s),s)
 }
 const btn=s=>page.getByRole('button',{name:s,exact:true}).first()
 const click=s=>btn(s).click()
 const field=s=>page.getByLabel(s,{exact:true}).first()
 await go()
 for(const w of [320,390,768,1024,1366,1920]){
  await page.setViewportSize({width:w,height:900})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 }
 await page.setViewportSize({width:1366,height:768})
 assert.deepEqual(await page.locator('img').evaluateAll(imgs=>imgs.map(i=>i.naturalWidth)),[1440,1440,1440])
 for(const v of await page.locator('a').evaluateAll(a=>a.map(i=>i.href))){
   assert.ok(v.startsWith('file:')&&existsSync(fileURLToPath(v)),v)
 }
 entry.checks.push('入口图片、六档屏宽及全部相对链接')
 for(const [app,marker] of [['饭量簿','465'],['归线','13.62'],['余尺','10,710'],['连步','77']]){
   await go()
   await page.locator('a[href="dist/'+app+'.html"]').first().click()
   await page.locator('main').waitFor()
   assert.equal(path.basename(fileURLToPath(page.url())),app+'.html')
   await check(marker)
   await click('使用说明')
   await check('计算在本机浏览器内完成')
   await page.getByText('开源组件许可',{exact:true}).click()
   await page.locator('dialog pre').waitFor({state:'visible'})
   assert.equal((await page.locator('dialog pre').innerText()).trim(),readFileSync(path.join(dir,'docs/第三方许可.txt'),'utf8').trim())
   await click('知道了')
   await page.locator('dialog').waitFor({state:'detached'})
   if(app==='饭量簿'){
     await click('保供 3∶1');await click('重新测算');await check('建议 480 份')
     await click('均衡 1∶1');await click('重新测算');await click('餐前留存对照')
     await field('原人工计划量').fill('492');await click('留存本日计划')
     const [download]=await Promise.all([page.waitForEvent('download'),click('保存完整文件')])
     const file=await download.path()
     await page.reload();await click('文件');await page.locator('input[type=file]').setInputFiles(file)
     await page.locator('dialog').waitFor({state:'detached'})
     await click('就餐记录');await click('补录实到');await field('记录实到').fill('468');await click('保存记录')
     await check('暂无可计入');await check('合成演练')
     const cells=await page.locator('.trials tbody tr').first().locator('td').allTextContents()
     assert.deepEqual(cells.slice(2,7),['492','465','468','24','3'])
     entry.checks.push('饭量簿重新测算、留存、重开和餐后偏差')
   }else if(app==='归线'){
     await click('少绕行');await check('多坐 23 分')
     await click('跨月复算')
     await page.locator('dialog').getByText('3.05%',{exact:true}).waitFor({state:'visible'})
     await check('3.05%')
     entry.checks.push('归线四人切换目标及跨月复算')
   }else if(app==='余尺'){
     await field('优化方式').selectOption('turnover');await click('方案比较');await click('连续订单对照')
     await check('1,684');await check('1,749');entry.checks.push('余尺切换到连续周转并核对模拟总表')
   }else{
     await click('比较方案');await check('多满足 29 人次');entry.checks.push('连步演示方案对照')
   }
 }
 entry.checks.push('四个工具的本地计算说明和第三方许可原文')
 await go()
 const [d]=await Promise.all([page.waitForEvent('download'),page.locator('a[download]').click()])
 assert.equal(sha(await d.path()),sha(path.join(dir,'output/docx/项目说明与试点手册.docx')))
 entry.checks.push('入口下载可编辑手册与源文件字节一致')
 await page.locator('a[href$=".mp4"]').click()
 const video=page.locator('video')
 await video.waitFor({state:'attached'})
 await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2)
 const meta=await video.evaluate(el=>({width:el.videoWidth,height:el.videoHeight,seconds:el.duration}))
 assert.equal(meta.width,1600);assert.equal(meta.height,900);assert.ok(Math.abs(meta.seconds-82)<0.05)
 await video.evaluate(e=>{e.pause();e.currentTime=75})
 await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.seeking&&v.currentTime>=75&&v.readyState>=2})
 entry.checks.push('演示片可解码，时长 82 秒，可定位第 75 秒')
 assert.deepEqual(entry.requests,[]);assert.deepEqual(entry.errors,[])
 entry.passed=true
 console.log(name,b.version(),entry.checks.length,'passed')
 }finally{await b.close()}
}
assert.ok(report.browsers.length)
save('passed')
} catch(error) {
 report.failure=String(error).slice(0,400)
 save('failed')
 throw error
}
