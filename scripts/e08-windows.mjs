import { sep as pathSeparator } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { inspectTimer } from './e08-geometry.mjs'

const native = process.argv.includes('--native')
const windows = process.platform === 'win32'
const sizes = [[1366,768],[1920,1080]]
const scales = [1,1.25,1.5]
const output = 'test-results/e08-' + Date.now()
// Adaptasi hanya pada build di memori. Template dan CSS Arena berasal dari sumber produksi.
const bundle = await build({
  configFile:false, envFile:false, resolve:{alias:{'@':process.cwd().split(pathSeparator).join('/')+'/src'}}, logLevel:'error',
  plugins:[vue(),{
    name:'arena-fixture', enforce:'pre',
    transform(code, id) {
      if (!id.endsWith('/views/ArenaView.vue')) return
      const imports = code.match(/^import .* from '.*\.vue'$/gm).join('\n')
      return code.replace(/<script setup>[\s\S]*?<\/script>/, `<script setup>
        ${imports}
        const totalMs=900000, remainingMs=Number(document.body.dataset.seconds)*1000
        const battle={startedAt:0}, room={meta:{durationMin:15},battle}
        const id='E08', roomTag=()=>id, uid='A', opponentUid='B', initialOf=v=>v
        const answeredBy=()=>0, getBattleEnd=()=>totalMs, now=totalMs-remainingMs
        const marks=[], trailSummary={text:'0 Check-In dijawab',tone:'muted'}
        const selfOfflineSince=null, selfSecondsLeft=0, opponentOffline=false, opponentSecondsLeft=0
        const endingSoon=false, helper=null, responseSec=20, checkInOpen=false; let exitOpen=false
        const opponentName='Lawan', roomIssue=''
      </script>`)
    }
  }],
  build:{write:false, publicDir:false, assetsInlineLimit:10000000, cssCodeSplit:false,
    rollupOptions:{input:'scripts/e08-entry.mjs',output:{format:'iife'}}}
})
const files = bundle.output
const js = files.find(f=>f.type==='chunk' && f.isEntry).code
const css = files.find(f=>f.fileName.endsWith('.css')).source
if (!css.includes('.timer-ring__track') || !css.includes('data:font/woff2')) throw Error('CSS atau font Arena belum terbundel')
console.log('Build E08 siap · template Arena, TimerRing dan font lokal')
if (process.argv.includes('--check')) process.exit(0)
if (native && !windows) throw Error('--native khusus Windows')
const {chromium} = createRequire(import.meta.url)('playwright-core')
await mkdir(output,{recursive:true})
const results = []
async function measure(page, seconds, label) {
  await page.setContent('<!doctype html><meta charset="utf-8"><style>'+css+'</style><body data-seconds="'+seconds+'"><div id="app"></div></body>')
  await page.addScriptTag({content:js})
  const timer = page.locator('.arena .timer-ring [role=timer]')
  await timer.waitFor({timeout:5000})
  const metrics = await timer.evaluate(async el => {
    await document.fonts.ready
    if (!(await document.fonts.load('600 72px "Plus Jakarta Sans"')).length) throw Error('Font belum siap')
    const track=el.closest('.timer-ring').querySelector('.timer-ring__track')
    const m=track.getScreenCTM()
    const center=new DOMPoint(track.cx.baseVal.value,track.cy.baseVal.value).matrixTransform(m)
    const radius=(track.r.baseVal.value-parseFloat(getComputedStyle(track).strokeWidth)/2)*Math.hypot(m.a,m.b)
    const range=document.createRange()
    range.selectNodeContents(el)
    const box=range.getBoundingClientRect().toJSON()
    let clipped=false
    for(let node=el;node;node=node.parentElement){
      const rect=node.getBoundingClientRect(), style=getComputedStyle(node)
      if(style.overflowX!=='visible' && (box.left<rect.left || box.right>rect.right)) clipped=true
      if(style.overflowY!=='visible' && (box.top<rect.top || box.bottom>rect.bottom)) clipped=true
    }
    return {text:el.textContent,box,lines:range.getClientRects().length,clipped,cx:center.x,cy:center.y,radius,
      width:innerWidth,height:innerHeight,dpr:devicePixelRatio,screen:[screen.width,screen.height]}
  })
  const result=inspectTimer(metrics)
  result.pass &&= metrics.text===label
  return {...metrics,...result}
}
const channels=windows?['chrome','msedge']:['chrome']
for(const channel of channels){
  let browser
  try {
    browser=await chromium.launch({channel,headless:!native,chromiumSandbox:true,args:native?['--start-maximized']:[]})
    for(const [w,h] of native?[[0,0]]:sizes) for(const scale of native?[1]:scales){
      const page=await browser.newPage(native?{viewport:null}:{viewport:{width:Math.round(w/scale),height:Math.round(h/scale)},deviceScaleFactor:scale})
      await page.route('**/*',r=>r.abort())
      for(const [seconds,label] of [[900,'15:00'],[600,'10:00'],[599,'09:59']]){
        const name=[channel,native?'native':w+'x'+h+'-'+scale*100,label.replace(':','')].join('-')
        const m=await measure(page,seconds,label)
        await page.screenshot({path:output+'/'+name+'.png'})
        results.push({name,version:browser.version(),...m})
        console.log(name,m.pass?'OK':'GAGAL',m.gap,'px',m.width+'x'+m.height,'DPR',m.dpr)
      }
      await page.close()
    }
  } catch(error) {
    results.push({channel,pass:false,error:error.message.split('\n')[0]})
    console.error(channel,error.message.split('\n')[0])
  } finally {
    await browser?.close()
    await writeFile(output+'/hasil.json',JSON.stringify({os:process.platform,native,results},null,2))
  }
}
const expected=channels.length*(native?3:18)
const passed=results.filter(r=>r.pass).length
console.log(native?'Windows aktual':'Simulasi viewport',passed+'/'+expected,output)
if (passed!==expected) process.exitCode=1
