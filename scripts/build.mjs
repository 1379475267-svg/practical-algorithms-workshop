import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const outputDir=path.join(root,'dist')
mkdirSync(outputDir,{recursive:true})
const read=rel=>readFileSync(path.join(root,rel),'utf8')
const packages=['preact','papaparse','lucide-preact']
const notices=packages.map(pkg=>{
  const meta=JSON.parse(read('node_modules/'+pkg+'/package.json'))
  return pkg+' '+meta.version+'\n'+read('node_modules/'+pkg+'/LICENSE').trim()
}).join('\n\n------------------------------------------\n\n')
writeFileSync(path.join(root,'docs','第三方许可.txt'),notices+'\n')
const entries={
  route:['归线','乡镇预约接驳','#00765b','线'],
  stock:['余尺','型材下料与余料管理','#235ab8','尺'],
  meal:['饭量簿','食堂备餐助手','#35653d','饭'],
  access:['连步','校园无障碍改造推演','#6044af','步']
}
const only=process.argv.slice(2)
for(const [id,[title,subtitle,color,mark]] of Object.entries(entries)){
  if(only.length&&!only.includes(id))continue
  const result=await build({
    absWorkingDir:root,entryPoints:['src/'+id+'/main.tsx'],bundle:true,write:false,outdir:outputDir,
    platform:'browser',target:['chrome104','firefox109','safari16'],format:'iife',minify:true,
    legalComments:'none',charset:'utf8',define:{__THIRD_PARTY__:JSON.stringify(notices)}
  })
  const css=result.outputFiles.find(x=>x.path.endsWith('.css')).text
  const js=result.outputFiles.find(x=>x.path.endsWith('.js')).text.replace(/<\/script/gi,'<\\/script')
  const icon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="'+color+'"/><text x="24" y="34" font-family="sans-serif" text-anchor="middle" font-size="29" fill="white">'+mark+'</text></svg>'
  const html=`<!doctype html>
<html lang="zh-CN" data-app="${id}">
<head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="${color}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">
<title>${title} · ${subtitle}</title><style>${css}</style></head>
<body><div id="app"></div><noscript>请在现代浏览器中启用 JavaScript 后重新打开。</noscript>
<script>${js}</script></body></html>`
  writeFileSync(path.join(outputDir,title+'.html'),html)
  console.log(title,Math.round(Buffer.byteLength(html)/1024)+' KiB')
}
