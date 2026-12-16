import {blank,categoryOf,fresh} from './library.js'

// Only match cuts with known scores. A longer cut at the same BPM needs its own audio.
const cuts=[
  ['克莱恩·莫雷蒂',156,105,'klein'],['伦道夫·卡特',71,105,'carter'],
  ['奥黛丽·霍尔',70,128,'audrey'],['你',58,92,'san']
]
export function convertKlineDraft({meta,intro={},events,outroBeat},{id=fresh(),name=meta.name,source}={}){
  if(!Array.isArray(events)||!events.length||events.length>500) throw Error('旧台本需有 1–500 个事件')
  const {firstBeat=0,bpm,durationSec}=meta
  const music=cuts.find(([who,n,b])=>who===meta.name&&events.length===n&&bpm===b)?.[3]??'silent'
  const introBeats=events[0].beat+firstBeat*bpm/60
  const outroBeats=(durationSec-firstBeat)*bpm/60-outroBeat
  const biddingBeats=intro.openStampBeat-intro.auctionBeat
  const holdBeats=events[0].beat-intro.openStampBeat
  const hasTicker=events[0].year&&events[0].stage
  let phase,caption
  const segments=events.map((e,i)=>{
    // Price-only ticks continue showing the last story card.
    if(e.title || !caption) caption=e
    const segment={...blank(false),title:caption.title||'行情',text:caption.desc??'',source:source?source(e,i):String(caption.date??''),
      value:e.close,beats:(events[i+1]?.beat??outroBeat)-e.beat,
      effect:e.banner?(e.banner.tone==='red'?'flash':'shake'):'none'}
    if(hasTicker){
      const cue={}
      if(e.year) cue.rank=String(e.year)
      if(e.stage) cue.status=e.stage
      if(e.phase&&phase&&phase!==e.phase) cue.reset=true
      if(e.phase) phase=e.phase
      if(e.badge?.char) cue.badge=e.badge.char
      if(e.banner?.text){
        cue.keyword=e.banner.text
        if(e.banner.sub) cue.sub=e.banner.sub
      }
      if(Object.keys(cue).length) segment.ticker=cue
    }
    return segment
  })
  return {id,name,aspect:'classic',category:music==='san'?'跑团':categoryOf({name}),
    score:{bpm,music},opening:intro.issuePrice??100,geo:'custom',segments,
    introBeats,outroBeats:+outroBeats.toFixed(8),
    ...(biddingBeats>0&&holdBeats>0?{introAuction:{biddingBeats,holdBeats}}:{}),
    introText:meta.titleLines?.join(' ').replace(/[{}]/g,'')??name,
    outroText:meta.outroQuote||meta.outroFoot||meta.outroTitle||''}
}
