import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {draw,prepare} from '../src/visual.js'
import {frameFormats} from '../src/visual/format.js'
import {blank,validate} from '../src/library.js'
import {importFx,exportFx,withTimeline} from '../src/visual/fx.js'
import {plan} from './local-render/index.mjs'

const c={name:'测试',format:'kline',header:'走势',footer:'测试',tiers:[],bpm:120,music:'silent'}
const base={name:'测试',format:'kline',score:{bpm:120,music:'silent'},id:'demo',geo:'custom',opening:80,
  introBeats:6,introAuction:{biddingBeats:2,holdBeats:2,chartScale:'log'},outroBeats:4,
  segments:[{...blank(false),beats:4},{...blank(false),value:200,beats:2}]}
const fx={introFx:[{type:'pig',beats:2}],outroFx:[{type:'logFinale',markers:[{index:2,label:'终点'}]}],
  segments:base.segments.map((e,i)=>({...e,fx:i?[{type:'mapPulse',hit:0}]:[{type:'stamp',text:'冲',at:1,beats:1}]}))}
const script={...base,...fx}
test('公共特效包只带特效，事件重排时片尾标记跟随，锁版不能覆盖',()=>{
  const pack=JSON.parse(JSON.stringify(exportFx(script)))
  assert.equal(pack.segments[0][0].type,'stamp')
  for(const k of ['lock','score','opening','introBeats'])assert.ok(!(k in pack))
  const restored={...base,...importFx(base,{...pack,score:{bpm:90},lock:{}})}
  assert.equal(restored.score.bpm,120)
  assert.equal(restored.lock,undefined)
  assert.deepEqual(JSON.parse(JSON.stringify(restored)),script)
  assert.throws(()=>importFx({...base,lock:{}},pack),/锁版/)
  assert.throws(()=>importFx(base,{...pack,segments:[]}),/段数/)
  assert.equal(withTimeline(script,[...script.segments].reverse()).outroFx[0].markers[0].index,1)
  assert.equal(withTimeline(script,[script.segments[0]]).outroFx[0].markers,undefined)
  assert.equal(script.outroFx[0].markers[0].index,2)
})
test('网页与本机渲染共用参数检查，拒绝错拼、层数超限、图片外链和无效时间窗',()=>{
  const check=s=>validate({...c,scripts:[s]})
  check(script)
  assert.doesNotThrow(()=>plan(script,{}))
  for(const patch of [{introFx:[{type:'shuot'}]},{introFx:[{type:'wave',image:'constructor'}]},
    {fxAssets:{a:'https://invalid.example/image.png'}},{introFx:Array(13).fill({type:'confetti'})},
    {introFx:[{type:'mapPulse',beats:1}]},{introFx:[{type:'stamp',text:'x',at:6}]},
    {introFx:[{type:'logFinale'}]},{outroFx:[{type:'logFinale',markers:[{index:3,label:'越界'}]}]}]){
    assert.throws(()=>check({...script,...patch}))
    assert.throws(()=>plan({...script,...patch},{}))
  }
})

let native
try {native=createRequire(new URL('./local-render/package.json',import.meta.url))('@napi-rs/canvas')}
catch(err){if(err.code!=='MODULE_NOT_FOUND')throw err}
test('六画幅整帧按拍切入和退出，内嵌图、跨段回跳、片头片尾、旧稿兼容',{skip:!native},async()=>{
  const {Image,Path2D,createCanvas}=native
  Object.assign(globalThis,{Image,Path2D,createImageBitmap:async img=>img})
  const icon=createCanvas(40,40)
  icon.getContext('2d').fillRect(0,0,40,40)
  const s={...script,fxAssets:{demo:icon.toDataURL('image/png')},introFx:[{type:'wave',image:'demo',beats:2}]}
  const input=JSON.stringify(s)
  await Promise.all([prepare(c,base),prepare(c,s),prepare(c,s)])
  for(const {width,height} of frameFormats){
    const canvas=createCanvas(Math.round(width/4),Math.round(height/4))
    const hash=(a,beat)=>{
      draw(canvas.getContext('2d'),c,a,beat/2)
      return createHash('sha256').update(canvas.data()).digest('hex')
    }
    for(const b of [1,7.5,10.25,14]){
      const first=hash(s,b)
      assert.notEqual(first,hash(base,b))
      hash(s,5)
      assert.equal(first,hash(s,b))
    }
    for(const b of [3,8,9.9])assert.equal(hash(base,b),hash(s,b))
  }
  assert.equal(JSON.stringify(s),input)
})
