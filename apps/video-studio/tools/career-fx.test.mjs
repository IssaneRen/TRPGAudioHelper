import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { frameFormats, layoutFor } from '../src/visual/format.js'
import { careerTypes, drawCareerFx, validCareerFx } from '../src/visual/careerFx.js'
import { drawAuction, validAuction } from '../src/visual/auction.js'

const samples=[
  {type:'wave',image:'greet'}, {type:'spotlight',image:'greet',beats:7},
  {type:'confetti',count:44,avoidLeft:true}, {type:'pig',face:'seven',caption:'出发'},
  {type:'photos',images:['a','b'],labels:['A','B'],every:2},
  {type:'digits',text:'12345',step:0,lastAt:2,caption:'测试'},
  {type:'barrage',text:'7'}, {type:'stamp',text:'胜',color:'#ffdd55'},
  {type:'shout',text:'登场',x:.3,y:.4,scale:1.1},
  {type:'logFinale',period:'2020 – 2025',markers:[{index:3,label:'终点',dy:40}],credit:'测试曲'}
]
const script={opening:100,segments:[{value:100},{value:30},{value:500}],name:'示例',outroText:'上行\n下行'}
const assets={greet:{width:80,height:100},a:{width:40,height:90},b:{width:600,height:200}}
function state(beat,overrides={}){
  return {script,scene:{},config:{},beat,progress:beat/4,seconds:beat*.5,beats:4,
    image:key=>assets[key],layout:layoutFor(1080,1080),...overrides}
}

test('career effects have explicit schemas and bounded counts',()=>{
  assert.deepEqual(careerTypes,samples.map(f=>f.type))
  for(const fx of samples)assert.ok(validCareerFx(fx),fx.type)
  for(const fx of [null,{}, {type:'constructor'}, {type:'wave'}, {type:'spotlight',image:[]},
    {type:'pig',face:'?'} ,{type:'pig',scale:3}, {type:'photos',images:[]},
    {type:'photos',images:['a','b'],labels:['a']}, {type:'photos',images:['a'],every:0},
    {type:'digits',text:'123',lastAt:-1}, {type:'digits',text:'一'.repeat(9)},
    {type:'confetti',count:99999}, {type:'stamp',text:'x',color:'red'}, {type:'barrage',text:''},
    {type:'shout',text:'test',x:NaN}, {type:'pig',constructor:'test'},
    {type:'logFinale',markers:[{index:1.4,label:'z'}]}
  ])assert.equal(validCareerFx(fx),false,JSON.stringify(fx))
})

// Record commands without a browser, fonts, native packages or any production media.
class Probe {
  getContext(){return probe(this)}
}
function probe(canvas=new Probe()){
  const ops=[]
  const gradient=()=>({addColorStop(){}})
  const ctx={canvas,globalAlpha:1,ops,createLinearGradient:gradient,createRadialGradient:gradient,
    measureText:s=>({width:String(s).length*70})}
  return new Proxy(ctx,{get(target,key){
    if(key in target)return target[key]
    return (...args)=>{
      for(const arg of args)if(typeof arg==='number')assert.ok(Number.isFinite(arg),key)
      ops.push([key,...args])
    }
  }})
}
function commands(fx,beat,overrides){
  const ctx=probe()
  drawCareerFx(ctx,fx,state(beat,overrides))
  const {ops}=ctx
  assert.equal(ops.filter(([op])=>op==='save').length,ops.filter(([op])=>op==='restore').length)
  return ops
}
const strings=ops=>ops.filter(([op])=>op==='fillText').map(op=>op[1])

test('photo and glyph transitions occur on their beats and the final photo holds',()=>{
  const photos=samples.find(f=>f.type==='photos')
  const image=beat=>commands(photos,beat).find(([op])=>op==='drawImage')[1]
  assert.equal(image(1.99),assets.a)
  assert.equal(image(2),assets.b)
  assert.equal(image(8),assets.b)
  const digits=samples.find(f=>f.type==='digits')
  assert.equal(strings(commands(digits,1.99)).join(''),'测试1234')
  assert.equal(strings(commands(digits,2)).join(''),'测试12345')
  assert.equal(strings(commands({type:'digits',text:'1234'},.5)).join(''),'12')
})

test('all six layouts give deterministic output when seeking, including all pig faces',()=>{
  const faces=['normal','star','shock','cool','sweat','grin','tear','blank','mad','seven']
  const all=[...samples,...faces.map(face=>({type:'pig',face}))]
  for(const {width,height} of frameFormats){
    const layout=layoutFor(width,height)
    for(const fx of all){
      const before=commands(fx,2.5,{layout})
      commands(fx,.12,{layout})
      assert.deepEqual(commands(fx,2.5,{layout}),before,fx.type)
      assert.ok(before.some(([op])=>['fill','drawImage','fillText','fillRect'].includes(op)),fx.type)
    }
    assert.ok(strings(commands({type:'pig'},.5,{layout,scene:{card:'intro'}})).includes('7'))
  }
})

test('finale handles flat and signed values and reveals markers only after reaching them',()=>{
  const fx=samples.find(f=>f.type==='logFinale')
  for(const values of [[100,100,100],[0,-5,50],[10,100,1000]]){
    const data={...script,segments:values.map(value=>({value}))}
    assert.ok(!strings(commands(fx,2,{script:data})).includes('终点'))
    assert.ok(strings(commands(fx,3.9,{script:data})).includes('终点'))
  }
})

test('clean auction fits type without stretching, leaving all body shouts untouched',()=>{
  const introAuction={biddingBeats:8,holdBeats:4,style:'clean'}
  assert.ok(validAuction(introAuction))
  const s={...script,introAuction,introBeats:17,introText:'把一位主角的人生 画成K线 会是什么样？'}
  for(const elapsed of [0,6,13-1/30,13,15,17-1/30]){
    const ctx=probe()
    drawAuction(ctx,{bpm:60},s,{layout:layoutFor(1080,1630),elapsed},30)
    assert.ok(ctx.ops.filter(([op])=>op==='fillText').every(call=>call.length===4))
    const stamp=elapsed>=13?1:0
    for(const op of ['rotate','strokeRect'])assert.equal(ctx.ops.filter(([k])=>k===op).length,stamp)
    assert.equal(strings(ctx.ops).filter(label=>label==='开盘').length,stamp)
  }
  const fx=samples.find(f=>f.type==='shout')
  const intro={card:'intro'}
  assert.deepEqual(commands(fx,1,{script:s}),commands(fx,1))
  assert.ok(commands(fx,1,{scene:intro}).some(([op])=>op==='strokeRect'))
  assert.ok(!commands(fx,1,{script:s,scene:intro}).some(([op])=>op==='strokeRect'))
})

test('clean finale finishes in two beats and labels the actual close at every marker',()=>{
  const fx={...samples.at(-1),markers:[{index:1,label:'低点'},{index:3,label:'终点',dy:40}]}
  const scriptWithPrices={...script,introAuction:{style:'clean'},segments:[{value:41324},{value:0},{value:134247889}]}
  const render=b=>commands(fx,b,{script:scriptWithPrices,beats:8})
  assert.ok(!strings(render(1.99)).includes('终点'))
  assert.deepEqual(strings(render(2)).slice(5,9),['低点','4.13万','终点','1.34亿'])
  assert.deepEqual(render(2),render(7.99))
})

const requireLocal=createRequire(new URL('./local-render/package.json',import.meta.url))
let native
try { native=requireLocal.resolve('@napi-rs/canvas') }
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error}

test('local Canvas draws every effect and restores its transform and opacity',{skip:!native},()=>{
  const {createCanvas}=requireLocal(native)
  const icon=createCanvas(24,32)
  icon.getContext('2d').fillRect(4,2,16,28)
  for(const {width,height} of frameFormats){
    const canvas=createCanvas(width/4,height/4),ctx=canvas.getContext('2d')
    const layout=layoutFor(canvas.width,canvas.height)
    ctx.scale(layout.unit,layout.unit)
    const transform=ctx.getTransform()
    for(const fx of samples){
      ctx.clearRect(0,0,layout.w,layout.h)
      drawCareerFx(ctx,fx,state(2.5,{image:()=>icon,layout}))
      assert.deepEqual(ctx.getTransform(),transform,fx.type)
      assert.equal(ctx.globalAlpha,1,fx.type)
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data
      assert.ok(pixels.some(n=>n>0),fx.type)
    }
  }
})
