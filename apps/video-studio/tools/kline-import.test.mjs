import test from 'node:test'
import assert from 'node:assert/strict'
import {convertKlineDraft} from '../src/kline-import.js'
import {duration,locate} from '../src/timing.js'
import {validate,categoryOf,copyScript} from '../src/library.js'
import {withNewId} from '../src/score.js'
import {draw} from '../src/visual.js'
import {frameSize,frameFormats,layoutFor} from '../src/visual/format.js'

const c={name:'测试',format:'kline',header:'K',footer:'说明',music:'silent',bpm:120,tiers:[]}
const story={meta:{name:'示例',firstBeat:.125,bpm:120,durationSec:12},intro:{auctionBeat:2,openStampBeat:6},outroBeat:16,
  events:[{title:'起点',beat:10,close:108,year:'序列',stage:'起步',phase:'一',badge:{char:'01'}},
    {beat:12,close:90,phase:'二',banner:{text:'转折',sub:'说明'}}]}
const s=convertKlineDraft(story)
test('Original pickup, price-only tick and end survive migration',()=>{
  validate({...c,scripts:[s]})
  assert.equal(duration(c,s),12)
  assert.equal(locate(c,s,5.124).card,'intro')
  assert.equal(locate(c,s,5.125).index,0)
  assert.equal(locate(c,s,6.125).index,1)
  assert.equal(s.segments[1].title,'起点')
  assert.equal(s.segments[1].ticker.reset,true)
  assert.equal(s.score.music,'silent')
  assert.deepEqual(s.segments.map(a=>a.value),[108,90])
  assert.equal(categoryOf({name:'明凯'}),'电竞')
  const locked={...s,aspect:undefined,lock:{settings:c}}
  assert.equal(copyScript(locked).aspect,'classic')
  assert.equal(frameSize(locked).height,1080)
  for(const key of [{aspect:'8:9'},{category:''}])assert.throws(()=>validate({...c,scripts:[{...s,...key}]}))
})
test('Header, averages, effects and cards leave the canvas stack balanced in every aspect',()=>{
  const square=layoutFor(1080,1080)
  for(const {id:aspect} of frameFormats){
    const canvas=frameSize({aspect})
    const l=layoutFor(canvas.width,canvas.height)
    if(l.tall) assert.ok(l.chartBottom-l.chartTop>square.chartBottom-square.chartTop)
    for(const t of [0,2,4,5.3,6.3,10]){
      let depth=0
      const ctx=new Proxy({canvas,save(){depth++},restore(){assert.ok(--depth>=0)},
        measureText:()=>({width:30}),createLinearGradient:()=>({addColorStop(){}}),
        createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]??(()=>{})})
      draw(ctx,c,{...s,aspect},t)
      assert.equal(depth,0)
    }
  }
})

test('Restore verified portrait deliveries without mutating locks or matching titles',()=>{
  const released={...s,aspect:undefined,lock:{settings:c,videoHash:'bedb9671d58a0d4e87d2db5bedc2617616d7eae64d22f2d4a03a738bdc9f06a6'}}
  const before=JSON.stringify(released)
  assert.equal(frameSize(released).height,1630)
  assert.equal(withNewId(released,'copy').aspect,'classic')
  assert.equal(frameSize({...released,lock:undefined}).height,1080)
  assert.equal(frameSize({...released,aspect:'1:1'}).height,1080)
  assert.equal(JSON.stringify(released),before)
})
