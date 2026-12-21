import React,{useEffect,useRef,useState} from 'react'
import {fileData} from './library'
import {prepareLive} from './visual/live'
import {cuts} from './live'

function until(video,event) {
  return new Promise((resolve,reject)=>{
    const done=()=>{
      clearTimeout(timer)
      video.removeEventListener(event,ok)
      video.removeEventListener('error',fail)
    }
    const ok=()=>{done();resolve()}
    const fail=()=>{done();reject(Error('视频无法读取，请尝试 H.264 MP4 或静图'))}
    const timer=setTimeout(fail,12000)
    video.addEventListener(event,ok)
    video.addEventListener('error',fail)
  })
}

// A single contact sheet keeps video decoding out of both renderers.
function makeSheet(width,height){
  const k=Math.min(1,640/Math.max(width,height))
  const w=Math.max(1,Math.round(width*k)),h=Math.max(1,Math.round(height*k))
  const sheet=document.createElement('canvas')
  sheet.width=6*w
  sheet.height=6*h
  const ctx=sheet.getContext('2d')
  return {
    put:(frame,i)=>ctx.drawImage(frame,i%6*w,Math.floor(i/6)*h,w,h),
    result:()=>({src:sheet.toDataURL('image/webp',.84),frames:36})
  }
}

async function readGif(file){
  if(typeof ImageDecoder==='undefined')throw Error('当前浏览器不支持 GIF 解码，请使用 Chrome 或 MP4')
  if(file.size>12*1024*1024)throw Error('GIF 请控制在 12 MB 内')
  const decoder=new ImageDecoder({type:file.type,data:await file.arrayBuffer()})
  try{
    await decoder.tracks.ready
    const count=decoder.tracks.selectedTrack.frameCount
    if(!count || count>360)throw Error('GIF 请控制在 360 帧内')
    let sheet
    for(let i=0;i<36;i++){
      const {image}=await decoder.decode({frameIndex:Math.floor(i*count/36)})
      try {
        sheet??=makeSheet(image.displayWidth,image.displayHeight)
        sheet.put(image,i)
      }finally{image.close()}
    }
    return sheet.result()
  }finally{decoder.close()}
}

async function readMotion(file){
  if(file.size>100*1024*1024)throw Error('请先剪成 100 MB 内的短片')
  const url=URL.createObjectURL(file)
  const v=document.createElement('video')
  try {
    v.muted=true
    v.preload='auto'
    const ready=until(v,'loadeddata')
    v.src=url
    await ready
    if(!(v.duration>0 && v.duration<=15))throw Error('请选择不超过 15 秒的 Live 视频部分或短片')
    const sheet=makeSheet(v.videoWidth,v.videoHeight)
    for(let i=0;i<36;i++){
      if(i){
        const ready=until(v,'seeked')
        v.currentTime=i*v.duration/36
        await ready
      }
      sheet.put(v,i)
    }
    return sheet.result()
  }finally{
    v.removeAttribute('src')
    v.load()
    URL.revokeObjectURL(url)
  }
}

export function LiveFields({s,c,i,change,patch,notify,opening=false}){
  const [busy,setBusy]=useState(false)
  const active=useRef()
  useEffect(()=>{active.current=s;return ()=>{active.current=null}},[s])
  const live=s.segments[i].live
  const hook=s.hook??[]
  const insertions=opening?[]:cuts(s)
  const seconds=b=>(b*60/c.bpm).toFixed(1)
  function update(fields){patch({live:{...live,...fields}})}
  async function load(file,audio=false) {
    if(!file)return
    setBusy(true)
    try {
      if(audio) {
        const music=await fileData(file,'audio')
        if(active.current===s)update({music})
        else notify('脚本已切换，请重新选择插曲')
        return
      }
      let pic
      if(file.type==='image/gif')pic=await readGif(file)
      else if(file.type.startsWith('video/')||/\.(mov|mp4|webm)$/i.test(file.name))pic=await readMotion(file)
      else pic={src:await fileData(file,'image')}
      await prepareLive({hook:[pic],segments:[]})
      if(active.current!==s)return notify('脚本已切换，请重新选择图片')
      if(opening)change({hook:[...hook,pic],introBeats:s.introBeats||14})
      else patch({live:{...(live??{transition:'slideLeft',holdBeats:2}),...(live?.transition==='bottomDeck'?{transition:'slideLeft'}:{}),beats:live?.beats??8,motion:undefined,lines:undefined,frames:undefined,...pic}})
    }catch(err){notify(err.message)}finally{setBusy(false)}
  }
  const pick=(title,audio=false)=><label>{title}<input type="file" disabled={busy}
    accept={audio?'audio/*':'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,.mov'}
    onChange={ev=>{load(ev.target.files[0],audio);ev.target.value=''}}/></label>
  if(opening)return <div className="fields">
    {hook.length<3&&pick('前三秒梗图 · 依次加 1–3 张')}
    <small>按添加顺序从首帧轮换，片头不足三秒时提前结束。选取短片可保留画面动作。</small>
    {hook.map((pic,j)=><div className="row" key={j}>
      <img alt="" width="44" height="44" style={{objectFit:'contain'}} src={pic.src}/><strong>第 {j+1} 张 · {pic.frames?'动态':'静图'}</strong>
      <button disabled={busy} onClick={()=>change({hook:hook.length>1?hook.filter((_,k)=>k!==j):undefined})}>移除</button>
    </div>)}
  </div>
  return <details>
    <summary>名场面 · {live?'本段后停留 '+seconds(live.beats)+' 秒':'全片 '+insertions.length+' 处'}</summary>
    <div className="fields">
      <small>本段收盘后插入，后续自动顺延。建议全片 3–4 处，当前增加 {seconds(insertions.reduce((sum,t)=>sum+t.live.beats,0))} 秒。</small>
      {pick(busy?'正在处理…':live?'替换画面':'插入静图或 Live 视频')}
      <small>支持 PNG、JPG、WebP 静图、GIF，或 15 秒内的视频。实况照片请选择 MOV 视频部分，均匀取 36 帧，不带原声。</small>
      {live&&<>
        <label>进出方式<select value={live.transition??''} onChange={ev=>update({transition:ev.target.value||undefined,holdBeats:ev.target.value?2:undefined,beats:Math.max(ev.target.value==='bottomDeck'?12:ev.target.value?5:4,live.beats)})}>
          {live.motion==='deck'&&<option value="bottomDeck">底部抽牌展开</option>}
          <option value="slideLeft">左侧弹入收回</option>
          <option value="">淡入淡出</option>
        </select></label>
        {live.transition&&<label>回场停顿<select value={live.holdBeats??1} onChange={ev=>update({holdBeats:+ev.target.value,beats:live.beats-(live.holdBeats??1)+Number(ev.target.value)})}>
          <option value={1}>一拍</option>
          <option value={2} disabled={live.beats-(live.holdBeats??1)>30}>两拍</option>
        </select></label>}
        <label>停留拍数<select value={live.beats} onChange={ev=>update({beats:+ev.target.value})}>
          {[...new Set([4,6,8,10,12,16,live.beats])].filter(b=>b>=(live.transition==='bottomDeck'?9:3)+(live.holdBeats??1)).sort((a,b)=>a-b).map(b=><option key={b} value={b}>{b} 拍 · {seconds(b)} 秒</option>)}
        </select></label>
        {live.motion?live.lines.map((value,j)=><label key={j}>分镜字幕 {j+1}<input maxLength={36} value={value}
          onChange={ev=>update({lines:live.lines.map((line,k)=>j===k?ev.target.value:line)})}/></label>):<label>短句（可留空）<input maxLength={30} value={live.caption??''} onChange={ev=>update({caption:ev.target.value})}/></label>}
        {pick(live.music?'替换插曲':'可选插曲 · 从文件开头淡入',true)}
        <small>无插曲时轻放上一小节。插曲过短会回到底乐，之后原曲接着走。全局无配乐时静音。</small>
        {live.music&&<>
          <label>插曲提前进入的拍数<input type="number" min="0" max={s.segments[i].beats} step="any" value={live.leadBeats??0}
            onChange={ev=>update({leadBeats:Math.min(s.segments[i].beats,Math.max(0,+ev.target.value))})}/></label>
          <button disabled={busy} onClick={()=>update({music:undefined,leadBeats:undefined})}>移除插曲</button>
        </>}
        <button disabled={busy} onClick={()=>patch({live:undefined})}>移除名场面</button>
      </>}
    </div>
  </details>
}
