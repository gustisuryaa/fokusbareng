// Run only through scripts/e2e-lokal.sh --rekam. No registration screens in the footage.
const { chromium } = require('playwright-core')
const { randomBytes } = require('node:crypto')
const { mkdirSync, writeFileSync } = require('node:fs')
const { setTimeout: wait } = require('node:timers/promises')
const assert = require('node:assert/strict')
const base = process.argv[2]
const project = process.env.COMPOSE_PROJECT_NAME
assert.match(project || '', /^fbe2e-[a-f0-9]{16}$/)
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
const dir = 'test-results/video-expo/' + project
mkdirSync(dir, {recursive:true})
const click = (page, name) => page.getByRole('button',{name,exact:true}).click()
const duelOnly = process.env.REKAM_DUEL === '1'
const pages = []
const both = fn => Promise.all(pages.map(fn))
const events = []
let start
function cue(label){
  const t = Math.round(performance.now()-start)
  console.log(label, t+' ms')
  events.push({ms:t,label})
  writeFileSync(dir+'/waktu.json', JSON.stringify(events,null,2))
}
const capture = require('./expo-capture.cjs')
async function register(browser,i){
  const opts = i===1 ? {viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}
                 : {viewport:{width:1536,height:864},deviceScaleFactor:1.25}
  const ctx = await browser.newContext(opts)
  // Apply recording masks before the first paint, including after full navigations.
  await ctx.addInitScript(()=>{
    const observer=new MutationObserver(()=>{
      if(!document.head)return
      observer.disconnect()
      const mask=document.createElement('style')
      mask.textContent='.invite-link__url,[data-room-pin],.lobby__chip,.lobby__panel-top p,.lobby--pin h1,.arena__chip,.result__chip {visibility:hidden!important} .lobby--pin input {color:transparent!important;-webkit-text-security:disc!important;-webkit-text-fill-color:#f5b700!important;caret-color:transparent!important}'
      document.head.append(mask)
    })
    observer.observe(document,{childList:true,subtree:true})
  })
  const p = await ctx.newPage()
  p.on('crash',()=>console.error('Tab crash',i))
  p.on('close',()=>console.log('Tab ditutup',i))
  await p.route('**/*', route => {
    const url=new URL(route.request().url())
    return url.origin===base || ['data:','blob:'].includes(url.protocol) ? route.continue() : route.abort()
  })
  p.setDefaultTimeout(15000)
  await p.goto(base+'/daftar')
  await p.getByPlaceholder('Nama tampilan kamu').fill(['Naufal','Gusti','Dzaikra'][i])
  await p.getByPlaceholder('nama@email.com').fill('expo-'+randomBytes(10).toString('hex')+'@example.com')
  await p.getByPlaceholder('Kata sandi',{exact:true}).fill(randomBytes(24).toString('hex'))
  await p.locator('button[type=submit].auth__submit').click()
  await p.locator('.dashboard__body[aria-busy="false"]').waitFor()
  return p
}
async function run(browser,guest){
  if(process.env.EXPO_FPS==='30' && !duelOnly){
    start=performance.now()
    await mandiri(browser)
  }
  pages.push(...await Promise.all([register(browser,0),register(guest,1)]))
  const [a,b]=pages
  await a.goto(base+'/dasbor?mode=demo')
  await a.locator('.dashboard__body[aria-busy="false"]').waitFor()
  await both(p=>p.evaluate(()=>document.fonts.ready.then(()=>true)))
  start=performance.now()
  if(process.env.EXPO_FPS==='30' && !duelOnly){
    await duel(a,b)
    cue('Selesai')
    console.log('Rekaman tersedia di '+dir)
    return
  }
  const outcomes=await Promise.allSettled(duelOnly ? [duel(a,b)] : [duel(a,b),mandiri(browser)])
  const failed=outcomes.filter(r=>r.status==='rejected')
  if(failed.length)throw failed[0].reason
  cue('Selesai')
  if(duelOnly && process.env.EXPO_RUN_FILE)writeFileSync(process.env.EXPO_RUN_FILE,project)
  console.log('Rekaman tersedia di '+dir)
}
async function duel(a,b){
  const stops=[]
  try{
    stops.push(await capture(a,dir+'/01-Duel-Laptop',1920,1080))
    stops.push(await capture(b,dir+'/02-Duel-Mobile',780,1688))
    cue('Dasbor')
    await wait(2700)
    await click(a,'Buat room')
    const secret=a.locator('[data-room-pin]')
    await secret.waitFor({state:'attached'})
    const pin=(await secret.textContent()).trim()
    assert(/^\d{6}$/.test(pin))
    assert(new URL(a.url()).origin===base && new URL(a.url()).pathname.startsWith('/room/'))
    assert(await secret.isHidden())
    cue('Lobi')
    await wait(3200)
    await b.goto(base+new URL(a.url()).pathname)
    const field=b.getByLabel('PIN room')
    await field.waitFor()
    assert(await field.evaluate(el=>getComputedStyle(el).webkitTextSecurity==='disc'))
    await wait(1400)
    await field.pressSequentially(pin,{delay:250})
    await wait(900)
    await click(b,'Gabung room')
    await b.getByRole('button',{name:/Notes untuk lawan/}).waitFor()
    cue('Notes')
    await wait(1800)
    const notes=a.locator('#notes-inline')
    await notes.pressSequentially('Jelaskan satu soal ke teman.',{delay:90})
    await notes.blur()
    await a.locator('#notes-inline-meta').getByText('Tersimpan',{exact:true}).waitFor()
    await b.getByRole('button',{name:/Notes untuk lawan/}).tap()
    await b.locator('#notes-sheet').pressSequentially('Buat rangkuman tiga kalimat.',{delay:90})
    await wait(900)
    await click(b,'Simpan Notes')
    await wait(2300)
    await click(a,'Mulai Adu Fokus')
    await both(p=>p.getByText('Siap fokus 3 menit?',{exact:true}).waitFor())
    await wait(2200)
    await click(a,'Aku siap')
    await wait(950)
    await click(b,'Aku siap')
    await both(p=>p.locator('.timer-ring [role=timer]').waitFor())
    cue('Arena')
    const deadline=Date.now()+215000
    const counts=await both(async(p,i)=>{
      let count=0
      while(Date.now()<deadline){
        for(const stop of stops)stop.check()
        if(await p.locator('#result-title').isVisible())break
        const btn=p.locator('.checkin__action:visible')
        if(await btn.isVisible()){
          assert.equal((await btn.innerText()).trim(),'Masih fokus')
          cue('Check-In '+(count+1)+(i?' HP':' laptop'))
          await wait(i?4700:3100)
          await btn.click()
          await btn.waitFor({state:'hidden'})
          count++
        }
        await wait(250)
      }
      assert.equal((await p.locator('#result-title').innerText()).trim(),'Seri')
      return count
    })
    assert(counts[0]>0 && counts[0]===counts[1])
    cue('Seri setelah '+counts[0]+' Check-In')
    await wait(7200)
  }finally{const results=await Promise.allSettled(stops.map(stop=>stop()))
    for(const r of results)if(r.status==='rejected')throw r.reason}
}
async function mandiri(browser){
  await wait(3000)
  const a=await register(browser,2)
  await a.goto(base+'/dasbor')
  await a.locator('.dashboard__body[aria-busy="false"]').waitFor()
  const stop=await capture(a,dir+'/03-Mandiri',1920,1080)
  try{
    cue('Mulai klip Mandiri')
    await wait(1800)
    await a.locator('a[href="/mandiri"]:visible').first().click()
    await a.locator('#technique-title').waitFor()
    await wait(4000)
    for(const name of [/Fokus panjang/i,/Satu blok/i,/Pomodoro/i]){
      await a.getByRole('radio',{name}).click()
      await wait(2700)
    }
    const toggle=a.getByRole('switch',{name:/Check-In acak/i})
    await toggle.click()
    await wait(2300)
    if(await toggle.getAttribute('aria-checked')!=='true')await toggle.click()
    await wait(2500)
    await click(a,'Mulai sesi')
    await a.locator('.session__end').waitFor()
    cue('Pomodoro')
    await wait(12500)
  }finally{await stop()}
  if(process.env.EXPO_FPS==='30'){
    cue('Klip Mandiri tersimpan')
    await a.context().close()
    return
  }
  await a.locator('.session__end').click()
  await a.getByRole('alertdialog').getByRole('button',{name:'Akhiri sesi'}).click()
  // Klip di bawah satu menit kembali ke Mandiri tanpa riwayat.  await a.waitForURL(base + '/mandiri')
  cue('Mandiri selesai')
  await a.context().close()
}
async function main(){
  const browsers=[]
  try{
    for(const x of [0,490]){
      const browser=await chromium.launch({channel:'chrome',headless:false,chromiumSandbox:true,
        args:['--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--disable-renderer-backgrounding','--window-position='+x+',40','--window-size=1080,820']})
      browsers.push(browser)
      browser.on('disconnected',()=>console.log('Chrome terputus',x,Math.round(process.uptime())))
    }
    await run(...browsers)
  }finally{await Promise.allSettled(browsers.map(b=>b.close()))}
}
main().catch(e=>{console.error('Rekaman terhenti:',e.name,e.message.split('\n')[0].replace(/\d{6,}/g,'***').replace(/\/room\/[^ ]+/g,'/room/***'),e.stack?.split('\n').find(l=>l.includes('rekam-expo.cjs:')));process.exitCode=1})
