// QuickTime Motion JPEG. Keep actual capture times, including pauses between UI updates.
const fs = require('node:fs')
const concat = (...xs) => Buffer.concat(xs.map(x => typeof x === 'string' ? Buffer.from(x) : x))
const zero = n => Buffer.alloc(n)
const u32 = (...xs) => {const b=zero(xs.length*4); xs.forEach((x,i)=>b.writeUInt32BE(x,4*i));return b}
const u16 = (...xs) => {const b=zero(xs.length*2); xs.forEach((x,i)=>b.writeUInt16BE(x,2*i));return b}
const atom = (type,...parts) => {const b=concat(...parts);return concat(u32(b.length+8),type,b)}
const matrix = u32(65536,0,0,0,65536,0,0,0,1073741824)
module.exports = function movie(file,w,h){
  const fd=fs.openSync(file,'wx')
  let offset=0
  function write(b){let i=0;while(i<b.length)i+=fs.writeSync(fd,b,i,b.length-i);offset+=b.length}
  write(atom('ftyp','qt  ',u32(0),'qt  '))
  const start=offset
  write(atom('mdat'))
  const sizes=[],times=[],positions=[]
  return {
    frame(jpg,ms){
      if(offset+jpg.length>=0xffffffff)throw Error('Batas MOV 4 GB')
      times.push(times.length?Math.max(times.at(-1)+1,Math.round(ms)):0)
      sizes.push(jpg.length);positions.push(offset);write(jpg)
    },
    finish(ms){
      if(!times.length){fs.closeSync(fd);fs.unlinkSync(file);throw Error('Tidak ada frame')}
      const n=times.length,d=Math.max(times.at(-1)+1,Math.round(ms))
      fs.writeSync(fd,u32(offset-start),0,4,start)
      const mvhd=atom('mvhd',u32(0,0,0,1000,d,65536),u16(256),zero(10),matrix,zero(24),u32(2))
      const tkhd=atom('tkhd',u32(7,0,0,1,0,d),zero(16),matrix,u32(w*65536,h*65536))
      const mdhd=atom('mdhd',u32(0,0,0,1000,d,0))
      const handler=(type,sub)=>atom('hdlr',u32(0),type,sub,zero(13))
      const dinf=atom('dinf',atom('dref',u32(0,1),atom('alis',u32(1))))
      const jpeg=atom('jpeg',zero(6),u16(1),zero(16),u16(w,h),u32(72*65536,72*65536,0),u16(1),zero(32),u16(24,65535))
      const stbl=atom('stbl',atom('stsd',u32(0,1),jpeg),
        atom('stts',u32(0,n),...times.map((t,i)=>u32(1,(times[i+1]??d)-t))),
        atom('stsc',u32(0,1,1,1,1)),atom('stsz',u32(0,0,n,...sizes)),atom('stco',u32(0,n,...positions)))
      const minf=atom('minf',atom('vmhd',u32(1),zero(8)),handler('dhlr','alis'),dinf,stbl)
      write(atom('moov',mvhd,atom('trak',tkhd,atom('mdia',mdhd,handler('mhlr','vide'),minf))))
      fs.closeSync(fd)
    }
  }
}
