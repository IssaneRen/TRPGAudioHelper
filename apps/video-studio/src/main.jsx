import React,{useState,useRef,useEffect,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {Image as Picture,ArrowLeft,ArrowUpRight,Clapperboard,Save,CloudUpload,Download,Copy,LockKeyhole,Settings2,ListVideo,Plus,Film,RotateCcw,X,Cpu,FolderOpen,Trash2,GripVertical} from 'lucide-react'
import {cache,api,validate,sha,digest,download,sendFile,copyScript,blank,fresh,reconcile,stamp} from './library'
import {duration,tier} from './timing'
import {tracks} from './audio'
import {originalTrack,playbackConfig,withNewId} from './score'
import {CoverPanel} from './CoverPanel'
import {Frame,Player} from './Player'
import {FileButton,Settings,Segment} from './Controls'
import {detect,install,render} from './renderer'
import './style.css'

const formats={kline:'人生 K 线图',map:'地图几何冲刺'}
const unsaved=()=>confirm('还有未保存的修改。放弃修改并继续？')
function App(){
  const [session,set]=useState(null), [error,fail]=useState('')
  useEffect(()=>{
    let live=true
    async function check(){
      try{
        const user=await fetch('/site-api/api/account/me',{cache:'no-store'})
        if(!user.ok) {fail('登录已失效，请重新登录');return}
        const profile=await user.json()
        if(profile.id!==session.actor.id || (profile.role==='admin')!==session.actor.admin)
          fail('账号已更换，请刷新页面')
      }catch{/* Keep the local draft accessible offline. Server operations recheck the session. */}
    }
    if(!session) api().then(async data=>{
      const local=await cache(data.actor.id).catch(()=>({last:{},docs:[]}))
      if(live)set({...data,local})
    }).catch(err=>fail(err.auth?'请先登录后再进入视频·创作':err.message))
    else {
      window.addEventListener('focus',check)
      window.addEventListener('pageshow',check)
      window.addEventListener('storage',check)
    }
    return ()=>{live=false;window.removeEventListener('focus',check);window.removeEventListener('pageshow',check);window.removeEventListener('storage',check)}
  },[session])
  if(error||!session)return <main className="gate"><Clapperboard/><h2>{error||'正在载入工作室…'}</h2>
    {error&&<a href="/account">前往账号中心 →</a>}</main>
  return <Studio {...session}/>
}

function Studio({actor,docs,local}){
  const [remote,cloud]=useState(docs),[drafts,store]=useState(local)
  const [base,setBase]=useState(null),[c,set]=useState(null)
  const [sid,script]=useState(''),[i,index]=useState(0),[tab,panel]=useState('script')
  const [modal,show]=useState(''),[message,say]=useState(''), [env,status]=useState(null)
  const [receipt,proof]=useState(null), [busy,work]=useState(''),[progress,tick]=useState(0)
  const [size,resize]=useState(1080), [fps,rate]=useState(30)
  const timer=useRef(), controller=useRef(), drag=useRef(), row=useRef()
  const admin=actor.admin
  const primary=f=>remote.find(d=>d.primary&&d.config.format===f)
  const server=id=>remote.find(d=>d.config.id===id)
  const mine=id=>drafts.docs.find(d=>d.config.id===id)
  const items=[...remote,...drafts.docs.filter(d=>!server(d.config.id))]
  const s=c?.scripts.find(s=>s.id===sid),locked=s?.lock
  const effective=useMemo(()=>playbackConfig(c,s),[c,s])
  const trackLabel=tracks.find(t=>t.id===effective?.music)?.label??'本机音频'
  const map=c?.format==='map'
  const dirty=c!==base?.config && !!c && JSON.stringify(c)!==JSON.stringify(base.config)
  const freshRender=receipt?.config===c&&receipt?.script===s&&!!s
  useEffect(()=>{
    if(!admin||!s||locked||freshRender)return
    let current=true
    try{
      const saved=JSON.parse(localStorage.getItem('video-render:'+actor.id+':'+c.id+':'+s.id))
      if(saved) digest(c,s).then(hash=>{
        if(current&&hash===saved.digest)proof({...saved,config:c,script:s})
      })
    }catch{/* A missing receipt only disables locking until the next render. */}
    return ()=>{current=false}
  },[c,s,admin,locked,freshRender])
  function notify(msg){say(msg);clearTimeout(timer.current);timer.current=setTimeout(()=>say(''),5000)}
  function alertError(error){
    if(error.auth)location.reload()
    else notify(error.name==='AbortError'?'已取消生成':error.message||'操作失败')
  }
  async function check(installing=false){
    work(installing?'正在安装编码组件':'正在检测')
    try{status(await (installing?install():detect()))}
    catch(err){status({message:err.message});notify(err.message)}
    finally{work('')}
  }
  useEffect(()=>{check()},[])
  useEffect(()=>{
    const warn=e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty,busy])
  useEffect(()=>{
    // 只滚动段落列表，避免窄屏播放时把上方的预览区推离视口。
    const item=row.current, list=item?.parentElement
    if(!list) return
    const {top,bottom}=item.getBoundingClientRect()
    const bounds=list.getBoundingClientRect()
    if(top<bounds.top) list.scrollTop+=top-bounds.top
    else if(bottom>bounds.bottom) list.scrollTop+=bottom-bounds.bottom
  },[i,sid])
  function select(id){
    script(id);index(0);panel('script')
  }
  function open(doc){
    if(dirty&&!unsaved())return
    const d=reconcile(doc,server(doc.config.id))
    setBase(d);set(d.config);select(d.config.scripts[0].id);show('');proof(null)
  }
  function enter(f){
    const last=drafts.last[f]
    open(mine(last)||mine(primary(f).config.id)||primary(f))
  }
  async function save(doc={config:c,revision:base.revision},published=false){
    validate(doc.config)
    const id=doc.config.id
    const next={last:{...drafts.last,[doc.config.format]:id},docs:[...drafts.docs.filter(d=>d.config.id!==id),doc]}
    await cache(actor.id,next)
    store(next);setBase(doc)
    if(published)set(doc.config)
    notify(published?'已更新服务器内置版本':'已保存到此浏览器')
  }
  async function publish(lock=false){
    if(!admin||busy)return
    try{
      validate(c)
      if(lock&&(!freshRender||locked))throw Error('请先生成当前版本的视频')
      if(!confirm(lock?'将整份配置和所有脚本同步到服务器，并永久锁定当前脚本。锁版后只能复制修改。继续？':'把整份配置、所有脚本和所选素材保存到服务器，并设为该形式默认配置？所有登录用户都可读取。'))return
      work('正在写入内置库')
      const data=await api(actor,{config:c,revision:base.revision,primary:!lock,
        lock:lock?{scriptId:s.id,digest:receipt.digest,videoHash:receipt.videoHash}:undefined})
      cloud(data.docs)
      const doc=data.docs.find(d=>d.config.id===c.id)
      setBase(doc);set(doc.config)
      if(!lock&&freshRender)proof({...receipt,config:doc.config,script:doc.config.scripts.find(x=>x.id===sid)})
      try{await save(doc,true)}catch{notify('服务器已保存。本机缓存空间不足，请导出配置。')}
      if(lock)panel('script')
    }catch(err){alertError(err)}finally{work('')}
  }
  function edit(patch){set({...c,...patch})}
  function change(patch){
    if(!locked)edit({scripts:c.scripts.map(x=>x===s?{...x,...patch}:x)})
  }
  function patch(data){change({segments:s.segments.map((e,j)=>i===j?{...e,...data}:e)})}
  function insert(segment){
    const segments=[...s.segments];segments.splice(i+1,0,segment)
    change({segments});index(i+1);panel('script')
  }
  function move(from,to){
    if(locked||from===to||!Number.isInteger(from))return
    const segments=[...s.segments]
    segments.splice(to,0,...segments.splice(from,1))
    change({segments});index(to)
  }
  function remove(){
    if(!confirm('删除这一段故事？'))return
    change({segments:s.segments.filter((_,j)=>i!==j)})
    index(Math.min(i,s.segments.length-2))
  }
  function addScript(newScript){
    edit({scripts:[...c.scripts,newScript]})
    select(newScript.id)
  }
  function newScript(){addScript({id:fresh(),name:'未命名脚本',geo:'custom',opening:map?0:100,segments:[blank(map)]})}
  function cloneConfig(){
    const config={...c,id:fresh(),name:c.name+' · 副本',scripts:c.scripts.map(x=>withNewId(x,fresh()))}
    set(config);select(config.scripts[0].id);setBase({revision:0,config:null});show('')
  }
  function restore(){
    const doc=primary(c.format)
    if(confirm(map?'用服务器默认参数替换当前配置的音乐、文案和档位？脚本保留。':'恢复默认文案和配置音乐？每份脚本单独设置的配乐和节奏会保留。')){
      set({...doc.config,id:c.id,scripts:c.scripts})
      show('')
    }
  }
  async function imported(file,whole){
    if(file.size>28*1024*1024)throw Error('文件超过 28 MB')
    const data=JSON.parse(await file.text())
    if(data.format&&data.format!==c.format)throw Error('视频形式不匹配')
    if(!whole){
      const {lock,format,...body}=data
      const next=withNewId(body,fresh())
      validate({...c,scripts:[next]})
      addScript(next);show('');return
    }
    const ids=new Set(c.scripts.filter(r=>r.lock).map(r=>r.id))
    const scripts=data.scripts.map(({lock,...r})=>ids.has(r.id)?copyScript(r):r)
    const config={...data,id:c.id,scripts:[...c.scripts.filter(r=>r.lock),...scripts]}
    validate(config)
    if(!confirm('导入将覆盖当前配置和未锁版脚本，保留已锁版原件。继续？'))return
    set(config);select(config.scripts[0].id);show('')
  }
  async function generate(){
    if(busy)return
    controller.current=new AbortController()
    const {signal}=controller.current
    try{
      validate({...effective,scripts:[s]})
      work('本机编码中');tick(0)
      const blob=await render(effective,s,{size,fps,signal,onProgress:tick})
      signal.throwIfAborted()
      const videoHash=await sha(await blob.arrayBuffer())
      signal.throwIfAborted()
      const info={videoHash,digest:await digest(c,s)}
      if(admin&&!locked){
        try{localStorage.setItem('video-render:'+actor.id+':'+c.id+':'+s.id,JSON.stringify(info))}
        catch{/* This session can still lock the version. */}
      }
      proof({config:c,script:s,...info,blob})
      download(blob,s.name+'.mp4')
      show('');notify('视频已生成，已请求浏览器下载')
    }catch(err){alertError(err)}finally{work('');controller.current=null}
  }
  const renderStatus=env?.installed&&env.supported?'本机就绪':env?.supported?'待安装':env?'检查环境':'检测中'
  return <>
    <header>
      <a href="/apps/" title="返回应用目录"><Clapperboard/>视频·创作</a>
      {c&&<><button onClick={()=>{if(!dirty||unsaved()){set(null);setBase(null);proof(null)}}}><ArrowLeft/>切换形式</button>
        <button className="name" onClick={()=>show('library')}><FolderOpen/>{c.name||'未命名配置'}{dirty?' *':''} ▾</button></>}
      <span className="grow"/>
      <button onClick={()=>show('env')} className="devices"><i className={env?.installed?'on':''}/>{renderStatus}</button>
      {c&&<><button data-usage="save" disabled={!!busy} onClick={()=>save().catch(alertError)}><Save/>本机保存</button>
        {admin&&<button disabled={!!busy} onClick={()=>publish()}><CloudUpload/>更新内置</button>}
        <button className="primary" onClick={()=>show('render')}><Film/>生成视频</button></>}
      {!c&&<small>{actor.name} · {admin?'KP':'本机创作'}</small>}
    </header>
    {!c?<main className="home">
      <small>ISSANE　/　VIDEO STUDIO</small>
      <h1>选择视频形式</h1>
      <div className="covers">{Object.entries(formats).map(([f,title],j)=>{
        const config=primary(f).config,script=config.scripts[0]
        const look=playbackConfig(config,script)
        return <button className="cover" key={f} onClick={()=>enter(f)}>
          <div><span>0{j+1}　/　{config.scripts.length} 份内置脚本</span><h2>{title} <ArrowUpRight/></h2>
          <p>{j?'沿着地图逐区推进，用分值切换图标、配乐和特效。':'将人生事件画成涨跌曲线，让每个转折落在节拍上。'}</p></div>
          <Frame config={look} script={script} seconds={duration(look,script)*.57}/>
        </button>
      })}</div>
      <p>草稿保存在此浏览器。清除站点数据前，请先导出配置文件。{admin?'只有点击更新内置或锁版，内容才会同步给其他登录用户。':''}</p>
    </main>:<main className="editor">
      <aside className="stories">
        <div className="block">
          <div className="row"><h3>视频脚本</h3><span className="grow"/><button title="新建脚本" onClick={newScript}><Plus/>新建</button></div>
          <select aria-label="视频脚本" value={sid} onChange={e=>select(e.target.value)}>{c.scripts.map(x=><option key={x.id} value={x.id}>{x.lock?'🔒 ':''}{x.name}</option>)}</select>
          <div className="row">
            <button onClick={()=>addScript(copyScript(s))}><Copy/>复制</button>
            <button onClick={()=>show('script')}><FolderOpen/>导入导出</button>
            <button title="删除脚本" disabled={!!locked||c.scripts.length===1} onClick={()=>{
              if(confirm('删除当前脚本？')){const scripts=c.scripts.filter(x=>x!==s);edit({scripts});select(scripts[0].id)}
            }}><Trash2/></button>
          </div>
        </div>
        <div className="row listhead"><small>故事段落　{String(s.segments.length).padStart(2,'0')}</small><span className="grow"/>
          <button disabled={!!locked} onClick={()=>insert({...blank(map),value:s.segments[i].value})}><Plus/>插入</button></div>
        <div className="rows">{s.segments.map((e,j)=>{
          const rise=e.value-(s.segments[j-1]?.value??s.opening)
          return <button className={i===j?'selected':''} key={j} ref={i===j?row:null} draggable={!locked}
            onDragStart={()=>drag.current=j} onDragEnd={()=>drag.current=null} onDragOver={e=>e.preventDefault()}
            onDrop={()=>move(drag.current,j)} onClick={()=>{index(j);panel('script')}}>
            <GripVertical/><small>{String(j+1).padStart(2,'0')}</small>
            <div><b>{e.title||'未命名'}</b><small>{e.beats} 拍　·　{(e.beats*60/effective.bpm).toFixed(1)} 秒{e.sticker&&<em>贴纸</em>}</small></div>
            <span style={{color:map?tier(effective,e.value).color:rise>=0?'#fa887c':'#55c9b4'}}>{map?tier(effective,e.value).icon:rise>=0?'▲':'▼'}</span>
          </button>
        })}</div>
      </aside>
      <section className="stage">
        <div className="row bar wrap"><small aria-live="polite">{map?formats.map:trackLabel}　/　{effective.bpm} BPM</small><span className="grow"/>
          {!map&&<button onClick={()=>show('cover')}><Picture/>封面</button>}
          {locked?<strong>已锁版 · {locked.at.slice(0,10)}</strong>:<>
            {freshRender&&receipt.blob&&<button onClick={()=>download(receipt.blob,s.name+'.mp4')}><Download/>成片</button>}
            {admin&&<button title="生成当前版本后可锁版" disabled={!freshRender||!!busy} onClick={()=>publish(true)}><LockKeyhole/>锁版</button>}
          </>}
        </div>
        <Player config={effective} script={s} index={i} choose={index} notify={notify} busy={!!modal}/>
        <p>{locked?'正在预览锁版时的配置。复制脚本后可使用当前参数重新编辑。':freshRender?'已生成当前版本':admin?'生成当前脚本后可锁版。锁版会同时保留当时的配置。':'本机编辑 · 视频导出到下载目录'}</p>
      </section>
      <aside className="inspector">
        <div className="row tabs">
          <button className={tab==='script'?'active':''} onClick={()=>panel('script')}><ListVideo/>段落编辑</button>
          <button className={tab==='config'?'active':''} onClick={()=>panel('config')}><Settings2/>视频配置</button>
        </div>
        <div className="details">
        {tab==='config'?<>
          <div className="row"><button onClick={()=>show('library')}><FolderOpen/>管理配置</button><button onClick={restore}><RotateCcw/>恢复默认</button></div>
          {locked&&<p>本页修改仅影响未锁版脚本。</p>}
          <Settings c={c} edit={edit} notify={notify} script={s} playback={effective}
            original={originalTrack(s)} setScore={score=>change({score})}/>
        </>:<Segment key={sid+'-'+i} {...{c:effective,s,i,change,patch,notify,move,insert,remove}}/>}
        </div>
      </aside>
    </main>}
    {modal&&<div className="shade" onMouseDown={e=>{if(!busy&&e.target===e.currentTarget)show('')}}>
      <section className="dialog" role="dialog" aria-modal="true">
        <div className="row"><h2>{{cover:'封面导出',library:'管理视频配置',script:'脚本文件',env:'本机渲染环境',render:'生成视频'}[modal]}</h2><span className="grow"/>
          <button disabled={!!busy} title="关闭" onClick={()=>show('')}><X/></button></div>
        {modal==='cover'?<CoverPanel script={s} change={change} notify={notify}/>:modal==='library'?<>
          <p>每份配置包含独立的参数和多份脚本。星号表示有未保存的修改。</p>
          {items.filter(d=>d.config.format===c.format).map(d=>{
            const local=mine(d.config.id),r=server(d.config.id)
            return <div className="row entry" key={d.config.id}>
              <div className="grow">{(local||r).config.name}{r?.primary?' · 默认':''}{local&&r&&local.revision!==r.revision&&<small> 内置已更新</small>}</div>
              {local&&<button onClick={()=>open(local)}>本机版</button>}
              {r&&<button onClick={()=>open(r)}>内置版</button>}
            </div>
          })}
          <div className="row wrap"><button onClick={cloneConfig}><Copy/>另存新配置</button>
          <button onClick={()=>sendFile(c)}><Download/>导出配置</button>
          <FileButton notify={notify} read={f=>imported(f,true)}>导入覆盖</FileButton>
          <button onClick={restore}><RotateCcw/>恢复默认</button></div>
        </>:modal==='script'?<>
          <p>导入单份 JSON 作为新脚本，保留原件。锁版状态不会随文件导入。</p>
          <div className="row"><button onClick={()=>sendFile({...withNewId(s,s.id),format:c.format})}><Download/>导出当前脚本</button>
          <FileButton notify={notify} read={f=>imported(f,false)}>导入脚本</FileButton></div>
        </>:<>
          <p><Cpu/> {env?.message||'正在读取本机能力…'}</p>
          <p>编码组件安装在当前浏览器。在本机完成画面、配乐及 MP4 合成，完成前请保持此页打开。</p>
          <div className="row wrap"><button disabled={!!busy} onClick={()=>check()}>一键检测</button>
            <button className={env?.installed?'':'primary'} disabled={!!busy||!env?.supported} onClick={()=>check(true)}>{env?.installed?'修复安装':'一键安装'}</button></div>
          {modal==='render'&&<>
            <h3>{s.name}　·　{stamp(duration(effective,s))}</h3>
            {!map&&<p>{trackLabel}　·　{effective.bpm} BPM</p>}
            <div className="split">
              <select aria-label="画幅" value={size} disabled={!!busy} onChange={e=>resize(+e.target.value)}>{[540,720,1080].map(n=><option key={n} value={n}>{n} × {n}</option>)}</select>
              <select aria-label="帧率" value={fps} disabled={!!busy} onChange={e=>rate(+e.target.value)}>{[24,30,60].map(n=><option key={n} value={n}>{n} FPS</option>)}</select>
            </div>
            {tracks.find(t=>t.credit&&(effective.music===t.id||effective.music==='tier'&&effective.tiers.some(x=>x.music===t.id)))?.credit&&
              <p>{tracks.find(t=>t.credit).credit}</p>}
            {!busy&&<button className="primary" disabled={!env?.installed||!env.supported} data-usage="render" onClick={generate}>开始渲染并下载 MP4</button>}
          </>}
          {busy&&<div className="row">{busy}{controller.current&&<><progress max="1" value={progress}/>{Math.round(progress*100)}% <button onClick={()=>controller.current.abort()}>取消</button></>}</div>}
        </>}
      </section>
    </div>}
    {busy&&!modal&&busy==='正在写入内置库'&&<div className="shade" role="status">{busy}…</div>}
    {message&&<div className="toast" role="status">{message}</div>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
