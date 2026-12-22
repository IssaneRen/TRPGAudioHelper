import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, Gift, LockKeyhole, Music2, Plus, Sparkles, TreePine, Users, VolumeX } from 'lucide-react'
import '@fontsource/great-vibes/latin-400.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import { ApiError, request, type Directory, type Detail } from './api'
import { Avatar, Modal, ThemePicker } from './ui'
import { createMusic } from './music'
import { Room } from './room'
import './style.css'

const currentTree=()=>new URLSearchParams(location.search).get('tree')||''
const music=createMusic()

function Lobby({directory,enter,notify,refresh}:{directory:Directory;enter:(id:string)=>void;notify:(s:string)=>void;refresh:()=>void}) {
  const {trees,me}=directory
  const mine=trees.find(t=>t.owner.id===me.id)
  const [filter,setFilter]=useState(false)
  const [creating,setCreating]=useState(false)
  const [theme,setTheme]=useState('gold')
  const [busy,setBusy]=useState(false)
  const rows=filter?(mine?[mine]:[]):trees
  async function create(){
    if(busy)return
    setBusy(true)
    try {
      const tree=await request<Detail>('',me.id,{theme},'POST')
      enter(tree.id)
    } catch(e) {
      setBusy(false)
      if(e instanceof ApiError && [401,403,409].includes(e.status)){setCreating(false);refresh()}
      notify((e as Error).message)
    }
  }
  const action=mine?
    <button className="gold-btn" onClick={()=>enter(mine.id)}><TreePine size={18}/>进入我的圣诞树<ArrowRight size={17}/></button>:
    <button className="gold-btn" onClick={()=>setCreating(true)}><Plus size={18}/>创建我的圣诞树</button>
  return <main className="lobby">
    <div className="hero">
      <div className="wrap">
        <div className="script">Merry Christmas</div>
        <h1>圣诞树下</h1>
        <p>挂一份心意，拆一份惊喜。</p>
        {action}
      </div>
    </div>
    <section className="wrap directory" aria-label="圣诞树林">
      <nav>
        <button aria-pressed={!filter} onClick={()=>setFilter(false)}>全部圣诞树 <sup>{trees.length}</sup></button>
        <button aria-pressed={filter} onClick={()=>setFilter(true)}>我的圣诞树</button>
        <span className="flourish" aria-hidden="true">✧ ✦ ✧</span>
      </nav>
      {rows.map(t=><button className={'row '+t.theme} key={t.id} disabled={!t.canEnter} onClick={()=>enter(t.id)}>
        <span className="ornament"><Avatar who={t.owner}/></span>
        <span className="summary"><strong>{t.owner.nickname}的圣诞树</strong>
          <span><Users/>{t.memberCount} 人<i/><Gift/>{t.giftCount} 份礼物</span>
        </span>
        <span className={'state '+(t.drawing?'lit':'')}>{t.drawing?<><Sparkles/>抽奖中</>:<>收集中</>}</span>
        <span className="entrance">{t.canEnter?<><span>进入</span><ArrowRight/></>:<><LockKeyhole/><span>仅限受邀</span></>}</span>
      </button>)}
      {!rows.length && <div className="empty"><TreePine size={30}/>
        <h2>{filter?'还没有自己的圣诞树':'等待第一棵圣诞树亮起'}</h2>
        <p>种下一棵树，邀请朋友一起来交换礼物。</p>
      </div>}
    </section>
    {creating && <Modal title="创建我的圣诞树" busy={busy} close={()=>setCreating(false)}>
      <h2>{me.nickname}的圣诞树</h2>
      <p>每人一棵。先挑选一种装扮，之后也可以更换。</p>
      <ThemePicker value={theme} select={setTheme}/>
      <button className="gold-btn" disabled={busy} onClick={create}><TreePine size={18}/>{busy?'正在点亮…':'点亮我的圣诞树'}</button>
    </Modal>}
  </main>
}

function App(){
  const [id,setId]=useState(currentTree)
  const [data,setData]=useState<Directory>()
  const [failure,setFailure]=useState<ApiError>()
  const [playing,setPlaying]=useState(false)
  const [tip,setTip]=useState('')
  const [key,setKey]=useState(0)
  const muted=useRef(false)
  const timer=useRef<number>(0)
  const notify=useCallback((message:string)=>{
    setTip(message)
    clearTimeout(timer.current)
    timer.current=window.setTimeout(()=>setTip(''),3600)
  },[])
  function audio(on:boolean){
    if(on)music.play().catch(()=>{setPlaying(false);notify('暂时无法播放音乐')})
    else music.pause()
    setPlaying(on)
  }
  const back=useCallback(()=>{
    history.pushState({},'',location.pathname)
    setId('')
    setKey(k=>k+1)
  },[])
  function enter(treeId:string){
    if(!muted.current && !playing)audio(true)
    history.pushState({},'','?tree='+encodeURIComponent(treeId))
    setId(treeId)
    window.scrollTo(0,0)
  }
  useEffect(()=>{
    function pop(){setId(currentTree());setKey(k=>k+1)}
    window.addEventListener('popstate',pop)
    return ()=>window.removeEventListener('popstate',pop)
  },[])
  useEffect(()=>{
    let active=true, pending=false
    async function load(){
      if(pending||document.hidden)return
      pending=true
      try{
        const result=await request<Directory>()
        if(active){setData(result);setFailure(undefined)}
      }catch(e){
        if(active)setFailure(e instanceof ApiError?e:new ApiError(0,'连接中断，请重试'))
      }finally{pending=false}
    }
    void load()
    const interval=id?undefined:setInterval(load,10000)
    window.addEventListener('focus',load)
    document.addEventListener('visibilitychange',load)
    return ()=>{
      active=false
      clearInterval(interval)
      window.removeEventListener('focus',load)
      document.removeEventListener('visibilitychange',load)
    }
  },[id,key])
  const login='/account?next='+encodeURIComponent(location.pathname+location.search)
  return <>
    <header className="topbar">
      {id?<button onClick={back}><ArrowLeft/>所有圣诞树</button>:<a href="/apps/"><ArrowLeft/>全部应用</a>}
      <div className="tools">
        <button className="sound" onClick={()=>{muted.current=playing;audio(!playing)}} title={playing?'暂停八音盒':'播放八音盒'} aria-pressed={playing}>
          {playing?<Music2/>:<VolumeX/>}八音盒
          {playing&&<i className="notes"><b/><b/><b/></i>}
        </button>
        {data && !failure && <a className="profile" href={login}><Avatar who={data.me}/><span>{data.me.nickname}</span></a>}
      </div>
    </header>
    {failure || !data?<main className="welcome">
      <div className="wrap">
        <div className="script">Merry Christmas</div><h1>圣诞树下</h1>
        {failure?.status===401?<><p>登录后，和朋友一起挂礼物、拆贺卡。</p><a className="gold-btn" href={login}>登录后进入<ArrowRight size={17}/></a></>:
          failure?<><p>{failure.message}</p><button className="gold-btn" onClick={()=>setKey(k=>k+1)}>重新连接</button></>:<p role="status">正在点亮星星…</p>}
      </div>
    </main>:id?<Room key={data.me.id+':'+id} {...{id,me:data.me,back,music,notify}}/>:
    <Lobby key={data.me.id} directory={data} {...{enter,notify}} refresh={()=>setKey(k=>k+1)}/>}
    {tip && <div className="toast" role="status">{tip}</div>}
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
