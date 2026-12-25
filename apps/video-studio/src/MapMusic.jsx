import React,{useEffect,useRef,useState} from 'react'
import {ArrowLeft,ChevronLeft,ChevronRight,Download,Pause,Play,Upload,Check,Save} from 'lucide-react'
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
  const [editing,showEditor]=useState(false),[chain,sequence]=useState(false)
  const listTop=useRef(0)
  const changes=base?edits(rows,base.config.tiers):{}
  const dirty=Object.keys(changes).length
  function stop(){
    clearInterval(timer.current);timer.current=null
    player.current?.pause();active(false);sequence(false);tick(0)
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
  function openRow(i){
    listTop.current=window.scrollY
    if(go(i))showEditor(true)
  }
  function back(){
    if(go(index)){
      showEditor(false)
      requestAnimationFrame(()=>window.scrollTo(0,listTop.current))
    }
  }
  function play(i,all=false){
    const same=playing && (all?chain:index===i)
    stop()
    if(same||i<0)return
    const a=player.current
    if(!source)a.src=rows[i].music
    const offset=source?start:0
    const duration=60*config.scripts[0].segments[i].beats/config.bpm
    select(i);sequence(all);active(true);a.currentTime=offset
    const id=setInterval(()=>{
      const elapsed=a.currentTime-offset
      tick(Math.max(0,elapsed/duration))
      if(elapsed>=duration||a.ended){
        const next=all?rows.findIndex((t,j)=>j>i&&t.music!=='silent'):-1
        if(next>=0)play(next,true)
        else stop()
      }
    },40)
    timer.current=id
    a.play().catch(()=>{if(timer.current===id){stop();notify('播放失败，请检查音频格式')}})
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
      {editing?<button disabled={!!busy} onClick={back}><ArrowLeft/>总表</button>:<a href="./" aria-label="回到视频工作室"><ArrowLeft/></a>}
      <div className="grow"><h1>{editing?'编辑配乐':'地图配乐总表'}</h1><small>{dirty?dirty+' 档未保存':'网站版本 '+base.revision} · {16-blanks}/16 已配乐</small></div>
      <button disabled={!!busy||!!source} onClick={()=>sendFile(exportConfig(config))} aria-label="导出工作室配置"><Download/></button>
      {(editing||dirty>0)&&<button className="primary" disabled={!dirty||!!busy||!!source} onClick={save}><Save/>{busy||'保存'}</button>}
    </div>
    {msg&&<div role="status">{msg}</div>}
    <audio ref={player}/>
    {!editing?<div className="mm-list">
      <div className="mm-tabs">
        <button aria-pressed={!missing} onClick={()=>{stop();filter(false)}}>全部 {rows.length} 档</button>
        <button aria-pressed={missing} onClick={()=>{stop();filter(true)}}>待补 {blanks}</button>
        <button disabled={!chain&&blanks===rows.length} onClick={()=>{filter(false);play(rows.findIndex(t=>t.music!=='silent'),true)}}>
          {chain?<Pause/>:<Play/>}{chain?'停止连听':'依次试听'}
        </button>
      </div>
      <div className="mm-grid mm-columns"><span>头像 · 等级</span><span>分值</span><span>配乐</span><span>操作</span></div>
      {rows.map((t,i)=>{
        const empty=t.music==='silent', on=playing&&index===i
        if(missing&&!empty)return null
        return <div className={'mm-grid mm-item'+(on?' listening':'')} key={i}>
          <div className="mm-level">{face(t)}<b>{t.label}{changes[i]?' •':''}</b></div>
          <strong>{interval(config,i)}</strong>
          <div className="mm-song">
            {empty?<span className="mm-empty">待配乐{t.cue?' · '+t.cue:''}</span>:t.cue||'未命名片段'}
            {on&&<div className="mm-track"><i style={{width:progress*100+'%'}}/></div>}
          </div>
          <div className="mm-actions">
            {!empty&&<button className="mm-listen" aria-label={(on?'停止':'试听')+t.label} onClick={()=>play(i)}>{on?<Pause/>:<Play/>}<span>{on?'停止':'试听'}</span></button>}
            <button aria-label={'编辑'+t.label} onClick={()=>openRow(i)}>编辑</button>
          </div>
        </div>
      })}
      {missing&&!blanks&&<p>全部档位都已配乐。</p>}
    </div>:<div className="mm-body">
      <section style={{'--tone':row.color}}>
        <div className="mm-heading">{face(row)}<div className="grow">
          <small>{ordinal(index)} / 16　{row.group}</small>
          <h2>{row.label} <b>{interval(config,index)}</b></h2>
        </div></div>
        <p>{row.hint}</p>
        <div className="mm-caption">{source?source.name:row.cue||(silent?'待配乐':'未命名片段')}</div>
        {source?<label>起点 {start.toFixed(2)} 秒 · 截取 {span.toFixed(2)} 秒
          <input type="range" aria-label="片段起点" min="0" max={source.buffer.duration-span} step=".01" value={start} onChange={e=>{stop();seek(+e.target.value)}}/>
          <div className="mm-line">{[-1,-.1,.1,1].map(n=><button key={n} onClick={()=>{stop();seek(Math.max(0,Math.min(source.buffer.duration-span,start+n)))}}>{n>0?'+':''}{n}s</button>)}</div>
        </label>:<div className="mm-track"><i style={{width:progress*100+'%'}}/></div>}
        <div className="mm-line mm-player">
          <button disabled={before<0||!!busy} onClick={()=>go(before)}><ChevronLeft/>上一档</button>
          <button className="primary" disabled={!!busy||silent&&!source} onClick={()=>play(index)}>{playing?<Pause/>:<Play/>}{playing?'停止':'试听'}</button>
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
    </div>}
  </main>
}
