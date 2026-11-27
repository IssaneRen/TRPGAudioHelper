import { useState } from 'react'
import { uid, useApp } from '../store'
import type { Book, OutlineEvent } from '../types'

const steps = ['定世界', '排主线', '试 IF 线', '写正文']
function firstStage(book:Book) {
  if (!book.outline.stages.length) book.outline.stages.push({ id:uid('s'), name:'开篇' })
  return book.outline.stages[0].id
}

export default function StudioGuide() {
  const book=useApp(s=>s.book)!, update=useApp(s=>s.updateBook), setView=useApp(s=>s.setView)
  const step=book.guideStep??0
  const [world,setWorld]=useState(book.idea??''),[place,setPlace]=useState('')
  const [event,setEvent]=useState(''),[condition,setCondition]=useState(''),[alternative,setAlternative]=useState('')
  const [from,setFrom]=useState(''),[notice,say]=useState('')
  const main=book.outline.threads.find(t=>t.kind==='main')??book.outline.threads.find(t=>t.name==='主线')
  const mainEvents=book.outline.events.filter(e=>e.threadId===main?.id)
  const origin=book.outline.events.find(e=>e.id===from)??mainEvents.at(-1)??book.outline.events[0]
  const forks=book.outline.threads.filter(t=>t.kind==='if')
  function jump(to:number){say('');update(d=>{d.guideStep=to},{immediate:true})}
  function saveWorld(){
    update(d=>{
      d.idea=world.trim()
      if(place.trim()&&!d.entities.some(e=>e.kind==='place'&&e.name===place.trim()))d.entities.push({id:uid('p'),kind:'place',name:place.trim()})
      d.guideStep=1
    },{immediate:true});setPlace('');say('世界设定已保存。')
  }
  function addMain(){
    if(!event.trim())return
    update(d=>{
      const thread=main??{id:uid('t'),name:'主线',kind:'main' as const}
      if(!main)d.outline.threads.push(thread)
      const previous=d.outline.events.filter(e=>e.threadId===thread.id).at(-1)
      const next:OutlineEvent={id:uid('e'),title:event.trim(),threadId:thread.id,stageId:firstStage(d),status:'planned',links:[]}
      if(previous)previous.links.push({id:uid('l'),from:previous.id,to:next.id,type:'cause'})
      d.outline.events.push(next)
    },{immediate:true});setEvent('');say('事件已加入主线。')
  }
  function addFork(){
    if(!origin||!condition.trim()||!alternative.trim())return
    update(d=>{
      const source=d.outline.events.find(e=>e.id===origin.id)
      if(!source)return
      const thread={id:uid('t'),name:'IF · '+condition.trim(),kind:'if' as const}
      const next:OutlineEvent={id:uid('e'),title:alternative.trim(),threadId:thread.id,stageId:source.stageId??firstStage(d),status:'planned',links:[]}
      d.outline.threads.push(thread);d.outline.events.push(next)
      source.links.push({id:uid('l'),from:source.id,to:next.id,type:'cause',note:condition.trim()})
    },{immediate:true});setCondition('');setAlternative('');say('分支已连到出发事件，可在大纲继续写。')
  }
  return <section className="studio-scroll"><div className="guide-wrap">
    <header className="studio-heading"><h1>开书向导</h1><button className="btn" onClick={()=>setView('write')}>直接写正文 →</button></header>
    <nav className="guide-steps" aria-label="新手教程步骤">{steps.map((s,i)=><button aria-current={i===step?'step':undefined} key={s} onClick={()=>jump(i)}><small>0{i+1}</small>{s}</button>)}</nav>
    {step===0&&<form className="guide-sheet" onSubmit={e=>{e.preventDefault();saveWorld()}}><h2>故事发生在怎样的世界？</h2>
      <label>世界设定<textarea value={world} onChange={e=>setWorld(e.target.value)} placeholder="写下一条会影响主角选择的世界规则"/></label>
      <label>起始地点（选填）<input value={place} onChange={e=>setPlace(e.target.value)}/></label>
      <p>地点会放入「设定」，之后可以补人物、势力和物件。</p><button className="btn primary">保存，去排主线 →</button></form>}
    {step===1&&<form className="guide-sheet" onSubmit={e=>{e.preventDefault();addMain()}}><h2>主角接下来做什么？</h2>
      <p>按小说发生的顺序添加事件。相邻事件会在大纲里用因果线连起来。</p>
      <ol>{mainEvents.map(e=><li key={e.id}>{e.title}</li>)}</ol><label>主线事件<input value={event} onChange={e=>setEvent(e.target.value)} placeholder="用一句话记下主角的行动"/></label>
      <div className="guide-actions"><button className="btn primary" disabled={!event.trim()}>加入主线</button><button type="button" className="btn" onClick={()=>jump(2)}>试 IF 分支 →</button><button type="button" className="btn" onClick={()=>jump(3)}>只写主线 →</button></div></form>}
    {step===2&&<form className="guide-sheet" onSubmit={e=>{e.preventDefault();addFork()}}><h2>如果当时做了另一个选择？</h2>
      {origin?<><label>从哪件事分开<select value={origin.id} onChange={e=>setFrom(e.target.value)}>{book.outline.events.map(ev=><option key={ev.id} value={ev.id}>{book.outline.threads.find(t=>t.id===ev.threadId)?.name} / {ev.title}</option>)}</select></label>
      <label>分支条件<input value={condition} onChange={e=>setCondition(e.target.value)} placeholder="什么选择会改变主线？"/></label><label>分支里的第一件事<input value={alternative} onChange={e=>setAlternative(e.target.value)}/></label>
      <button className="btn primary" disabled={!condition.trim()||!alternative.trim()}>建立 IF 线</button></>:<button type="button" className="btn" onClick={()=>jump(1)}>先加一个主线事件</button>}
      {forks.length>0&&<ul>{forks.map(t=><li key={t.id}>{t.name}</li>)}</ul>}<div className="guide-actions"><button type="button" className="btn" onClick={()=>setView('outline')}>查看大纲连线</button><button type="button" className="btn" onClick={()=>jump(3)}>去写正文 →</button></div></form>}
    {step===3&&<section className="guide-sheet"><h2>回到第一章</h2><p>在「写作」选择卷章，点击正文开始写。想到一个可能的走向，回大纲选对应剧情线；需要让一条线索指向多个发现，打开线索图。</p><div className="guide-actions"><button className="btn primary" onClick={()=>setView('write')}>进入正文</button><button className="btn" onClick={()=>setView('clues')}>打开线索图</button></div></section>}
    <p role="status">{notice}</p></div></section>
}
