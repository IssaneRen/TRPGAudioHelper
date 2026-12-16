import React, {useEffect, useRef, useState} from 'react'
import {ArrowLeft, Download, Trash2, Pause, Play, ChevronLeft, ChevronRight, Film} from 'lucide-react'
import {FileButton} from './Controls'
import {download} from './library'
import {detect, install} from './renderer'
import {fps, pose, addKey, project, checkedTracks, paint, frameAt, lastFrame} from './theater/timeline'
import {avatar, decode, openVideo, release, exportMovie} from './theater/media'
import './theater/style.css'

const time = frame => [Math.floor(frame / (fps * 60)), Math.floor(frame / fps) % 60, frame % fps]
  .map(n => String(n).padStart(2,'0')).join(':')

export default function Theater({onBack}) {
  const [clip,setClip] = useState(null), [tracks,setTracks] = useState([]), [active,choose] = useState(0)
  const [frame,setFrame] = useState(0), [playing,play] = useState(false), [initial,resize] = useState(.23)
  const [busy,work] = useState(''), [fraction,tick] = useState(0), [env,status] = useState(null)
  const [message,say] = useState(''), [dirty,mark] = useState(false)
  const preview = useRef(), job = useRef()
  const {source,video,file} = clip || {}
  const last = source ? lastFrame(source.duration) : 0
  const track = tracks[active], current = track && pose(track.keys,frame)
  const size = current?.size ?? initial
  const baseName = file?.name.replace(/\.[^.]+$/, '') + '-小剧场'

  useEffect(() => () => { if (video) release(video) }, [video])
  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => {
    if (!dirty) return
    const warn = event => {event.preventDefault();event.returnValue = ''}
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  },[dirty])
  useEffect(() => {
    if (!video) return
    let id
    const ctx = preview.current.getContext('2d')
    function refresh() {
      if (video.seeking) return
      const n = frameAt(video.currentTime, source.duration)
      paint(ctx, video, tracks, n)
      setFrame(n)
    }
    function loop() {
      refresh()
      id = requestAnimationFrame(loop)
    }
    const ended = () => { play(false); refresh() }
    video.addEventListener('seeked',refresh)
    video.addEventListener('ended',ended)
    if (playing) loop()
    else refresh()
    return () => {
      cancelAnimationFrame(id)
      video.removeEventListener('seeked',refresh)
      video.removeEventListener('ended',ended)
    }
  },[video,source,tracks,playing])

  const discard = () => !dirty || confirm('当前标注尚未导出，继续会丢失修改。继续吗？')
  function pause() {video?.pause(); play(false)}
  function jump(n) {
    pause()
    n = Math.min(last,Math.max(0,n))
    setFrame(n)
    video.currentTime = n / fps
  }
  function change(next) {mark(next.length > 0);setTracks(next);say('')}
  function edit(keys) {change(tracks.map((t,i) => i === active ? {...t,keys} : t))}
  function place(point) {
    if (!track || busy || video.seeking) return
    pause()
    edit(addKey(track.keys,{x:.5,y:.5,size,visible:true,...current,...point,frame}))
  }
  async function run(label, task) {
    if (busy) return
    pause()
    work(label); say(''); tick(0)
    job.current = new AbortController()
    try { await task(job.current.signal) }
    catch (e) { say(e.name === 'AbortError' ? '已取消导出' : e.message) }
    finally { work('');job.current = null }
  }
  function select(file) {
    if (!discard()) return
    return run('读取本地视频',async signal => {
      const video = await openVideo(file, signal)
      const source = {name:file.name,bytes:file.size,width:video.videoWidth,height:video.videoHeight,duration:video.duration}
      setClip({source,video,file})
      setFrame(0); setTracks([]); choose(0); mark(false)
    })
  }
  function restore(input) {
    if (!discard()) return
    return run('恢复标注',async () => {
      const data = JSON.parse(await input.text())
      const saved = checkedTracks(data,source)
      const loaded = []
      for (const item of saved) loaded.push({...item,image:await decode(item.src)})
      setTracks(loaded);choose(0);mark(false);jump(0)
    })
  }
  function save() {
    const blob = new Blob([JSON.stringify(project(source,tracks))],{type:'application/json'})
    download(blob,baseName+'.json')
    mark(false)
  }
  const ready = tracks.some(t => t.keys.some(k => k.visible))
  function render() {
    run('本机导出',async signal => {
      const check = await detect({silent:true})
      status(check)
      if (!check.installed || !check.supported) return
      const mp4 = await exportMovie(file,tracks,signal,tick)
      signal.throwIfAborted()
      download(mp4,baseName+'.mp4')
      say('已生成静音 MP4，标注请另存为 JSON')
    })
  }
  const selectVideo = <FileButton read={select} notify={say} accept="video/*">{clip?'更换视频':'选择本地视频'}</FileButton>
  return <div className="theater">
    <header>
      <button disabled={!!busy} onClick={() => {if(discard()) onBack()}}><ArrowLeft/>工作室</button>
      <strong className="grow">同人小剧场{dirty?' *':''}</strong>
      <small>仅本机处理 · 静音</small>
    </header>
    <fieldset disabled={!!busy} className={clip?'theater-work':'theater-start'}>
      {!clip ? <div>
        <Film/><h2>给视频里的角色换头像</h2>
        <p>选择视频和头像，点击画面标出位置。<br/>只需标注动作变化的帧，中间位置会自动补齐。</p>
        {selectVideo}
        <p>恢复标注时，请先选择原视频。素材始终保留在本机。</p>
      </div> : <>
        <section className="theater-player">
          <div className="row"><strong className="grow">{file.name}</strong>
            <small>{source.width} × {source.height} · {fps} fps</small></div>
          <div className="theater-preview">
            <canvas ref={preview} width={source.width} height={source.height} aria-label="点击画面标记头像中心"
              style={{width:'min(100cqw, '+100*source.width/source.height+'cqh)'}}
              onClick={e => {
                if (!track) return say('先添加角色头像，再点选画面')
                const r = e.currentTarget.getBoundingClientRect()
                const clamp = x => Math.max(0,Math.min(1,x))
                place({x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)})
              }}/>
          </div>
          <div className="theater-scrub">
            {track?.keys.map(k => <i key={k.frame} style={{left:(k.frame/Math.max(1,last)*100)+'%',background:k.visible?'var(--lime)':'#e7aa83'}}/>)}
            <input type="range" aria-label="视频帧" min="0" max={last} step="1" value={frame} onChange={e => jump(+e.target.value)}/>
          </div>
          <div className="row">
            <button aria-label="上一帧" onClick={() => jump(frame-1)}><ChevronLeft/></button>
            <button className="play" aria-label={playing?'暂停':'播放'} onClick={async () => {
              if (playing) return pause()
              if (frame === last) jump(0)
              try {await video.play();play(true)} catch(e){say(e.message)}
            }}>{playing?<Pause/>:<Play/>}</button>
            <button aria-label="下一帧" onClick={() => jump(frame+1)}><ChevronRight/></button>
            <span className="time grow">{time(frame)} / {time(last)}</span>
            {selectVideo}
          </div>
        </section>
        <aside className="theater-controls">
          <div className="block">
            <div className="row wrap"><h3 className="grow">角色 · {tracks.length}</h3>
              <FileButton accept="image/png,image/jpeg,image/webp" notify={say} read={input => run('读取头像', async () => {
                const next = await avatar(input)
                change([...tracks,next]);choose(tracks.length)
              })}>添加头像</FileButton></div>
            {!track ? <p>建议选择透明 PNG。一个角色对应一条标注轨道，后添加的角色显示在上层。</p> : <>
              <div className="row wrap">{tracks.map((t,i) => <button key={i} title={t.name}
                className={active===i?'active':''} onClick={() => {pause();choose(i)}}>
                <img src={t.src} alt=""/>{t.name.slice(0,10)}</button>)}</div>
              <label>头像尺寸 · 短边的 {Math.round(size*100)}%
                <input type="range" min="2" max="100" value={Math.round(size*100)} onChange={e => {
                  const val = +e.target.value / 100
                  resize(val)
                  if (current) place({size:val})
                }}/>
              </label>
              <div className="row wrap">
                <button disabled={!current} onClick={() => place({visible:false})}>从此帧隐藏</button>
                <button onClick={() => {
                  if (!track.keys.length || confirm('移除当前角色和这条轨道上的全部标注？')) {
                    change(tracks.filter((_,i) => i !== active));choose(0)
                  }
                }}><Trash2/>移除角色</button>
              </div>
              <p>点画面标记头像中心，拖动进度条继续标注。两帧间自动移动、缩放。切镜头时先隐藏，再点击画面让角色重新出现。</p>
              <h3>关键帧 · {track.keys.length}</h3>
              <div className="theater-keys">{track.keys.map(k => <div className="row" key={k.frame}>
                <button className={'grow '+(k.frame===frame?'active':'')} onClick={() => jump(k.frame)}>
                  {time(k.frame)} · {k.visible?'显示 '+Math.round(k.size*100)+'%':'隐藏'}</button>
                <button aria-label={'删除关键帧 '+time(k.frame)} onClick={() => edit(track.keys.filter(other => k!==other))}><Trash2/></button>
              </div>)}</div>
            </>}
          </div>
          <div className="block">
            <div className="row"><FileButton read={restore} notify={say}>恢复标注</FileButton>
              <button disabled={!tracks.length} onClick={save}><Download/>保存标注</button></div>
            <small>JSON 内含头像和关键帧。请另外保留原视频。</small>
            {env && <p>{env.message}</p>}
            {env?.supported && !env.installed && <button onClick={() => run('安装本机编码包',async () => status(await install({silent:true})))}>安装本机编码包</button>}
            <button className="primary" disabled={!ready} onClick={render}><Download/>检测环境并导出静音 MP4</button>
          </div>
        </aside>
      </>}
    </fieldset>
    {busy && <div className="shade"><div className="dialog" role="status">
      <h3>{busy}…</h3>
      {busy==='本机导出' && <div className="row"><progress value={fraction} max={1}/>{Math.round(100*fraction)}%
        <button onClick={() => job.current?.abort()}>取消导出</button></div>}
    </div></div>}
    {message && <button role="alert" className="toast" onClick={() => say('')}>{message} ×</button>}
  </div>
}
