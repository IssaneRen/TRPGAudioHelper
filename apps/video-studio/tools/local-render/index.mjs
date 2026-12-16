import { parseArgs } from 'node:util'
import { constants, accessSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'
import { validate } from '../../src/library.js'
import { playbackConfig } from '../../src/score.js'
import { duration } from '../../src/timing.js'
import { frameSize } from '../../src/visual/format.js'
import { draw, prepare } from '../../src/visual.js'
import { soundtrack } from '../../src/audio.js'

const usage = 'node tools/local-render/index.mjs --input 文件.json [--id 脚本ID] (--output 文件.mp4 | --at 秒 --output 单帧.png | --check) [--aspect classic] [--fps 30] [--size 1080] [--audio 原曲文件 | --presets 音轨目录] [--check] [--replace]'
const string = { type:'string' }
const flag = { type:'boolean' }

export function plan(data, options) {
  const {id, aspect, at, size='1080', fps='30'} = options
  const scripts = data.scripts ?? [data]
  const selected = id ? scripts.find(s=>s.id===id) : scripts.length===1 && scripts[0]
  if (!selected) throw Error('请用 --id 选择配置中的一个脚本')
  const script = {...selected}
  if (script.lock && (aspect || options.audio)) throw Error('锁版脚本不能覆盖画幅或配乐，请先复制脚本')
  if (aspect) script.aspect=aspect
  if (!['540','720','1080'].includes(size) || !['24','30','60'].includes(fps)) throw Error('短边仅支持 540、720、1080，帧率仅支持 24、30、60')
  if (!data.scripts && data.format==='map') throw Error('地图依赖分档，请使用工作室完整配置和 --id')
  const base = data.scripts ? data : {
    name:script.name,format:data.format,header:'人生 K 线图',footer:'涨跌为剧情演绎',tiers:[]
  }
  const config = playbackConfig(base,script)
  if (!config.music || !config.bpm) throw Error('脚本缺少音乐或 BPM，请导出完整配置并用 --id 选择脚本')
  validate({...config,scripts:[script]})
  const {width,height} = frameSize(script,Number(size))
  const seconds = Math.round(duration(config,script)*48000)/48000
  const frames = Math.max(1, Math.round(seconds*fps))
  if (at!==undefined && (!at.trim() || !(Number(at)>=0 && Number(at)<seconds))) throw Error('抽帧时间须在片内')
  const frame = at===undefined ? undefined : Math.min(frames-1,Math.floor(at*fps))
  return {script,config,width,height,fps:Number(fps),frames,seconds,frame}
}

export function localAudio(options,config) {
  if (options.audio && (options.presets || ['tier','synth','silent'].includes(config.music))) {
    throw Error('--audio 只能为单条音乐提供本地源文件，不与 --presets 同用')
  }
  return async id=>{
    if (!options.audio && id.startsWith('data:audio/')) {
      const b=Buffer.from(id.slice(id.indexOf(',')+1),'base64')
      return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
    }
    if (!options.audio && (!options.presets || !/^[a-z]+$/.test(id))) throw Error('请用 --presets 指定本地音乐目录，缺少 '+id+'.mp3')
    const b=readFileSync(options.audio || join(options.presets,id+'.mp3'))
    return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
  }
}

async function mix(job,options) {
  const readAudio=localAudio(options,job.config)
  const {OfflineAudioContext}=await import('node-web-audio-api')
  globalThis.OfflineAudioContext=OfflineAudioContext
  return soundtrack(job.config,job.script,readAudio)
}

// Stream the same 48 kHz stereo samples produced by the workbench, avoiding an extra encoded audio copy.
async function* stereo(audio) {
  const l=audio.getChannelData(0), r=audio.getChannelData(1)
  for(let at=0;at<l.length;at+=16384){
    const n=Math.min(l.length-at,16384)
    const b=Buffer.allocUnsafe(n*8)
    for(let i=0;i<n;i++){
      b.writeFloatLE(l[at+i],i*8)
      b.writeFloatLE(r[at+i],i*8+4)
    }
    yield b
  }
}

async function encode(job,paint,audio,out) {
  const {width,height,fps,frames}=job
  const encoder=spawn('ffmpeg',[
    '-v','error','-nostdin','-f','rawvideo','-pix_fmt','rgba','-video_size',width+'x'+height,
    '-framerate',String(fps),'-i','pipe:0','-f','f32le','-ar','48000','-ac','2','-i','pipe:3',
    '-map','0:v:0','-map','1:a:0','-vf','scale=out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264',
    '-crf','16','-preset','veryfast','-g',String(2*fps),'-c:a','aac','-b:a','160k','-movflags','+faststart',out
  ],{stdio:['pipe','ignore','inherit','pipe']})
  async function* pixels(){
    for(let i=0;i<frames;i++) yield Buffer.from(paint(i).data())
  }
  try {
    const [[code]]=await Promise.all([once(encoder,'close'),pipeline(pixels(),encoder.stdin),pipeline(stereo(audio),encoder.stdio[3])])
    if(code!==0) throw Error('FFmpeg 编码中断')
  } catch (error) {
    encoder.kill()
    throw error
  }
}

async function main(){
  const {values:o}=parseArgs({options:{
    input:string,output:string,id:string,aspect:string,at:string,size:string,fps:string,
    audio:string,presets:string,check:flag,replace:flag,help:flag
  }})
  if (o.help) return console.log(usage)
  if(!o.input || (!o.output && !o.check)) throw Error(usage)
  const job=plan(JSON.parse(readFileSync(o.input,'utf8')),o)
  const {script,config,width,height,fps,frames,seconds,frame}=job
  const still=frame!==undefined
  if(o.output){
    if(extname(o.output).toLowerCase()!==(still?'.png':'.mp4')) throw Error('指定 --at 时输出 .png，整片输出 .mp4')
    if(existsSync(o.output)&&!o.replace) throw Error('目标文件已存在，请更换路径或明确 --replace')
    if(o.audio && resolve(o.output)===resolve(o.audio)) throw Error('不能覆盖音轨源文件')
    accessSync(dirname(o.output),constants.W_OK)
  }
  const {createCanvas,Image,Path2D}=await import('@napi-rs/canvas')
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async image=>image})
  await prepare(config,script)
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d')
  function paint(i){
    draw(ctx,config,script,i/fps,fps)
    return canvas
  }
  let audio
  if(!still){
    const codecs=execFileSync('ffmpeg',['-hide_banner','-encoders'],{encoding:'utf8'})
    if(!/\blibx264\b/.test(codecs)||!/\baac\b/.test(codecs)) throw Error('需安装带 libx264 和 AAC 的 FFmpeg')
    audio=await mix(job,o)
  }
  console.log(JSON.stringify({width,height,fps,frames,seconds,frame}))
  if(o.check) return
  const dir=mkdtempSync(join(dirname(resolve(o.output)),'.render-'))
  try {
    const out=join(dir,still?'frame.png':'movie.mp4')
    if(still) writeFileSync(out,paint(frame).toBuffer('image/png'))
    else await encode(job,paint,audio,out)
    renameSync(out,o.output)
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{
    console.error(error.code==='ERR_MODULE_NOT_FOUND'?'请在工作室执行 npm ci --prefix tools/local-render':error.message)
    process.exitCode=1
  })
}
