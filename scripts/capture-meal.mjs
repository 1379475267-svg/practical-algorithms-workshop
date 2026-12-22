/** Offline demonstration made from actual Chrome states. An amber focus outline and captions are presentation aids. */
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import assert from 'node:assert/strict'
import {openBrowser,pageURL} from './browser.mjs'
const dir='tmp/meal-reel', dest='output/饭量簿-离线演示.mp4'
for(const d of [dir,'output'])mkdirSync(d,{recursive:true})
const browser=await openBrowser(), errors=[],frames=[]
const fmt=x=>'0:'+String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0')+'.00'
let page,context,time=0
const btn=name=>page.getByRole('button',{name,exact:true}).first()
const field=name=>page.getByLabel(name,{exact:true}).first()
const click=name=>btn(name).click()
async function start(){
  if(context)await context.close()
  context=await browser.newContext({viewport:{width:1600,height:800},acceptDownloads:true,offline:true,locale:'zh-CN'})
  page=await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.goto(pageURL('meal'))
  await page.locator('.meal-hero').waitFor()
}
async function shot(sec,part,caption,focus,required){
  if(required)assert.ok((await page.locator('body').innerText()).includes(required),required)
  await page.locator('.toast').waitFor({state:'hidden'})
  if(focus){
    await focus.scrollIntoViewIfNeeded()
    await focus.evaluate(e=>e.setAttribute('data-guided-focus','yes'))
  }
  const file=String(frames.length+1).padStart(2,'0')+'.png'
  await page.screenshot({path:dir+'/'+file,animations:'disabled',caret:'hide',
    style:'[data-guided-focus]{outline:4px solid #e79726!important;outline-offset:2px!important}'})
  frames.push({file,start:time,sec,part,caption})
  time+=sec
  if(focus)await focus.evaluate(e=>e.removeAttribute('data-guided-focus'))
  console.log(file,part,caption)
}
try{
 await start()
 await shot(6,'01   窗口演练','模拟午餐预报 480 份。建议首批 455 份，预留 10 份。',page.locator('.meal-big'),'465')
 await click('保供 3∶1')
 await shot(4,'02   调整代价','将少备一份的代价调为多备的 3 倍，点击重新测算。',btn('重新测算'),'尚未应用')
 await click('重新测算')
 assert.equal(await page.getByText('尚未应用',{exact:true}).count(),0)
 await shot(5,'03   检查变化','保供策略建议 480 份。回到均衡策略，继续核对计划。',page.locator('.meal-big'),'建议 480 份')
 await click('均衡 1∶1');await click('重新测算')
 await shot(4,'04   留存入口','应用参数后，仍能打开餐前留存对照。',btn('餐前留存对照'),'465')
 await click('餐前留存对照');await field('原人工计划量').fill('492')
 await shot(6,'05   留存计划','演练填入人工计划 492 份。模拟记录绝不计入本地同期汇总。',btn('留存本日计划'),null)
 await click('留存本日计划')
 await shot(5,'06   保存任务','保存含历史样本和参数的完整 JSON，然后关闭页面。',btn('保存完整文件'),'待填实到')
 const [f]=await Promise.all([page.waitForEvent('download'),click('保存完整文件')])
 const file=path.resolve(dir,'practice.json')
 await f.saveAs(file)
 assert.equal(JSON.parse(readFileSync(file)).trials[0].model,465)
 await start()
 await click('文件')
 await shot(4,'07   重开文件','在新的浏览器会话中导入刚才的 JSON。',null,'完整备餐任务')
 await page.locator('input[type=file]').setInputFiles(file)
 await page.locator('dialog').waitFor({state:'detached'})
 await click('就餐记录');await click('补录实到');await field('记录实到').fill('468')
 await shot(4,'08   餐后登记','演练实到 468 份。如已售罄，应单列状态。',field('记录实到'),'保存记录')
 await click('保存记录')
 await shot(6,'09   逐日核对','人工偏差 24 份，程序偏差 3 份。这是合成演练，未做校内试点。',page.locator('.trials tbody tr').first(),'暂无可计入')
 await click('公开实验')
 const wait=n=>page.getByText(n,{exact:true}).first().waitFor({timeout:20000})
 await wait('243,796')
 await click('本机重新计算');await wait('243,796')
 await shot(8,'10   南特公开记录','11,629 个站点日。当天平均偏差由 21.97 降至 20.96 份，多备却有增加。',page.locator('.evaluation-table tbody tr').first(),'183,666')
 await field('决策时点').selectOption('2');await wait('252,216')
 await shot(7,'11   提前决策','提前 21 天，偏差合计 252,216 份，略高于等权情景的 251,897 份。',field('决策时点'),'251,897')
 await field('站点排序').selectOption('lose')
 await btn('复核 705').evaluate(el=>el.scrollIntoView({block:'center'}))
 await shot(5,'12   查看退步','提前 21 天时，39 组改善，47 组退步，1 组持平。核对编号 705。',btn('复核 705'),'47 组更高')
 await click('复核 705');await click('最大退步日')
 await shot(4,'13   按日复查','只使用决策日之前的实到记录，先看建议，再查看答案。',btn('查看当天实到与偏差'),'逐日明细')
 await click('查看当天实到与偏差')
 await shot(6,'14   查看实到','这天的建议偏差更大。单日例子要与全部日期和站点一起读。',null,'本日实际就餐')
 await click('完成核对');await click('跨年复核')
 const less=page.getByText('上升 16.72%',{exact:true}).first()
 await less.evaluate(e=>e.scrollIntoView({block:'center'}))
 await shot(8,'15   验证边界','2022 年至 5 月 24 日，提前 21 天偏差反升 16.72%。须再做本地验证。',less,'上升 16.72%')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
const pre=`[Script Info]
ScriptType: v4.00+
PlayResX: 1600
PlayResY: 900
WrapStyle: 2
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Part,Microsoft YaHei,28,&H0092D4FA,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,4,0,0,0,1
Style: Text,Microsoft YaHei,30,&H00F2F9F5,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,4,0,0,0,1
[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
`
const event=(f,style,x,text)=>'Dialogue: 0,'+fmt(f.start)+','+fmt(f.start+f.sec)+','+style+',,0,0,0,,{\\pos('+x+',850)}'+text+'\n'
writeFileSync(dir+'/text.ass',pre+frames.map(f=>event(f,'Part',48,f.part)+event(f,'Text',322,f.caption)).join(''))
writeFileSync(dir+'/cuts.txt',frames.map(f=>'file '+f.file+'\nduration '+f.sec+'\n').join('')+'file '+frames.at(-1).file+'\n')
const ff=spawnSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',dir+'/cuts.txt','-vf','fps=24,pad=1600:900:0:0:color=0x12352d,ass='+dir+'/text.ass','-t',String(time),'-c:v','libx264','-threads','5','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','-an',dest],{encoding:'utf8'})
if(ff.status!==0)throw Error(ff.stderr||String(ff.error))
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const check=spawnSync('ffprobe',['-v','error','-show_entries','stream=width,height,codec_name,nb_frames,duration','-of','json',dest],{encoding:'utf8'})
const stream=JSON.parse(check.stdout).streams[0]
assert.equal(Number(stream.nb_frames),time*24)
writeFileSync('evidence/meal-demo.json',JSON.stringify({duration:time,stream,offline:true,browser:browser.version(),errors,video:hash(dest),html:hash('dist/饭量簿.html'),frames},null,2)+'\n')
console.log(dest,stream)
