import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {blank} from '../src/library.js'
import {cuts,startBeat} from '../src/live.js'
import {duration,locate} from '../src/timing.js'
import {soundtrack} from '../src/audio.js'
import {draw,prepare} from '../src/visual.js'
import {frameFormats} from '../src/visual/format.js'
import {plan} from './local-render/index.mjs'

const cfg={bpm:105,music:'synth',format:'kline',header:'测试',footer:'示例'}
const pic={src:'data:image/png;base64,AAAA'}
const base={id:'test',format:'kline',name:'测试',opening:100,geo:'custom',score:{bpm:105,music:'synth'},
  introBeats:13.9853,outroBeats:4,segments:[4,2,2,4].map((beats,i)=>({...blank(false),value:80+i*5,beats}))}
const script={...base,hook:[pic],segments:base.segments.map((e,i)=>({...e,live:{...pic,beats:i===1?6:8}}))}
const sec=b=>b*60/cfg.bpm
test('连续四次插段不加蜡烛，前奏和片尾位置可回跳',()=>{
  assert.equal(script.segments.length,4)
  assert.equal(plan(script,{}).seconds,Math.round(sec(59.9853)*48000)/48000)
  assert.ok(Math.abs(duration(cfg,script)-duration(cfg,base)-sec(30))<1e-10)
  for(const {start,end,index} of cuts(script).reverse()){
    assert.equal(locate(cfg,script,sec(start)-.001).index,index)
    assert.equal(locate(cfg,script,sec(start)+.001).card,'live')
    assert.equal(locate(cfg,script,sec(end)-.001).index,index)
    const next=locate(cfg,script,sec(end)+.001)
    if(index===3)assert.equal(next.card,'outro')
    else {
      assert.equal(next.index,index+1)
      assert.ok(Math.abs(startBeat(script,index+1)-end)<1e-9)
    }
  }
})
test('锁定可用素材类型、前奏长度及总时长',()=>{
  for(const hook of [[],[pic,pic,pic,pic],[{src:'https://example.org'}]])assert.throws(()=>plan({...base,hook},{}))
  for(const bad of [{beats:0},{leadBeats:5},{frames:9},{music:'file:///music'},{caption:'字'.repeat(31)}])
    assert.throws(()=>plan({...base,segments:[{...base.segments[0],live:{...pic,beats:8,...bad}}]},{}))
  assert.throws(()=>plan({...base,segments:Array(31).fill({...blank(false),live:{...pic,beats:32}})},{}),/10 分钟/)
})
let canvas,audio
const native=createRequire(new URL('./local-render/package.json',import.meta.url))
try {canvas=native('@napi-rs/canvas');audio=native('node-web-audio-api')}
catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
test('六画幅首帧有图、第三秒退场、动图可来回定位', {skip:!canvas},async()=>{
  const {Image,Path2D,createCanvas}=canvas
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img})
  const sheet=createCanvas(120,120),ctx=sheet.getContext('2d')
  for(let i=0;i<36;i++){
    ctx.fillStyle='rgb('+i*7+',50,90)'
    ctx.fillRect(i%6*20,Math.floor(i/6)*20,20,20)
  }
  const live={src:sheet.toDataURL('image/png'),frames:36,beats:8}
  const s={...base,hook:[live,live,live],segments:[{...base.segments[0],live}]}
  const plain={...s,hook:undefined}
  await Promise.all([prepare(cfg,s),prepare(cfg,plain)])
  for(const {width,height} of frameFormats){
    const out=createCanvas(Math.round(width/5),Math.round(height/5))
    const frame=(story,t)=>{
      draw(out.getContext('2d'),cfg,story,t)
      return createHash('sha256').update(out.data()).digest('hex')
    }
    assert.notEqual(frame(s,0),frame(plain,0))
    assert.equal(frame(s,3),frame(plain,3))
    const a=sec(cuts(s)[0].start)
    const first=frame(s,a+1)
    assert.notEqual(first,frame(s,a+3))
    assert.equal(first,frame(s,a+1))
  }
})
test('插曲提前进入、短音频回落、原曲恢复和全局静音', {skip:!audio},async()=>{
  globalThis.OfflineAudioContext=audio.OfflineAudioContext
  const wav=Buffer.alloc(44+16000,0)
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
  wav.write('data',36);wav.writeUInt32LE(16000,40);wav.fill(65,44)
  const music='data:audio/wav;base64,'+wav.toString('base64')
  const tuned={...script,segments:script.segments.map(e=>({...e,live:{...e.live,leadBeats:.5,music}}))}
  const slides={...tuned,segments:tuned.segments.map(e=>({...e,live:{...e.live,transition:'slideLeft'}}))}
  const slid=(await soundtrack(cfg,slides)).getChannelData(0)
  const raw=(await soundtrack(cfg,base)).getChannelData(0)
  const data=(await soundtrack(cfg,tuned)).getChannelData(0)
  const frame=b=>Math.round(sec(b)*48000)
  for(const {start,end,source} of cuts(tuned)){
    assert.ok(data[frame(start)-100]>.4)
    assert.ok(slid[frame(start)-100]>.36)
    assert.ok(Math.abs(slid[frame(end)-40])<.0001)
    assert.ok(Math.abs(slid[frame(end)+40])<.0001)
    const back=frame(end)+frame(1),cue=frame(source)+frame(1)
    assert.deepEqual(slid.slice(back,back+400),raw.slice(cue,cue+400))
    assert.ok(data[frame(start)+3000]>.4)
    assert.ok(data.slice(frame(start)+60000,frame(start)+72000).some(v=>v!==0))
    const a=frame(end)+3000,b=frame(source)+3000
    assert.deepEqual(data.slice(a,a+500),raw.slice(b,b+500))
  }
  assert.ok((await soundtrack({...cfg,music:'silent'},tuned)).getChannelData(0).every(v=>v===0))
})

test('原图分镜按拍重绘，倒序跳转回到同一帧', {skip:!canvas},async()=>{
  const {Image,Path2D,createCanvas}=canvas
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img})
  const image=createCanvas(320,470)
  const c=image.getContext('2d')
  c.fillStyle='#488bc0'
  c.fillRect(0,0,320,470)
  c.fillStyle='#fafafa'
  c.fillRect(101,55,67,91)
  const photo={src:image.toDataURL('image/png'),beats:8,lines:['T','ABC','DEF','GHI']}
  const s={...base,segments:['rain','negative','storm','deck'].map((motion,i)=>({...base.segments[i],live:{...photo,motion}}))}
  plan(s,{})
  for(const bad of [{motion:'other'},{motion:'deck',frames:36},{motion:'storm',lines:['one']}]){
    assert.throws(()=>plan({...base,segments:[{...base.segments[0],live:{...photo,...bad}}]},{}))
  }
  await prepare(cfg,s)
  const out=createCanvas(300,452)
  const hash=t=>{
    draw(out.getContext('2d'),cfg,s,t)
    return createHash('sha256').update(out.data()).digest('hex')
  }
  for(const cut of cuts(s).reverse()){
    const start=sec(cut.start),p=hash(start+1)
    assert.notEqual(hash(start+3.8),p)
    assert.equal(hash(start+1),p)
  }
})

test('正文表情按原图帧序播放并支持回跳', {skip:!canvas},async()=>{
  const {Image,Path2D,createCanvas}=canvas
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img})
  const {drawSticker,prepareStickers,validSticker}=await import('../src/visual/stickers.js')
  const page=createCanvas(60,60),brush=page.getContext('2d')
  for(let i=0;i<36;i++){
    brush.fillStyle='rgb('+i*7+',0,0)'
    brush.fillRect(i%6*10,Math.floor(i/6)*10,10,10)
  }
  const sticker={id:'image',motion:'pop',src:page.toDataURL('image/png'),frames:36,beats:2}
  assert.ok(validSticker(sticker))
  assert.ok(!validSticker({...sticker,frames:12}))
  const segment={beats:4,sticker}
  await prepareStickers({segments:[segment]})
  function sample(t){
    const ctx=createCanvas(500,800).getContext('2d')
    drawSticker(ctx,segment,{elapsed:t,index:2,layout:{}},120)
    return ctx.getImageData(204,505,1,1).data[0]
  }
  assert.equal(sample(.75),27*7)
  assert.equal(sample(.25),9*7)
  assert.equal(sample(1),0)
})

test('左侧入画、同侧退出、末拍保持上一根收盘，下一根按时开盘', {skip:!canvas},async()=>{
  const {Image,Path2D,createCanvas}=canvas
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img})
  const card=createCanvas(100,100),brush=card.getContext('2d')
  brush.fillStyle='#e34512'
  brush.fillRect(0,0,100,100)
  const live={src:card.toDataURL('image/png'),transition:'slideLeft',beats:9}
  const s={...base,segments:[{...base.segments[0],live},base.segments[1]]}
  assert.throws(()=>plan({...s,segments:[{...s.segments[0],live:{...live,beats:3}}]},{}))
  await prepare(cfg,s)
  const {start,end}=cuts(s)[0]
  const out=createCanvas(320,320),ctx=out.getContext('2d')
  const frame=b=>{
    draw(ctx,cfg,s,sec(b))
    return Buffer.from(out.data())
  }
  const prior=frame(start)
  // The gold overall timer reaches its exact endpoint on the first cut frame.
  const chart=320*100*4
  assert.deepEqual(prior.subarray(chart),frame(start-.001).subarray(chart))
  const region=(img,left)=>{
    let err=0
    for(let y=70;y<240;y++)for(let x=left;x<left+32;x++){
      const pos=(320*y+x)*4
      err+=Math.abs(prior[pos]-img[pos])
    }
    return err
  }
  for(const beat of [start+.48,end-1.64]){
    const partial=frame(beat)
    assert.ok(region(partial,15)>region(partial,266)+1000)
  }
  assert.deepEqual(frame(end-.99),prior)
  assert.deepEqual(frame(end-.01),prior)
  assert.notEqual(locate(cfg,s,sec(end+.01)).index,0)
  assert.deepEqual(frame(end-.5),prior)
})

test('四格分镜回场完整停两拍，保留下一柱的重音', {skip:!canvas||!audio},async()=>{
  const {Image,Path2D,createCanvas}=canvas
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img,OfflineAudioContext:audio.OfflineAudioContext})
  const sheet=createCanvas(200,300),paint=sheet.getContext('2d')
  for(let j=0;j<4;j++){
    paint.fillStyle=['#fff','#f00','#0f0','#00f'][j]
    paint.fillRect(j%2*100,Math.floor(j/2)*150,100,150)
  }
  const live={src:sheet.toDataURL('image/png'),transition:'slideLeft',holdBeats:2,beats:10,
    downbeat:true,lines:['A','B','C','D'],motion:'farewell'}
  const story=v=>({...base,segments:[{...base.segments[0],live:v},base.segments[1]]})
  const s=story(live)
  for(const bad of [{beats:4},{holdBeats:3},{downbeat:'off'}])
    assert.throws(()=>plan(story({...live,...bad}),{}))
  for(const motion of ['farewell','dig']){
    const job=story({...live,motion})
    plan(job,{})
    await prepare(cfg,job)
    const {start,end}=cuts(job)[0]
    const out=createCanvas(200,300),ctx=out.getContext('2d')
    const frame=b=>{
      draw(ctx,cfg,job,sec(b))
      return createHash('sha256').update(out.data()).digest('hex')
    }
    const prior=frame(start)
    for(const offset of [1.99,1.25,.5,.01])assert.equal(frame(end-offset),prior)
    assert.notEqual(frame(end+.5),prior)
    const shots=[1.7,2.24,4.5,5.8].map(t=>frame(start+t))
    assert.equal(new Set(shots).size,4)
    assert.equal(frame(start+1.7),shots[0])
  }
  const [{end,source}]=cuts(s)
  const samples=b=>Math.round(sec(b)*48000)+2048
  const a=(await soundtrack(cfg,s)).getChannelData(0)
  const b=(await soundtrack(cfg,story(undefined))).getChannelData(0)
  const hit=b.slice(samples(source),samples(source)+800)
  assert.ok(hit.some(v=>v!==0))
  assert.deepEqual(a.slice(samples(end),samples(end)+800),hit)
})

test('抽牌从图底升起，先读完原句，展开时保留行情头部，收牌后停两拍', {skip:!canvas},async()=>{
  const {Image,Path2D,createCanvas}=canvas
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img})
  const card=createCanvas(80,160),brush=card.getContext('2d')
  brush.fillStyle='#772d20'
  brush.fillRect(0,0,80,160)
  const live={src:card.toDataURL('image/png'),motion:'deck',transition:'bottomDeck',
    beats:12,holdBeats:2,lines:['一','二','三','四']}
  const story=edit=>({...base,segments:[{...base.segments[0],live:{...live,...edit}},base.segments[1]]})
  assert.throws(()=>plan(story({motion:'rain'}),{}))
  assert.throws(()=>plan(story({beats:10}),{}))
  const s=story({})
  plan(s,{})
  await prepare(cfg,s)
  const {start}=cuts(s)[0]
  for(const {width,height} of frameFormats){
    const out=createCanvas(Math.round(width/5),Math.round(height/5))
    const frame=b=>{
      draw(out.getContext('2d'),cfg,s,sec(start+b))
      return Buffer.from(out.data())
    }
    const chart=frame(0),single=frame(3.5),fan=frame(7.5)
    const top=img=>img.subarray(0,out.width*4*50)
    assert.deepEqual(frame(1.24),chart)
    assert.notDeepEqual(single,chart)
    assert.notDeepEqual(fan,single)
    assert.deepEqual(top(fan),top(chart))
    assert.deepEqual(frame(10.01),chart)
    assert.deepEqual(frame(11.99),chart)
    assert.deepEqual(frame(7.5),fan)
  }
})
