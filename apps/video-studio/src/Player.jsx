import React, {useState,useEffect,useRef} from 'react'
import {Play,Pause,Volume2,VolumeX,Maximize2,SkipBack,SkipForward} from 'lucide-react'
import {draw,prepare} from './visual'
import {duration,locate,tier} from './timing'
import {startBeat} from './live'
import {soundtrack} from './audio'
import {mapTiming,mapTypes} from './visual/mapFx'
import {stickerWindow} from './visual/stickers'
import {stamp} from './library'
import {frameSize} from './visual/format'

export function Frame({config,script,seconds,fps=30,size=1080}) {
  const {width,height}=config.format==='map'?{width:size,height:size}:frameSize(script,size)
  // Sample the same frame clock as MP4 export, including the last seek position.
  const lastFrame=Math.max(0,Math.round(duration(config,script)*fps)-1)
  const frame=Math.min(lastFrame,Math.max(0,Math.floor(seconds*fps+1e-7)))
  const ref=useRef()
  useEffect(()=>{
    let active=true
    prepare(config,script).then(()=>{
      if(active) draw(ref.current.getContext('2d'),config,script,frame/fps,fps)
    }).catch(()=>{})
    return ()=>{active=false}
  },[config,script,frame,fps,size])
  return <canvas aria-label="视频画面" ref={ref} width={width} height={height} style={{'--ratio':width/height}}/>
}
export function Player({config,script,index,choose,notify,busy,size,fps}) {
  const [playing,play]=useState(false), [mute,toggle]=useState(false)
  const [loading,wait]=useState(false), [time,setTime]=useState(0)
  const total=duration(config,script)
  const ref=useRef(), audio=useRef(), current=useRef(0), playingIndex=useRef()
  const start=i=>startBeat(script,i)*60/config.bpm
  // Selecting a row lands inside the animation even for a one-beat overlay.
  function previewTime(i,reset=false) {
    const e=script.segments[i]
    const fx=e.fx?.[0]
    if(fx){
      const at=fx.at??0, hit=mapTypes.includes(fx.type)?mapTiming(fx).hit:0
      const span=Math.min(e.beats-at,fx.beats??Infinity)-hit
      if(span>0)return start(i)+(at+hit+Math.min(mapTypes.includes(fx.type) ? .35 : .8,span*.4))*60/config.bpm
    }
    if (reset && !i && config.format==='kline' && !e.sticker) return 0
    const offset=e.sticker ? stickerWindow(e)*.4*60/config.bpm
      : Math.min(reset ? .7 : 1.2,e.beats*(reset?30:24)/config.bpm)
    return start(i)+offset
  }
  function seek(sec){
    play(false)
    current.current=sec
    setTime(sec)
    const i=locate(config,script,sec).index
    playingIndex.current=i
    choose(i)
  }
  useEffect(()=>{
    if(playingIndex.current!==index){
      const sec=previewTime(index)
      current.current=sec
      setTime(sec)
      play(false)
    }
    playingIndex.current=index
  },[index])
  useEffect(()=>{
    play(false)
    const sec=previewTime(index,true)
    current.current=sec
    setTime(sec)
  },[config,script,busy])
  useEffect(()=>()=>{audio.current?.close()},[])
  useEffect(()=>{
    if(!playing) return
    let raf,source,canceled=false
    const ctx=audio.current
    async function run(){
      const offset=current.current>=total-.01?0:current.current
      if(!mute){
        wait(true)
        const buffer=await soundtrack(config,script)
        if(canceled) return
        source=ctx.createBufferSource()
        source.buffer=buffer
        source.connect(ctx.destination)
        source.start(0,offset)
      }
      if(canceled) return
      wait(false)
      const clock=()=>mute?performance.now()/1000:ctx.currentTime
      const zero=clock()-offset
      function step(){
        const t=Math.min(total,clock()-zero)
        current.current=t
        setTime(t)
        const i=locate(config,script,t).index
        if(i!==playingIndex.current){playingIndex.current=i; choose(i)}
        if(t<total) raf=requestAnimationFrame(step)
        else play(false)
      }
      step()
    }
    run().catch(err=>{if(!canceled){play(false);notify(err.message)}})
    return ()=>{canceled=true;source?.stop();cancelAnimationFrame(raf);wait(false)}
  },[playing,config,script,mute])
  function togglePlay(){
    if(!mute && !playing){
      audio.current??=new AudioContext()
      audio.current.resume()
    }
    play(!playing)
  }
  const {width,height}=config.format==='map'?{width:1,height:1}:frameSize(script,size)
  return <div className="player" ref={ref} style={{'--player-ratio':width/height}}>
    <div className="view"><Frame config={config} script={script} seconds={time} size={size} fps={fps}/></div>
    <div className="transport row">
      <button title="上一段" disabled={!index} onClick={()=>seek(start(index-1))}><SkipBack/></button>
      <button className="play" title={playing?'暂停':'播放'} onClick={togglePlay}>{playing?<Pause/>:<Play/>}</button>
      <button title="下一段" disabled={index+1===script.segments.length} onClick={()=>seek(start(index+1))}><SkipForward/></button>
      <span className="time">{loading?'准备配乐…':stamp(time)+' / '+stamp(total)}</span>
      <span className="grow"/>
      {script.segments[index].live&&<button title="跳到本段名场面" onClick={()=>seek((startBeat(script,index)+script.segments[index].beats+script.segments[index].live.beats*.15)*60/config.bpm)}>看插图</button>}
      <button title="回到开头" onClick={()=>seek(0)}>从头</button>
      <button title="切换静音" onClick={()=>toggle(!mute)}>{mute?<VolumeX/>:<Volume2/>}</button>
      <button title="全屏" onClick={()=>document.fullscreenElement?document.exitFullscreen():ref.current.requestFullscreen()}><Maximize2/></button>
    </div>
    <div className="strip">
      {!!script.introBeats&&<i style={{flex:script.introBeats,background:"#bec6bb"}}/>}
      {script.segments.map((s,i)=><React.Fragment key={i}><i className={s.sticker?"has-sticker":undefined} style={{flex:s.beats,background:config.format==='map'?tier(config,s.value).color:s.value>=(script.segments[i-1]?.value??script.opening)?'#fb8172':'#5fd4bb'}}/>{s.live&&<i style={{flex:s.live.beats,background:'#edc36a'}}/>}</React.Fragment>)}
      {!!script.outroBeats&&<i style={{flex:script.outroBeats,background:"#bec6bb"}}/>}
      <input aria-label="播放进度" type="range" min="0" max={total} step=".001" value={Math.min(time,total)} onChange={e=>seek(+e.target.value)}/>
    </div>
  </div>
}
