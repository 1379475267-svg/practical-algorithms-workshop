/** Capture the four offline demos in desktop and narrow browser viewports. */
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {openBrowser, pageURL, titles} from './browser.mjs'

const dir = 'docs/gallery'
const markers = {
  meal: ['一食堂', '465', '455'],
  route: ['赶集返村班次', '13.62', '41'],
  stock: ['移动展示架', '10,710', '728'],
  access: ['清禾校园', '77', '12,000']
}
mkdirSync(dir, {recursive:true})
const browser = await openBrowser()
try {
  for (const [key, values] of Object.entries(markers)) {
    const page = await browser.newPage({
      viewport:{width:1440, height:998}, deviceScaleFactor:1,
      locale:'zh-CN', offline:true, reducedMotion:'reduce'
    })
    const errors = []
    page.on('pageerror', e=>errors.push(e.message))
    page.on('request', r=>{if (/^https?:/.test(r.url())) errors.push(r.url())})
    await page.goto(pageURL(key))
    await page.locator('main').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    const body = await page.locator('body').innerText()
    assert.ok((await page.title()).includes(titles[key]))
    for (const value of values) assert.ok(body.includes(value), titles[key]+' '+value)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:dir+'/'+key+'.png',animations:'disabled'})
    await page.setViewportSize({width:428,height:952})
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:dir+'/'+key+'-narrow.png',animations:'disabled'})
    assert.deepEqual(errors, [])
    console.log(titles[key], browser.version(), '1440 × 998 + 428 × 952', values.join(' / '))
    await page.close()
  }
} finally {
  await browser.close()
}
