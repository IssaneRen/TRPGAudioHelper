import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronUp, MailOpen, Users, X } from 'lucide-react'
import { Gift as Box, Hand, LockKeyhole, Palette, PartyPopper, Shuffle, Sparkles, TreePine, UserRoundPlus } from './sketch'
import { ApiError, drawHint, request, type Detail, type Draw, type Gift, type Person } from './api'
import { Avatar, Card, Invite, Modal, Send, ThemePicker } from './ui'
import type { createMusic } from './music'
import type { createScene } from './scene'

type Props={id:string;me:Person;music:ReturnType<typeof createMusic>;back:()=>void;notify:(message:string)=>void}
type Scene=ReturnType<typeof createScene>
type Panel='send'|'people'|'theme'|'drawing'|'history'|'camera'|null

function History({tree,show}:{tree:Detail;show:(d:Draw)=>void}) {
  return <div className="records">
    {tree.draws.map(draw=><div key={draw.giftId}>
      <Avatar who={draw.recipient}/>
      <span><b>{draw.recipient.nickname}</b> 抽到了 <b>{draw.sender.nickname}</b> 的礼物</span>
      {draw.message!==undefined?<button onClick={()=>show(draw)}><MailOpen size={15}/>贺卡</button>:
        <small>{new Date(draw.createdAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</small>}
    </div>)}
    {!tree.draws.length && <p>还没有人拆开礼盒。</p>}
  </div>
}

export function Room({id,me,back,music,notify}:Props) {
  const [tree,setTree]=useState<Detail>()
  const [panel,setPanel]=useState<Panel>(null)
  const [card,setCard]=useState<Draw>()
  const [theme,setTheme]=useState('gold')
  const [busy,setBusy]=useState(false)
  const [spinning,setSpinning]=useState(false)
  const [ready,setReady]=useState(false)
  const [fallback,setFallback]=useState(false)
  const [focused,setFocused]=useState<Gift|null>(null)
  const [scattered,setScattered]=useState(false)
  const [camera,setCamera]=useState(false)
  const [hint,setHint]=useState('')
  const [error,setError]=useState('')
  const [offline,setOffline]=useState(false)
  const [retry,setRetry]=useState(0)
  const host=useRef<HTMLDivElement>(null)
  const video=useRef<HTMLVideoElement>(null)
  const scene=useRef<Scene|undefined>(undefined)
  const latest=useRef(tree)
  const mounted=useRef(true)
  const writing=useRef(false)
  const version=useRef(0)
  const suspended=useRef(false)
  const path='/'+encodeURIComponent(id)
  const close=()=>{setPanel(null);setError('')}
  const consume=useCallback((next:Detail)=>{
    latest.current=next
    setTree(next)
    setOffline(false)
  },[])

  useEffect(()=>{
    mounted.current=true
    let pending=false,alive=true
    async function refresh(){
      if (pending||writing.current||document.hidden)return
      const n=version.current
      pending=true
      try{
        const next=await request<Detail>(path,me.id)
        if(alive && n===version.current) consume(next)
      }catch(e){
        if(!alive || n!==version.current)return
        if(e instanceof ApiError && [401,403,404].includes(e.status)){
          notify(e.message)
          back()
        }else setOffline(true)
      }finally{pending=false}
    }
    void refresh()
    const timer=setInterval(refresh,5000)
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{
      alive=false
      mounted.current=false
      clearInterval(timer)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('focus',refresh)
    }
  },[me.id,path,retry,consume,back,notify])

  const loaded=!!tree
  useEffect(()=>{
    if(!loaded)return
    let disposed=false
    import('./scene').then(({createScene})=>{
      if(disposed || !host.current)return
      const {theme,gifts}=latest.current!
      scene.current=createScene(host.current,{
        theme,gifts,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
        onFocus:setFocused,onScatter:setScattered,onTick:music.tick,onOpen:music.open,
        onUnavailable(){
          setCamera(false)
          setFocused(null)
          setFallback(true)
          scene.current?.dispose()
          scene.current=undefined
        }
      })
      setReady(true)
    }).catch(()=>{
      if(!disposed){setFallback(true);setReady(true)}
    })
    return ()=>{disposed=true;scene.current?.dispose();scene.current=undefined}
  },[loaded,music])
  const visualKey=JSON.stringify(tree?.gifts)
  useEffect(()=>{
    if(latest.current)scene.current?.update(latest.current.theme,latest.current.gifts)
  },[tree?.theme,visualKey])

  suspended.current=!!panel||!!card||spinning
  useEffect(()=>{
    if(!camera || !video.current)return
    const cancel=new AbortController()
    const {signal}=cancel
    function end(text:string){if(!signal.aborted){setCamera(false);notify(text)}}
    function hide(){if(document.hidden)setCamera(false)}
    document.addEventListener('visibilitychange',hide)
    setHint('正在准备手势识别…')
    import('./gestures').then(async({startGestures})=>{
      if(signal.aborted)return
      await startGestures(video.current!,{
        scatter(open){if(!suspended.current)scene.current?.scatter(open)},
        rotate(delta){if(!suspended.current)scene.current?.rotate(delta)},
        focus(x,y){if(!suspended.current)scene.current?.focus(x,y)},
        release(){if(!suspended.current)scene.current?.release()},
        celebrate(){if(!suspended.current)scene.current?.celebrate()},
        status(text){if(!signal.aborted)setHint(text)},ended:end,
      },signal)
    }).catch(e=>end(e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
      ? e.message : '手势暂不可用，仍可拖动和点击。'))
    return ()=>{
      cancel.abort()
      document.removeEventListener('visibilitychange',hide)
      scene.current?.release()
    }
  },[camera,notify])

  async function perform(action:string,body:object) {
    if(writing.current||!tree)return
    writing.current=true
    setBusy(true)
    version.current++
    setError('')
    try{
      if(action==='draw'){
        setSpinning(true)
        scene.current?.release()
        const result=await request<{draw:Draw;tree:Detail}>(path+'/draw',me.id,body,'POST')
        if(!mounted.current)return
        const {draw}=result
        const selected={id:draw.giftId,sender:draw.sender}
        const candidates=tree.gifts.filter(g=>g.sender.id!==me.id).map(g=>g.id)
        try {
          if(scene.current) {
            if(!candidates.includes(selected.id)){
              scene.current.update(tree.theme,[...tree.gifts,selected])
              candidates.push(selected.id)
            }
            await scene.current.draw(selected,candidates)
          } else music.open()
        } finally {
          if(mounted.current){consume(result.tree);setCard(draw)}
        }
      } else {
        const next=await request<Detail>(path+'/'+action,me.id,body,action==='gifts'?'POST':'PUT')
        if(!mounted.current)return
        consume(next)
        if(action==='gift-limit'||action==='remove-gifts')return true
        close()
        if(action==='gifts'){
          scene.current?.release()
          scene.current?.scatter(false)
          music.hang()
          notify(tree.owed?'礼物已补挂':'礼物已挂好，抽奖机会 +1')
        } else if(action==='drawing') {
          if(next.drawing)scene.current?.celebrate()
          notify(next.drawing?'抽奖开始了':'已暂停抽奖，剩余机会保留')
        } else notify(action==='members'?'名单已保存':'装扮已更新')
      }
    } catch(e) {
      if(!mounted.current)return
      if(e instanceof ApiError && [401,403,404].includes(e.status)){
        notify(e.message);back()
      }else{
        const msg=(e as Error).message || '操作未完成，请稍后再试'
        if(panel)setError(msg);else notify(msg)
        setRetry(x=>x+1)
      }
    } finally {
      writing.current=false
      if(mounted.current){setBusy(false);setSpinning(false)}
    }
  }
  if(!tree)return <main className="loading" role="status">{offline?<button onClick={()=>setRetry(x=>x+1)}>暂时无法连接，点此重试</button>:'正在点亮圣诞树…'}</main>
  const edit={tree,me,busy,close,error}
  const last=tree.draws[0]
  const reason=drawHint(tree,me.id)
  return <main className={'room '+tree.theme+(spinning?' drawing':'')}>
    <div className="sky"/>
    <div ref={host} className="stage" aria-label="拖动旋转圣诞树，点击查看礼盒" inert={spinning}/>
    {fallback && <div className="fallback"><div>{tree.gifts.map(g=><Avatar key={g.id} who={g.sender}/>)}</div><small>当前设备使用静态树，仍可交换礼物</small></div>}
    <div className="side" inert={spinning}>
      <div className="caption">Christmas Tree</div>
      <h1>{tree.owner.nickname}的圣诞树</h1>
      <div className="facts"><Users/>{tree.memberCount} 人<i/><Box/>{tree.giftCount} 份礼物</div>
      <button className="faces" onClick={()=>setPanel('people')} aria-label={tree.canManage?'邀请朋友':'查看成员'}>
        {tree.members.slice(0,5).map(p=><Avatar who={p} key={p.id}/>)}
        {tree.memberCount>5 && <span>+{tree.memberCount-5}</span>}
        {tree.canManage && <span><UserRoundPlus size={15}/>邀请</span>}
      </button>
      {tree.canManage?<button className="mode" disabled={busy} onClick={()=>setPanel('drawing')}>
        <PartyPopper/>{tree.drawing?'暂停抽奖':'开启抽奖'}</button>:
        <span className="mode">{tree.drawing?'抽奖中':'礼物收集中'}</span>}
    </div>
    <div className="rail" inert={spinning}>
      {tree.canManage && <button title="更换装扮" aria-label="更换装扮" onClick={()=>{setTheme(tree.theme);setPanel('theme')}}><Palette/></button>}
      {!fallback && <>
        <button title="手势互动" aria-label="手势互动" aria-pressed={camera} disabled={!ready} onClick={()=>camera?setCamera(false):setPanel('camera')}><Hand/></button>
        <button title={scattered?'收拢成树':'散开星云'} aria-label={scattered?'收拢成树':'散开星云'} aria-pressed={scattered} disabled={!ready} onClick={()=>scene.current?.scatter(!scattered)}>{scattered?<TreePine/>:<Shuffle/>}</button>
        <button title="放烟花" aria-label="放烟花" disabled={!ready} onClick={()=>scene.current?.celebrate()}><Sparkles/></button>
      </>}
    </div>
    <div className="foot">
      <div className="hint" role="status">{spinning?'星光正在挑选礼物…':offline?'连接中断，正在重试…':focused?focused.sender.nickname+' 的礼盒 · 点击空白处放回':!ready?'点亮星星中…':reason || '抽奖已开启，只会抽到别人送的礼物'}</div>
      <div className="actions" inert={spinning}>
        <button className="give" disabled={busy||!tree.canGive} onClick={()=>setPanel('send')}><Box/>送礼</button>
        <button className="primary" disabled={busy||!ready||!!reason} title={reason} onClick={()=>perform('draw',{requestId:crypto.randomUUID()})}>
          {tree.drawing?<Sparkles/>:<LockKeyhole/>}抽礼物 <em>{tree.chances} 次</em>
        </button>
      </div>
      <button className="ledger" disabled={spinning} onClick={()=>setPanel('history')}>
        <span>抽奖记录</span><span>{last?last.recipient.nickname+' 抽到了 '+last.sender.nickname+' 的礼物':'还没有人拆开礼盒'}</span><ChevronUp size={16}/>
      </button>
    </div>
    {camera && <div className="camera"><video muted playsInline ref={video}/><button aria-label="关闭摄像头" onClick={()=>setCamera(false)}><X size={16}/></button><span>{hint}</span></div>}
    {panel==='camera' && <Modal title="手势互动" close={close}>
      <h2>用手势点亮圣诞树</h2>
      <p>张开手掌散开星云，握拳收拢。左右挥手旋转，捏合指尖拉近礼盒，松开归位。双手展开试试烟花。</p>
      <p>开启后在本机识别手势，摄像头画面不会上传。切到后台自动关闭。</p>
      <button className="primary" onClick={()=>{close();setCamera(true)}}>开启摄像头</button>
    </Modal>}
    {panel==='send' && <Send {...edit} send={data=>perform('gifts',data)}/>}
    {panel==='people' && (tree.canManage?<Invite {...edit} save={ids=>perform('members',{ids})}
      manage={perform} clearError={()=>setError('')}/>:
      <Modal title="树下的朋友" close={close}><h2>树下的朋友</h2><div className="members">{tree.members.map(p=><div key={p.id}><Avatar who={p}/>{p.nickname}{p.id===tree.owner.id?' · 树主':''}</div>)}</div></Modal>)}
    {panel==='theme' && <Modal title="更换装扮" close={close} busy={busy}>
      <h2>更换装扮</h2><ThemePicker value={theme} select={setTheme}/><p role="alert">{error}</p>
      <button className="primary" disabled={busy} onClick={()=>perform('theme',{theme})}>更换装扮</button>
    </Modal>}
    {panel==='drawing' && <Modal title="抽奖模式" close={close} busy={busy}>
      <h2>{tree.drawing?'暂停抽奖？':'开启抽奖？'}</h2>
      <p>{tree.drawing?'大家依然可以送礼，未使用的机会会保留。':'每送出一份礼物，就能抽一次。只会抽到别人的礼物，开启后依然可以继续送礼。'}</p>
      <p role="alert">{error}</p>
      <button className="primary" disabled={busy} onClick={()=>perform('drawing',{drawing:!tree.drawing})}>{tree.drawing?'确认暂停':'确认开启'}</button>
    </Modal>}
    {panel==='history' && <Modal title="抽奖记录" close={close}><h2>抽奖记录</h2>
      <History tree={tree} show={draw=>{close();setCard(draw)}}/></Modal>}
    {card && <Card draw={card} close={()=>setCard(undefined)}/>}
  </main>
}
