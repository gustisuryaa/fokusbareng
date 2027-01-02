const movie = require('./expo-mov.cjs')
const {setTimeout: wait} = require('node:timers/promises')

// Capture the rendered viewport without waiting for navigation or font loading.
module.exports = async function capture(page,file,w,h){
  const session = await page.context().newCDPSession(page)
  let mov
  const epoch = performance.now()
  let active=true, failure, count=0
  async function frame(){
    let timer
    try{
      const shot=session.send('Page.captureScreenshot',{
        format:'jpeg',quality:fps===30?85:90,optimizeForSpeed:fps===30,fromSurface:true,captureBeyondViewport:false
      })
      const {data}=await Promise.race([shot,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('Chrome tidak merespons selama 5 detik')),5000)
      })])
      const jpg=Buffer.from(data,'base64')
      if(jpg.length<4 || jpg.readUInt16BE(0)!==0xffd8 || jpg.readUInt16BE(jpg.length-2)!==0xffd9)
        throw Error('JPEG tidak lengkap')
      return jpg
    }finally{clearTimeout(timer)}
  }
  const fps = process.env.EXPO_FPS === '30' ? 30 : 10
  // One in-flight capture per page. Keep real sample times, even across navigation.
  const interval=1000/fps
  let next=epoch, last=epoch, gap=0
  const loop=(async()=>{
    let retries=0
    try{
      while(active){
        const at=performance.now()
        let jpg
        try{jpg=await frame()}
        catch(e){
          if(!active)break
          if(page.isClosed() || ++retries>3)throw e
          console.warn(file,'ulang tangkapan',retries,e.message.split('\n')[0])
          await wait(150*retries)
          continue
        }
        if(!mov){
          const dimensions=jpegSize(jpg)
          mov=movie(file+'.mov',...dimensions)
          console.log(file,dimensions.join('x'))
        }
        mov.frame(jpg,at-epoch)
        count++
        retries=0
        gap=Math.max(gap,at-last)
        last=at
        next=Math.max(next+interval,performance.now()-interval)
        if(next>performance.now())await wait(next-performance.now())
        if(count%(fps*10)===0)console.log(file,count,'samples',(count*1000/(performance.now()-epoch)).toFixed(2),'fps, max gap',Math.round(gap),'ms')
      }
    }catch(e){failure=Error(file+' frame '+count+' · '+e.message)}
    finally{
      try{mov?.finish(performance.now()-epoch)}catch(e){failure??=e}
      await session.detach().catch(()=>{})
    }
  })()
  function check(){if(failure)throw failure}
  async function stop(){active=false;await loop;check()}
  stop.check=check
  return stop
}

function jpegSize(buf){
  for(let p=2;p+9<buf.length;){
    if(buf[p]!==255 || buf[p+1]===218)break
    if([192,193,194].includes(buf[p+1]))return [buf.readUInt16BE(p+7),buf.readUInt16BE(p+5)]
    p+=2+buf.readUInt16BE(p+2)
  }
  throw Error('Dimensi JPEG tidak ditemukan')
}
