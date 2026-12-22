import { chromium } from 'playwright-core'
import {existsSync} from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
export const titles={route:'归线',stock:'余尺',meal:'饭量簿',access:'连步'}
export const pageURL=(name,dir='dist')=>pathToFileURL(path.resolve(dir,(titles[name]||name)+'.html')).href
export async function openBrowser(binary){
  const exe=[binary,process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(s=>s&&existsSync(s))
  return chromium.launch({executablePath:exe,headless:true, args:['--disable-background-networking','--no-first-run']})
}
if(process.argv[1]?.endsWith('browser.mjs')){
 const browser=await openBrowser()
 try {
  const name=process.argv[2]||'route', width=Number(process.argv[3]||1440),height=Number(process.argv[4]||960)
  const page=await browser.newPage({viewport:{width,height},locale:'zh-CN',offline:true})
  page.on('pageerror',e=>console.error(e))
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text())})
  await page.goto(pageURL(name))
  console.log(await page.title(),await page.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight]))
  for(const arg of process.argv.slice(5))await page.getByText(arg,{exact:true}).first().click({timeout:3000})
  await page.screenshot({path:'.qa/'+name+width+'.png',fullPage:true,animations:'disabled'})
 } finally {await browser.close()}
}
