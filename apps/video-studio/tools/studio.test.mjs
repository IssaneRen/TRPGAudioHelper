import test from 'node:test'
import assert from 'node:assert/strict'
import {duration,locate,tier} from '../src/timing.js'
import {soundtrack} from '../src/audio.js'
import {originalTrack,playbackConfig,withNewId} from '../src/score.js'
import {createHash} from 'node:crypto'
import {validate,reconcile,blank,digest,copyScript,settings} from '../src/library.js'

const s={id:'one',name:'故事',opening:100,geo:'custom',segments:[blank(false),blank(false)],introBeats:2,outroBeats:1}
const c={format:'kline',name:'配置',id:'kline',music:'silent',bpm:120,tiers:[],scripts:[s],header:'行情',footer:''}
test('Short K-line intro trims only its soundtrack, using source beats even after retiming',async t=>{
  const starts=[]
  const old=globalThis.OfflineAudioContext
  t.after(()=>{if(old) globalThis.OfflineAudioContext=old; else delete globalThis.OfflineAudioContext})
  t.mock.method(globalThis,'fetch',async()=>new Response('track'))
  globalThis.OfflineAudioContext=class {
    decodeAudioData(){return {duration:226.28}}
    createBufferSource(){return {playbackRate:{},connect(){return this},start(time,offset){starts.push([time,offset,this.playbackRate.value])},stop(){}}}
    createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){}}}
    startRendering(){}
  }
  const score={music:'klein',bpm:105,skipBeats:12}
  const script={...s,scoreId:'klein',score,introBeats:1.98525}
  const active=playbackConfig(c,script)
  await soundtrack(active,script)
  const first=locate(active,script,1.14).start
  assert.ok(Math.abs(first+starts[0][1]-(.563+13*60/105))<1e-9)
  const locked={...script,lock:{settings:active}}
  const copy=copyScript(locked)
  assert.equal(copy.score.skipBeats,12)
  copy.score.bpm=120
  await soundtrack(playbackConfig(c,copy),copy)
  await soundtrack(active,{...s,id:'klein',introBeats:13.98525})
  assert.deepEqual(starts,[[0,12*60/105,1],[0,12*60/105,120/105],[0,0,1]])
  assert.throws(()=>validate({...c,scripts:[{...script,score:{...score,skipBeats:-1}}]}))
  await assert.rejects(soundtrack(active,{...script,score:{...score,skipBeats:500}}),/起点/)
})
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


test('K-line selects the original cue and tempo without editing shared defaults',async()=>{
  const config={...c,music:'audrey',bpm:128}
  for(const [id,bpm] of [['klein',105],['carter',105],['san',92],['audrey',128]]){
    const script={...s,id}
    const active=playbackConfig(config,script)
    assert.equal(active.music,id)
    assert.equal(active.bpm,bpm)
    assert.equal(duration(active,script),11*60/bpm)
    assert.equal(config.music,'audrey')
    assert.equal(config.bpm,128)
    const expected=createHash('sha256').update(JSON.stringify({settings:{...settings(config),music:id,bpm},script})).digest('hex')
    assert.equal(await digest(config,script),expected)
    assert.equal(playbackConfig(c,copyScript(script)).music,id)
    assert.equal(playbackConfig(c,withNewId(script,'imported')).bpm,bpm)
  }
  const map={...config,format:'map',music:'tier'}
  assert.equal(playbackConfig(map,{...s,id:'klein'}),map)
  assert.equal(playbackConfig(config,s),config)
})

test('Manual track and tempo belong to one script, including copies, imports, resets and old locks',async()=>{
  const original={...s,id:'klein'}
  const tuned={...original,score:{music:'san',bpm:112}}
  const restored=JSON.parse(JSON.stringify({...c,scripts:[tuned,{...s,id:'carter'}]}))
  validate(restored)
  assert.equal(playbackConfig(restored,restored.scripts[0]).bpm,112)
  assert.equal(playbackConfig(restored,restored.scripts[1]).music,'carter')
  assert.notEqual(await digest(c,original),await digest(c,tuned))
  const copy=copyScript(tuned)
  assert.equal(playbackConfig(c,copy).music,'san')
  assert.equal(originalTrack(copy).id,'klein')
  assert.equal(playbackConfig(c,{...copy,score:undefined}).bpm,105)
  const locked={...original,lock:{settings:{...settings(c),music:'carter',bpm:126}}}
  assert.equal(playbackConfig(c,locked).bpm,126)
  assert.equal(playbackConfig(c,copyScript(locked)).music,'carter')
  for(const score of [{music:'tier',bpm:40},{music:'silent',bpm:301},null,{music:'data:text/plain,abc',bpm:60}]){
    assert.throws(()=>validate({...c,scripts:[{...original,score}]}))
  }
  assert.throws(()=>validate({...c,scripts:[{...s,scoreId:'unknown'}]}))
  const long={...s,segments:Array(10).fill({...blank(false),beats:100}),score:{music:'klein',bpm:90}}
  assert.throws(()=>validate({...c,scripts:[long]}),/10 分钟/)
})

test('Event stickers keep timing, effects, locks and JSON export independent',async()=>{
  const {stickerWindow,drawSticker}=await import('../src/visual/stickers.js')
  const {coverPoints}=await import('../src/visual/cover.js')
  const sticker={id:'bell',motion:'swing',beats:2,caption:'当！'}
  const event={...s.segments[0],beats:4,effect:'shake',sticker}
  const example={...s,segments:[event,{...event,sticker:undefined,value:250}]}
  const checkSticker=st=>validate({...c,scripts:[{...example,segments:[{...event,sticker:st}]}]})
  const json=JSON.parse(JSON.stringify(example))
  validate({...c,scripts:[json]})
  assert.deepEqual(json.segments[0].sticker, sticker)
  assert.equal(json.segments[0].effect,'shake')
  assert.equal(stickerWindow(json.segments[0]),2)
  assert.equal(stickerWindow({...event,beats:1}),1)
  assert.equal(stickerWindow(json.segments[1]),0)
  const copy=copyScript({...example,lock:{settings:settings(c)}})
  assert(!copy.lock)
  assert.deepEqual(copy.segments[0].sticker,sticker)
  assert.equal(duration(c,example),duration(c,copy))
  for(const card of ['intro','outro']) drawSticker(null,event,{card,elapsed:.3},120)
  drawSticker(null,event,{elapsed:1},120)
  for(const id of ['peek','cards','flock','bell']) checkSticker({...sticker,id})
  for(const id of ['clock','thread','watch','sleep','smirk','sun','news']) checkSticker({...sticker,id,motion:'sneak'})
  for(const bad of [null,{id:'toString'},{id:'image',src:'https://example.org/photo.png'},{motion:'random'},{beats:0},{beats:NaN},{caption:'x'.repeat(13)}])
    assert.throws(()=>checkSticker(bad===null?bad:{...sticker,...bad}),/表情/)
  assert.throws(()=>validate({...c,scripts:[{...example,cover:'file:test.png'}]}),/封面/)
  assert.deepEqual(coverPoints(example).map(p=>p[1]),[1285,1285,839])
  assert(coverPoints({...s,segments:[{value:100}]}).flat().every(Number.isFinite))
})

test('A single cover fills five export formats with centered black bars and no crop',async()=>{
  const {coverSizes,fitCover,paintCover,packCovers}=await import('../src/visual/coverSizes.js')
  const {unzipSync}=await import('fflate')
  assert.deepEqual(coverSizes.map(size=>fitCover(1086,1448,size)),[
    [555,0,810,1080],[0,240,1080,1440],[315,0,810,1080],[0,0,1080,1440],[135,0,810,1080]
  ])
  for(const [w,h] of [[1086,1448],[1920,1080],[1200,1200],[723,1021]]){
    for(const size of coverSizes){
      const calls=[]
      const ctx={fillRect(...args){calls.push([this.fillStyle,...args])},drawImage(...args){calls.push(args)}}
      const source={width:w,height:h},canvas={getContext:()=>ctx}
      paintCover(canvas,source,size)
      assert.deepEqual(calls[0],['#000',0,0,size.width,size.height])
      const [image,x,y,sw,sh]=calls[1]
      assert.equal(image,source)
      assert(sw===size.width||sh===size.height)
      assert(Math.abs(size.width-sw-2*x)<=1&&Math.abs(size.height-sh-2*y)<=1)
      assert(x>=0&&y>=0&&Math.abs(sw*h-sh*w)<=Math.max(w,h))
    }
  }
  const files=unzipSync(packCovers(coverSizes.map((_,i)=>Uint8Array.of(i))))
  assert.deepEqual(Object.keys(files),['cover-16x9.png','cover-9x16.png','cover-4x3.png','cover-3x4.png','cover-1x1.png'])
  assert.deepEqual(Object.values(files).map(data=>data[0]),[0,1,2,3,4])
})

test('Opt-in auction uses nearest frames on the music grid and never retimes candle one',async()=>{
  const {auctionState}=await import('../src/visual/auction.js')
  const introAuction={biddingBeats:8,holdBeats:4,sticker:'peek'}
  const script={...s,introBeats:13.98525,introAuction}
  validate({...c,scripts:[script]})
  const audience={...script,introAuction:{...introAuction,spectators:true}}
  validate({...c,scripts:[audience]})
  for(const frame of [0,34,103,170,171,239]) {
    assert.deepEqual(auctionState(audience,frame/30,105),auctionState(script,frame/30,105))
  }
  const at=n=>auctionState(script,n/30,105)
  assert(at(33).sinceBid<0 && at(34).sinceBid===0)
  assert(at(170).sinceOpen<0 && at(171).sinceOpen===0)
  assert.notEqual(at(34).quote,at(35).quote)
  assert.equal(at(171).quote,script.opening)
  assert.equal(at(171).progress,1)
  assert.equal(at(239).quote,script.opening)
  assert.equal(locate({...c,bpm:105},script,239/30).card,'intro')
  assert.equal(locate({...c,bpm:105},script,240/30).index,0)
  for(const fps of [24,30,60]){
    for(const bpm of [90,105,120]){
      const stamp=Math.round((script.introBeats-4)*60/bpm*fps)
      assert(auctionState(script,(stamp-1)/fps,bpm,fps).sinceOpen<0)
      assert.equal(auctionState(script,stamp/fps,bpm,fps).quote,script.opening)
    }
  }
  assert.equal(auctionState({...script,introBeats:2},0,105).quote,script.opening)
  for(const invalid of [null,{}, {...introAuction,spectators:1}, {...introAuction,sticker:'unknown'}, {...introAuction,holdBeats:0}]){
    assert.throws(()=>validate({...c,scripts:[{...script,introAuction:invalid}]}),/集合竞价/)
  }
})

test('K-line status and badges follow the playhead, while keywords stay on their own candle',async()=>{
  const {tickerAt}=await import('../src/visual/ticker.js')
  assert.equal(tickerAt(s.segments,0),null)
  const cues=[{rank:'天使之王',status:'时天使',badge:'时',keyword:'诞生'},undefined,
    {badge:'偷'},{badge:'寄'},{badge:'换'},{badge:'夺',status:'决战'},{reset:true,badge:'门',rank:'双途径真神',status:'门与错误'}]
  const segments=cues.map(ticker=>({...blank(false),ticker}))
  const check=()=>validate({...c,scripts:[{...s,segments}]})
  check()
  assert.deepEqual(tickerAt(segments,6),{rank:'双途径真神',status:'门与错误',badges:[6]})
  assert.deepEqual(tickerAt(segments,1),{rank:'天使之王',status:'时天使',badges:[0]})
  assert.deepEqual(tickerAt(segments,5),{rank:'天使之王',status:'决战',badges:[2,3,4,5]})
  for(const bad of [null,{sub:'孤立副标题'},{badge:'太长'},{reset:1},{keyword:' '}]) {
    segments[1].ticker=bad
    assert.throws(check,/徽章/)
  }
  delete segments[0].ticker
  assert.throws(check,/首段/)
})

test('Linked K-line collections share one selector without merging saves or replacing local edits',async()=>{
  const {scriptChoices}=await import('../src/library.js')
  const base={config:{id:'one',format:'kline',scripts:[{id:'a',name:'A',category:'小说'}]}}
  const linked={config:{id:'two',libraryId:'one',format:'kline',scripts:[
    {id:'a',name:'B',category:'电竞',lock:{settings:{format:'kline'}}},
    {id:'c',name:'C',category:'电竞'}
  ]}}
  const docs=[base,linked,{config:{...base.config,id:'other'}},{config:{...base.config,format:'map',id:'map',libraryId:'one'}}]
  const drafts=[{config:{...linked.config,scripts:[{id:'c',name:'C 草稿',category:'电竞'}]}}]
  const rows=scriptChoices(base.config,docs,drafts)
  assert.deepEqual(rows.map(r=>r.key),['one/a','two/c','two/a'])
  assert.deepEqual(rows.map(r=>r.category),['小说','电竞','电竞'])
  assert.equal(rows[1].script.name,'C 草稿')
  assert.ok(rows[2].script.lock)
  assert.equal(drafts[0].config.scripts.length,1)
  assert.equal(base.config.scripts.length,1)
  assert.equal(scriptChoices(linked.config,docs).length,3)
  assert.equal(scriptChoices(docs[2].config,docs).length,1)
  assert.equal(scriptChoices(docs[3].config,docs).length,1)
})
