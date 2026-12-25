import React,{useEffect,useRef,useState} from 'react'
import {ArrowLeft,ChevronLeft,ChevronRight,Download,Music2,Pause,Play,Upload,Check,Save} from 'lucide-react'
import {endpoint,sendFile,validate} from './library'
import {interval,edits,exportConfig,cut} from './map-music'
import './map-music.css'

async function request(actor,body) {
  const r=await fetch(endpoint+'/map-music',{
    method:body?'POST':'GET',cache:'no-store',
    headers:{'x-video-account':actor.id,...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined
  })
  const data=await r.json().catch(()=>null)
  if(!r.ok||!data)throw Error(data?.error||'请检查登录和网络后重试')
  return data
}
const ordinal=i=>String(i+1).padStart(2,'0')
const face=r=><img className={r.crop?'crop':''} src={r.face} alt=""/>
export default function MapMusic({actor}){
  const [base,setBase]=useState(null),[rows,setRows]=useState([]),[index,select]=useState(0)
  const [msg,notify]=useState(''),[busy,wait]=useState(''),[missing,filter]=useState(false)
  const [source,load]=useState(null),[start,seek]=useState(0),[playing,active]=useState(false)
  const [progress,tick]=useState(0), player=useRef(null), timer=useRef(),file=useRef()
  const changes=base?edits(rows,base.config.tiers):{}
  const dirty=Object.keys(changes).length
  function stop(){
    clearInterval(timer.current)
    player.current?.pause();active(false);tick(0)
  }
  useEffect(()=>{
    let live=true
    request(actor).then(doc=>{if(live){setBase(doc);setRows(doc.config.tiers)}})
      .catch(e=>{if(live)notify(e.message)})
    return ()=>{live=false;clearInterval(timer.current);player.current?.pause()}
  },[actor])
  useEffect(()=>{
    if(!dirty&&!source)return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty,source])
  if(!base)return <main className="gate">{msg||'正在读取十六档配乐…'}{msg&&<button onClick={()=>location.reload()}>重试</button>}</main>
  const row=rows[index],config={...base.config,tiers:rows}
  const silent=row.music==='silent',blanks=rows.filter(t=>t.music==='silent').length
  const span=60*config.scripts[0].segments[index].beats/config.bpm
  function edit(patch){
    notify('');setRows(list=>list.map((r,i)=>i===index?{...r,...patch}:r))
  }
  function go(i){
    if(busy||source&&!confirm('还没有采用选好的片段，放弃这次选曲？'))return
    if(source)URL.revokeObjectURL(source.url)
    stop();load(null);select(i);notify('');window.scrollTo(0,0)
    return true
  }
  const before=rows.findLastIndex((r,i)=>i<index&&(!missing||r.music==='silent'))
  const after=rows.findIndex((r,i)=>i>index&&(!missing||r.music==='silent'))
  function showMissing(){
    const first=rows.findIndex(r=>r.music==='silent')
    if(silent||first<0||go(first))filter(true)
  }
  function play(){
    if(playing){stop();return}
    const a=player.current
    if(!source)a.src=row.music
    const offset=source?start:0
    a.currentTime=offset;active(true)
    a.play().catch(()=>{stop();notify('播放失败，请检查音频格式')})
    timer.current=setInterval(()=>{
      tick(Math.max(0,(a.currentTime-offset)/span))
      if(a.currentTime-offset>=span||a.ended)stop()
    },40)
  }
  async function choose(f){
    if(!f)return
    stop();notify('');wait('读取中…')
    try{
      if(f.size>32*1024*1024)throw Error('请选 32 MB 以内的音频')
      const bytes=await f.arrayBuffer()
      const ctx=new OfflineAudioContext(2,1,32000)
      const buffer=await ctx.decodeAudioData(bytes)
      if(buffer.duration<span)throw Error('音频至少需要 '+span.toFixed(2)+' 秒')
      const a=player.current
      if(source)URL.revokeObjectURL(source.url)
      const url=URL.createObjectURL(f)
      a.src=url;a.load()
      load({name:f.name,buffer,url});seek(0)
    }catch(e){notify(e.message||'请使用 MP3、WAV 或 M4A 音频')}
    finally{wait('');file.current.value=''}
  }
  async function adopt(){
    stop();wait('截取中…')
    try{
      const music=await cut(source.buffer,start,span)
      edit({music,cue:source.name.slice(0,132)+' · '+start.toFixed(2)+'s'})
      URL.revokeObjectURL(source.url);load(null)
    }catch(e){notify(e.message)}finally{wait('')}
  }
  async function save(){
    stop();wait('保存中…')
    try{
      validate(exportConfig(config))
      const {revision}=await request(actor,{revision:base.revision,changes})
      setBase({revision,config});notify('已保存到网站 · 版本 '+revision)
    }catch(e){notify(e.message)}finally{wait('')}
  }
  return <main className="mm">
    <div className="mm-bar">
      <a href="./" aria-label="回到视频工作室"><ArrowLeft/></a>
      <div className="grow"><h1>地图配乐</h1><small>{dirty?dirty+' 档未保存':'网站版本 '+base.revision} · {16-blanks}/16 已配乐</small></div>
      <button disabled={!!busy||!!source} onClick={()=>sendFile(exportConfig(config))} aria-label="导出工作室配置"><Download/></button>
      <button className="primary" disabled={!dirty||!!busy||!!source} onClick={save}><Save/>{busy||'保存'}</button>
    </div>
    {msg&&<div role="status">{msg}</div>}
    <div className="mm-body">
      <section style={{'--tone':row.color}}>
        <div className="mm-heading">{face(row)}<div className="grow">
          <small>{ordinal(index)} / 16　{row.group}</small>
          <h2>{row.label} <b>{interval(config,index)}</b></h2>
        </div></div>
        <p>{row.hint}</p>
        <audio ref={player} onEnded={stop}/>
        <div className="mm-caption">{source?source.name:row.cue||(silent?'待配乐':'未命名片段')}</div>
        {source?<label>起点 {start.toFixed(2)} 秒 · 截取 {span.toFixed(2)} 秒
          <input type="range" aria-label="片段起点" min="0" max={source.buffer.duration-span} step=".01" value={start} onChange={e=>{stop();seek(+e.target.value)}}/>
          <div className="mm-line">{[-1,-.1,.1,1].map(n=><button key={n} onClick={()=>{stop();seek(Math.max(0,Math.min(source.buffer.duration-span,start+n)))}}>{n>0?'+':''}{n}s</button>)}</div>
        </label>:<div className="mm-track"><i style={{width:progress*100+'%'}}/></div>}
        <div className="mm-line mm-player">
          <button disabled={before<0||!!busy} onClick={()=>go(before)}><ChevronLeft/>上一档</button>
          <button className="primary" disabled={!!busy||silent&&!source} onClick={play}>{playing?<Pause/>:<Play/>}{playing?'停止':'试听'}</button>
          <button disabled={after<0||!!busy} onClick={()=>go(after)}>下一档<ChevronRight/></button>
        </div>
        <small className="mm-length">{config.bpm} BPM　·　14 拍　·　{span.toFixed(2)} 秒</small>
        <input ref={file} hidden type="file" accept="audio/*,.mp3,.m4a,.wav" onChange={e=>choose(e.target.files[0])}/>
        <div className="mm-line">
          {source?<><button disabled={!!busy} onClick={()=>{stop();URL.revokeObjectURL(source.url);load(null)}}>取消</button><button disabled={!!busy} className="primary" onClick={adopt}><Check/>采用这段</button></>:
            <><button disabled={!!busy} onClick={()=>file.current.click()}><Upload/>{silent?'选择音频':'更换音频'}</button>
            {!silent&&<button disabled={!!busy} onClick={()=>{stop();edit({cue:'',music:'silent'})}}>留空</button>}
            {changes[index]&&<button disabled={!!busy} onClick={()=>{stop();edit(base.config.tiers[index])}}>撤销本档</button>}</>}
        </div>
        <fieldset disabled={!!busy||!!source}>
          <label>曲名或候选曲<input value={row.cue} maxLength={160} placeholder="先记下想用的曲子" onChange={e=>edit({cue:e.target.value})}/></label>
          <label>选曲笔记<textarea rows="2" value={row.memo} maxLength={800} placeholder="想试哪一段？哪里需要调整？" onChange={e=>edit({memo:e.target.value})}/></label>
          <label>等级名称<input value={row.label} maxLength={32} onChange={e=>edit({label:e.target.value})}/></label>
        </fieldset>
        <small>选曲只截取这 14 拍。点保存后，其他设备登录同一管理员账号即可继续编辑。</small>
      </section>
      <aside><div className="mm-tabs"><button aria-pressed={!missing} onClick={()=>filter(false)}>全部 16 档</button><button aria-pressed={missing} onClick={showMissing}>待补 {blanks}</button></div>
        {rows.map((t,i)=>missing&&t.music!=='silent'?null:<button key={i} className="mm-item" aria-pressed={index===i} onClick={()=>go(i)}>
          {face(t)}<span className="grow">{t.label} {changes[i]?'•':''}<small>{t.cue||'待配乐'}</small></span>
          <small>{interval(config,i)}</small>{t.music==='silent'?<span className="mm-empty">缺曲</span>:<Music2/>}
        </button>)}
        {missing&&!blanks&&<p>全部档位都已配乐。</p>}
      </aside>
    </div>
  </main>
}
