import test from 'node:test'
import assert from 'node:assert/strict'
import {duration,locate,tier} from '../src/timing.js'
import {validate,reconcile,blank,digest,copyScript} from '../src/library.js'

const s={id:'one',name:'故事',opening:100,geo:'custom',segments:[blank(false),blank(false)],introBeats:2,outroBeats:1}
const c={format:'kline',name:'配置',id:'kline',music:'silent',bpm:120,tiers:[],scripts:[s],header:'行情',footer:''}
test('Beat boundaries include title and credits',()=>{
  validate(c)
  assert.equal(duration(c,s),5.5)
  assert.equal(locate(c,s,0).card,'intro')
  assert.equal(locate(c,s,1).index,0)
  assert.equal(locate(c,s,3).index,1)
  assert.equal(locate(c,s,5).card,'outro')
  assert.equal(locate(c,s,5.5).progress,1)
})
test('Thresholds are inclusive and independent of editor order',()=>{
  const map={tiers:[{min:-6},{min:3},{min:-20}]}
  assert.equal(tier(map,-6).min,-6)
  assert.equal(tier(map,-80).min,-20)
  assert.equal(tier(map,3).min,3)
})
test('Reject malformed import and excessive duration',()=>{
  for(const invalid of [{bpm:0},{scripts:[s,s]},{music:'https://example.com'}, {scripts:[{...s,segments:[{...blank(false),polygon:[[0,2001]]}]}]},
    {scripts:[{...s,segments:Array(120).fill({...blank(false),beats:12})}]}])
    assert.throws(()=>validate({...c,...invalid}))
})
test('New locks replace stale rows while preserving unrelated edits as copies',async()=>{
  const remote={config:{...c,scripts:[{...s,lock:{settings:c}}]}}
  const local={config:{...c,scripts:[{...s,name:'我的改稿'}]}}
  const {config}=reconcile(local,remote)
  assert.equal(config.scripts[0].name,s.name)
  assert.ok(config.scripts[0].lock)
  assert.notEqual(config.scripts[1].id,s.id)
  assert.equal(copyScript(config.scripts[0]).lock,undefined)
  assert.notEqual(await digest(c,s),await digest({...c,bpm:110},s))
  assert.notEqual(await digest(c,s),await digest(c,{...s,name:'改稿'}))
})
