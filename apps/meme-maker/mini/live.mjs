// Local promotional export only. This script is not bundled in the mini tool.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'

const [first,second,destination] = process.argv.slice(2)
if (!destination) throw new Error('node live.mjs 第一页.png 第二页.png 新目录')
const out = resolve(destination)
const [a,b,icon] = await Promise.all([first,second,fileURLToPath(new URL('mascot.png',import.meta.url))].map(file=>loadImage(file)))
mkdirSync(out)
const W=1080,H=1440, ink='#192018', green='#c1fa57'
const canvas=createCanvas(W,H), ctx=canvas.getContext('2d')
function box(x,y,w,h,r,color,border=0) {
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,r)
  ctx.fillStyle=color
  ctx.fill()
  if(border){ctx.strokeStyle=ink;ctx.lineWidth=border;ctx.stroke()}
}
function label(text,x,y,size,color=ink) {
  ctx.textBaseline='middle'
  ctx.font='bold '+size+'px "PingFang SC", sans-serif'
  ctx.fillStyle=color
  ctx.fillText(text,x,y)
}
function card(img,left) {
  const scale=Math.min(974/img.width,1284/img.height)
  const w=Math.round(img.width*scale),h=Math.round(img.height*scale)
  box(left+44,130,W-72,1292,32,ink)
  box(left+36,120,W-72,1292,32,'#fff',5)
  ctx.drawImage(img,left+Math.round((W-w)/2),Math.round(766-h/2),w,h)
}
function render(t) {
  ctx.fillStyle=green
  ctx.fillRect(0,0,W,H)
  ctx.save()
  box(37,15,88,88,44,ink)
  ctx.clip()
  ctx.drawImage(icon,37,15,88,88)
  ctx.restore()
  ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.stroke()
  label('梗图制作器',145,57,55)
  label('by 白羽朱樱',449,62,32)
  box(855,50,80,18,9,'#ffffffb0')
  box(950,50,80,18,9,'#ffffffb0')
  box(855+Math.round(95*t),50,80,18,9,ink)
  const dx=Math.round(W*t)
  if(dx<W)card(a,-dx)
  if(dx>0)card(b,W-dx)
}
const ease=f=>(1-Math.cos(Math.PI*Math.max(0,Math.min(1,f/10))))/2
async function* frames(){
  const stills=[0,1].map(t=>{render(t);return Buffer.from(canvas.data())})
  render(0)
  writeFileSync(join(out,'cover.png'),canvas.toBuffer('image/png'))
  for(let frame=0;frame<90;frame++){
    const t=ease(frame-30)-ease(frame-75)
    if(t===0||t===1)yield stills[t]
    else {render(t);yield Buffer.from(canvas.data())}
  }
}
const video=spawn('ffmpeg',['-v','error','-f','rawvideo','-pix_fmt','rgba','-s','1080x1440','-r','30','-i','pipe:0','-an','-c:v','libx264','-bf','0','-crf','15','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',join(out,'preview.mp4')],{stdio:['pipe','ignore','inherit']})
const [[code]]=await Promise.all([once(video,'close'),pipeline(frames(),video.stdin)])
if(code!==0)throw new Error('视频编码失败')
execFileSync('swift',['-suppress-warnings',fileURLToPath(new URL('Pair.swift',import.meta.url)),out],{stdio:'inherit'})
execFileSync('zip',['-q','-X','-r','LivePhoto.zip','Live.pvt'],{cwd:out})
