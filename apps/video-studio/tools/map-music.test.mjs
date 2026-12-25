import test from 'node:test'
import assert from 'node:assert/strict'
import {edits,exportConfig,toWave,interval} from '../src/map-music.js'
test('one tier edits and export preserve the others and leave the source untouched',()=>{
  const tiers=[{min:3,label:'安全',cue:'a',music:'a',memo:''},{min:-60,label:'危险',cue:'',music:'silent',memo:''}]
  const current=[tiers[0],{...tiers[1],cue:'选段',memo:'听开头'}]
  const config={tiers:current,allowedScores:[5],scripts:[{segments:[{},{}]}]}
  assert.equal(interval(config,0),'+3 ～ +5')
  assert.deepEqual(edits(current,tiers),{1:{label:'危险',cue:'选段',music:'silent',memo:'听开头'}})
  assert.equal(exportConfig(config).scripts[0].segments[1].text,'选段')
  assert.deepEqual(config.scripts[0].segments[1],{})
})
test('clipped wave has correct byte size and interleaves channels',()=>{
  const wav=new DataView(toWave([[0,1],[-1,0]],32000))
  assert.equal(wav.byteLength,52)
  assert.equal(wav.getUint32(24,true),32000)
  assert.equal(wav.getInt16(46,true),-32767)
  assert.equal(wav.getInt16(48,true),32767)
})
