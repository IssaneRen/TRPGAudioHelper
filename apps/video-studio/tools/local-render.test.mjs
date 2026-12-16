import test from 'node:test'
import assert from 'node:assert/strict'
import { plan, localAudio } from './local-render/index.mjs'
import { blank } from '../src/library.js'

const script={
  format:'kline',id:'sample',name:'示例',geo:'custom',opening:100,
  introBeats:14,outroBeats:8,segments:[{...blank(false),beats:4}],
  score:{bpm:105,music:'data:audio/mpeg;base64,QUJD'}
}
test('Local export uses the same frame clock for all six sizes and does not edit the input',()=>{
  const square=plan(script,{})
  assert.equal(square.width,square.height)
  for(const [aspect,width,height] of [
    ['classic',1080,1630],['3:4',1080,1440],['9:16',1080,1920],
    ['1:1',1080,1080],['16:9',1920,1080],['4:3',1440,1080]
  ]){
    const job=plan(script,{aspect,at:'3.4'})
    assert.deepEqual([job.width,job.height,job.frame,job.frames],[width,height,102,square.frames])
    assert.equal(job.seconds,Math.round((14+8+4)*60/105*48000)/48000)
  }
  assert.equal(script.aspect,undefined)
  assert.throws(()=>plan(script,{at:'-1'}),/抽帧/)
  assert.throws(()=>plan(script,{aspect:'2:1'}),/画幅/)
})
test('Config selection retains metadata and rejects implicit track or locked overrides',()=>{
  const c={format:'kline',name:'配置',header:'测试行情',footer:'本机',bpm:100,music:'silent',tiers:[]}
  const data={...c,scripts:[script,{...script,id:'fixed',lock:{settings:c}}]}
  assert.throws(()=>plan(data,{}),/--id/)
  assert.equal(plan(data,{id:'sample'}).config.bpm,105)
  assert.equal(plan(data,{id:'fixed'}).config.bpm,100)
  assert.throws(()=>plan(data,{id:'fixed',aspect:'classic'}),/锁版/)
  assert.throws(()=>plan({...script,score:undefined},{}),/BPM/)
  assert.throws(()=>plan({...script,format:'map'},{}),/分档/)
})
test('Embedded tracks decode without network and missing preset names never select silence',async()=>{
  const load=localAudio({},script.score)
  assert.equal(Buffer.from(await load(script.score.music)).toString(),'ABC')
  await assert.rejects(load('a'),/--presets/)
  assert.throws(()=>localAudio({audio:'custom.mp3'},{music:'tier'}),/单条音乐/)
})
