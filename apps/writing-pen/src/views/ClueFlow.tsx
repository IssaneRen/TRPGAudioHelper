import { useState } from 'react'
import { uid, useApp } from '../store'
import { CLUE_STATUS_LABEL, type Entity, type EntityLink } from '../types'

function positions(clues:Entity[], links:EntityLink[]) {
  const depth=new Map<string,number>()
  const roots=clues.filter(c=>!links.some(l=>l.to===c.id))
  function walk(ids:string[]){
    const queue=ids.map(id=>({id,level:0}))
    for(let i=0;i<queue.length;i++){
      const {id,level}=queue[i]
      if(depth.has(id))continue
      depth.set(id,level)
      for(const edge of links.filter(l=>l.from===id))queue.push({id:edge.to,level:level+1})
    }
  }
  walk(roots.map(c=>c.id))
  for(const c of clues)if(!depth.has(c.id))walk([c.id])
  const rows=new Map<number,number>()
  return new Map(clues.map(c=>{
    const level=depth.get(c.id)??0,row=rows.get(level)??0
    rows.set(level,row+1)
    return [c.id,{x:28+level*268,y:48+row*116}]
  }))
}

export default function ClueFlow() {
  const book=useApp(s=>s.book)!, update=useApp(s=>s.updateBook)
  const clues=book.entities.filter(e=>e.kind==='clue'), ids=new Set(clues.map(e=>e.id))
  const links=book.entityLinks.filter(l=>ids.has(l.from)&&ids.has(l.to))
  const pos=positions(clues,links),coords=[...pos.values()]
  const [id,select]=useState(''),[name,setName]=useState(''),[child,setChild]=useState(''),[when,setWhen]=useState(''),[existing,choose]=useState('')
  const current=clues.find(c=>c.id===id)??clues[0]
  const branches=links.filter(l=>l.from===current?.id)
  const choices=clues.filter(c=>c.id!==current?.id&&!branches.some(l=>l.to===c.id))
  function addRoot(){
    if(!name.trim())return
    const id=uid('cl');update(d=>{d.entities.push({id,kind:'clue',name:name.trim(),clue:{status:'planted',traces:[]}})},{immediate:true})
    select(id);setName('')
  }
  function connect(){
    if(!current)return
    const target=choices.find(c=>c.id===existing)?.id
    if(!target&&!child.trim())return
    const next=target??uid('cl')
    update(d=>{
      if(!target)d.entities.push({id:next,kind:'clue',name:child.trim(),clue:{status:'planted',traces:[]}})
      d.entityLinks.push({id:uid('lk'),from:current.id,to:next,type:'线索分支',directed:true,note:when.trim()||undefined})
    },{immediate:true})
    choose('');setChild('');setWhen('')
  }
  function focus(id:string){select(id);choose('');setChild('');setWhen('')}
  const width=Math.max(400,...coords.map(p=>p.x+220)),height=Math.max(240,...coords.map(p=>p.y+135))
  return <section className="studio-scroll"><div className="flow-wrap"><header className="studio-heading"><h1>线索分支图</h1><span>{clues.length} 条线索 · {links.length} 条关系</span></header>
    <form className="flow-add" onSubmit={e=>{e.preventDefault();addRoot()}}><input aria-label="线索名称" placeholder="线索名称" value={name} onChange={e=>setName(e.target.value)}/><button disabled={!name.trim()} className="btn primary">添加线索</button></form>
    <div className="flow-layout"><div className="flow-window" aria-label="线索流程图">{!clues.length?<p>先添加一条线索，再为它连接不同的发现。</p>:<div className="flow-canvas" style={{width,height}}>
      <svg width={width} height={height} aria-hidden="true"><defs><marker id="clue-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7Z" fill="var(--accent)"/></marker></defs>
      {links.map(l=>{const a=pos.get(l.from)!,b=pos.get(l.to)!,right=b.x>a.x
        const x=a.x+174,y=a.y+32,endX=right?b.x:b.x+86,endY=right?b.y+32:b.y+66
        const route=right?`M${x} ${y} C${x+50} ${y} ${endX-50} ${endY} ${endX-3} ${endY}`:`M${x} ${y} Q${x+32} ${y} ${x+32} ${y+42} L${x+32} ${Math.max(y,endY)+28} H${endX} V${endY+3}`
        return <g key={l.id}><path d={route} fill="none" stroke="var(--accent)" opacity={l.from===current?.id?1:.52} strokeWidth="2" markerEnd="url(#clue-arrow)"><title>{l.note||l.type}</title></path>{right&&l.note&&<text className="flow-label" textAnchor="middle" x={(x+endX)/2} y={(y+endY)/2-7}>{l.note.length>6?l.note.slice(0,6)+'…':l.note}</text>}</g>})}</svg>
      {clues.map(c=><button key={c.id} className="flow-node" aria-pressed={c.id===current?.id} onClick={()=>focus(c.id)} style={{left:pos.get(c.id)!.x,top:pos.get(c.id)!.y}}><small>{CLUE_STATUS_LABEL[c.clue?.status??'planted']}</small><strong>{c.name}</strong></button>)}</div>}</div>
      {current&&<aside className="flow-detail"><h2>{current.name}</h2><label>线索状态<select value={current.clue?.status??'planted'} onChange={e=>update(d=>{const ent=d.entities.find(c=>c.id===current.id)!;ent.clue??={status:'planted',traces:[]};ent.clue.status=e.target.value as keyof typeof CLUE_STATUS_LABEL},{immediate:true})}>{Object.entries(CLUE_STATUS_LABEL).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
      {branches.map(l=><div key={l.id} className="flow-edge"><button onClick={()=>focus(l.to)}>{l.note?l.note+' → ':'→ '}{clues.find(c=>c.id===l.to)?.name}</button><button aria-label="移除这条连线" onClick={()=>update(d=>{d.entityLinks=d.entityLinks.filter(e=>e.id!==l.id)},{immediate:true})}>×</button></div>)}
      <form onSubmit={e=>{e.preventDefault();connect()}}><h3>从这里分支</h3><label>触发条件（选填）<input value={when} onChange={e=>setWhen(e.target.value)}/></label><label>连接到<select value={existing} onChange={e=>choose(e.target.value)}><option value="">新线索</option>{choices.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{!existing&&<label>下一条线索<input value={child} onChange={e=>setChild(e.target.value)}/></label>}<button className="btn primary" disabled={!existing&&!child.trim()}>连接分支</button></form></aside>}</div></div></section>
}
