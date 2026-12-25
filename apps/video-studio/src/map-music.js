export function interval(config,i) {
  const lo=config.tiers[i].min, hi=i?config.tiers[i-1].min-1:config.allowedScores[0]
  const fmt=n=>n>0?'+'+n:String(n).replace('-','−')
  return lo===hi?fmt(lo):fmt(lo)+' ～ '+fmt(hi)
}
export function edits(tiers,baseline){
  const changed={}
  tiers.forEach(({label,cue,memo,music},i)=>{
    const row={label,cue,memo,music}
    if(Object.keys(row).some(k=>row[k]!==baseline[i][k]))changed[i]=row
  })
  return changed
}
export function exportConfig(config) {
  const {tiers}=config
  return {...config,scripts:config.scripts.map(s=>({...s,segments:s.segments.map((r,i)=>({
    ...r,title:tiers[i].label,text:tiers[i].cue||'待配乐'
  }))}))}
}
// A short PCM excerpt works on Safari without a browser MP3 encoder.
export function toWave(samples,rate) {
  const size=samples.length*samples[0].length*2
  const view=new DataView(new ArrayBuffer(size+44))
  let p=0
  function text(s){for(const c of s)view.setUint8(p++,c.charCodeAt(0))}
  function word(n){view.setUint16(p,n,true);p+=2}
  function long(n){view.setUint32(p,n,true);p+=4}
  text('RIFF');long(36+size);text('WAVEfmt ');long(16);word(1);word(samples.length)
  long(rate);long(rate*samples.length*2);word(samples.length*2);word(16);text('data');long(size)
  for(let i=0;i<samples[0].length;i++)for(const ch of samples){
    view.setInt16(p,Math.round(Math.max(-1,Math.min(1,ch[i]))*32767),true);p+=2
  }
  return view.buffer
}
export async function cut(buffer,start,span){
  const rate=32000, channels=Math.min(2,buffer.numberOfChannels)
  const ctx=new OfflineAudioContext(channels,Math.ceil(rate*span),rate)
  const src=ctx.createBufferSource()
  src.buffer=buffer;src.connect(ctx.destination);src.start(0,start)
  const result=await ctx.startRendering()
  const bytes=toWave(Array.from({length:channels},(_,i)=>result.getChannelData(i)),rate)
  return new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('无法读取片段'))
    r.readAsDataURL(new Blob([bytes],{type:'audio/wav'}))
  })
}
