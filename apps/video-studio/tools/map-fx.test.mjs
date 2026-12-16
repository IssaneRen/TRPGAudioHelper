import test from 'node:test'
import assert from 'node:assert/strict'
import { convertMapDraft } from '../src/map-import.js'
import { drawMapFx, mapTiming, validMapFx } from '../src/visual/mapFx.js'
import { soundtrack } from '../src/audio.js'

test('地图冲击和撕裂的拍点可配置，拒绝错拼、越界及倒序余震',()=>{
  assert.deepEqual(mapTiming({type:'mapTear'}),{strength:1,hit:1,echoes:[4,7,10,13]})
  assert.deepEqual(mapTiming({type:'mapTear',finale:true}),{strength:1,hit:2,echoes:[]})
  assert.deepEqual(mapTiming({type:'mapTear',strength:.3}).echoes,[])
  assert.equal(validMapFx({type:'mapTear',seed:0,hit:0,echoes:[.5,2],pulse:.3,sound:true}),true)
  for (const extra of [{seed:-1},{pulse:1.01},{strength:'1'},{sound:1},{echo:[1]},
    {echoes:[2,2]},{echoes:[1,3]},{echoes:null},{hit:-1},{finale:1}])
    assert.equal(validMapFx({type:'mapTear',...extra}),false)
  assert.equal(validMapFx({type:'mapPulse',echoes:[2]}),false)
})

test('导入时区分区域分值与撕裂强度，保留显式效果和原始拍号',()=>{
  const meta={title:'地图',bpm:120,introBeats:4,regionBeats:16,outroBeat:20,outroBeats:8}
  const ratings=[{min:-100,name:'风险',color:'#ff0000'}]
  const region={name:'区域',score:-35,at:[200,300],text:'测试',source:'示例',beat:4}
  const load=(extra,r)=>convertMapDraft({meta,ratings,...extra,regions:[{...region,...r}]}).scripts[0]
  const a=load({inset:{}},{})
  assert.deepEqual(a.segments[0].fx,[{type:'mapPulse',strength:.7,sound:true}])
  assert.equal(a.outroFx,undefined)
  const b=load({custom:{}},{tear:.65})
  assert.deepEqual(b.segments[0].fx,[{type:'mapTear',strength:.65,pulse:.5,seed:3,sound:true}])
  assert.equal(b.segments[0].beats,16)
  assert.equal(b.outroFx[0].finale,true)
  assert.equal(load({custom:{}},{}).segments[0].fx,undefined)
  assert.equal(load({map:{kind:'geo'}},{}).segments[0].fx,undefined)
  assert.deepEqual(load({inset:{}},{fx:[]}).segments[0].fx,[])
})

test('撕裂按时间直接定位，先横向错位，再张开和愈合，余震只发生在指定拍',()=>{
  class Canvas {
    getContext(){return {clearRect(){},drawImage(){}}}
  }
  function layers(beat,options={}) {
    const operations=[]
    const ctx=new Proxy({canvas:new Canvas(),createRadialGradient:()=>({addColorStop(){}})},
      {get:(obj,k)=>obj[k] ?? ((...args)=>operations.push([k,...args]))})
    drawMapFx(ctx,{type:'mapTear',...options},{layout:{w:1000,h:1630},beat,seconds:beat/2,config:{bpm:120}})
    return operations
  }
  assert.deepEqual(layers(.99),[])
  assert.equal(layers(1).filter(([fn])=>fn==='rect').length,6)
  const tear=layers(2)
  assert.equal(tear.filter(([fn])=>fn==='ellipse').length,2)
  assert.deepEqual(layers(5),[])
  assert.equal(layers(7).filter(([fn])=>fn==='rect').length,6)
  assert.deepEqual(layers(7,{echoes:[]}),[])
  assert.deepEqual(layers(2),tear)
  assert.deepEqual(layers(1,{finale:true}),[])
  assert.deepEqual(layers(1,{strength:0}),[])
})

test('音效与主冲击、余震同步，裁在本次窗口内，静音及旧稿不会增加声音',async t=>{
  const old=globalThis.OfflineAudioContext
  t.after(()=>{if(old) globalThis.OfflineAudioContext=old; else delete globalThis.OfflineAudioContext})
  const starts=[],stops=[],music=[]
  const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}
  globalThis.OfflineAudioContext=class {
    decodeAudioData(){return {duration:10}}
    createOscillator(){return {frequency:param,connect(){return this},start(at){starts.push(at)},stop(at){stops.push(at)}}}
    createBufferSource(){return {playbackRate:{},connect(){return this},start(at){music.push(at)},stop(){}}}
    createGain(){return {gain:param,connect(){}}}
    startRendering(){}
  }
  const fx=[{type:'mapTear',at:.5,beats:2,hit:.5,echoes:[1,3],sound:true}]
  const s={introBeats:4,outroBeats:4,segments:[{beats:4,fx}],introFx:fx,outroFx:fx}
  const c={bpm:120,music:'a'}
  await soundtrack({...c,music:'silent'},s)
  await soundtrack(c,{...s,introFx:[],outroFx:[],segments:[{beats:4}]},async()=>new ArrayBuffer(1))
  assert.deepEqual(starts,[])
  await soundtrack(c,s,async()=>new ArrayBuffer(1))
  assert.deepEqual(music,[0,0])
  for(const start of [0,2,4]) {
    assert.ok(starts.includes(start+.5))
    assert.ok(starts.includes(start+.75))
    assert.ok(!starts.includes(start+1.75))
    assert.equal(Math.max(...stops.filter(at=>at>start && at<=start+2)),start+1.25)
  }
})
