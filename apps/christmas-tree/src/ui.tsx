import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Mail, Search, X } from 'lucide-react'
import { Gift, UserRoundPlus } from './sketch'
import { request, themes, type Draw, type Detail, type Person } from './api'

export function Avatar({who}:{who:Person}) {
  const [failed,setFailed]=useState('')
  return <span className="avatar" aria-hidden="true">{who.avatar && failed!==who.avatar ?
    <img src={who.avatar} alt="" loading="lazy" onError={()=>setFailed(who.avatar)}/> : Array.from(who.nickname)[0]}</span>
}

export function Modal({title,children,close,kind='',busy=false}:{title:string;children:ReactNode;close:()=>void;kind?:string;busy?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className={'modal '+kind} aria-label={title}
    onClick={e=>{if(e.target===ref.current && !busy)close()}}
    onCancel={e=>{e.preventDefault(); if(!busy)close()}}>
    <div className="inside">
      <button className="round close" aria-label="关闭" disabled={busy} onClick={close}><X size={19}/></button>
      {children}
    </div>
  </dialog>
}

export function ThemePicker({value,select}:{value:string;select:(theme:string)=>void}) {
  return <div className="themes">{Object.entries(themes).map(([id,name])=>
    <button className={'swatch '+id} type="button" key={id} aria-pressed={id===value} onClick={()=>select(id)}>
      <i>{id===value && <Check size={16}/>}</i>{name}
    </button>)}</div>
}

type EditProps = {tree:Detail;me:Person;busy:boolean;close:()=>void;error:string}
export function Send({tree,me,busy,close,error,send}:EditProps & {send:(data:{message:string;name:string;requestId:string})=>void}) {
  const [message,setMessage]=useState('')
  const [name,setName]=useState('')
  const [requestId]=useState(()=>crypto.randomUUID())
  return <Modal title="送礼" close={close} busy={busy}>
    <form onSubmit={e=>{e.preventDefault();send({name,message,requestId})}}>
      <div className="present-preview"><i/><Avatar who={me}/></div>
      <h2>挂上一份礼物</h2>
      <p>送到{tree.owner.nickname}的圣诞树，获得 1 次抽奖机会。</p>
      <label>礼物名称 <small>选填</small>
        <input value={name} maxLength={60} onChange={e=>setName(e.target.value)} placeholder="比如，一杯热可可"/>
      </label>
      <label>附一张贺卡 <small>{message.length} / 300</small>
        <textarea value={message} rows={4} maxLength={300} onChange={e=>setMessage(e.target.value)} placeholder="Merry Christmas"/>
      </label>
      <p className="privacy">头像挂在盒子上，礼物名称和贺卡只给抽到的人看。</p>
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}><Gift size={18}/>{busy?'正在挂上…':'挂上圣诞树'}</button>
    </form>
  </Modal>
}

export function Invite({tree,me,busy,close,error:saveError,save}:EditProps & {save:(ids:string[])=>void}) {
  const [people,setPeople]=useState<Person[]>()
  const [error,setError]=useState('')
  const [query,setQuery]=useState('')
  const [open,setOpen]=useState(true)
  const [ids,setIds]=useState(()=>new Set(tree.members.filter(p=>p.id!==tree.owner.id).map(p=>p.id)))
  useEffect(()=>{
    let active=true
    request<{people:Person[]}>('/'+tree.id+'/candidates',me.id)
      .then(res=>{if(active)setPeople(res.people)}).catch(e=>{if(active)setError(e.message)})
    return ()=>{active=false}
  },[tree.id,me.id])
  function toggle(id:string){
    const next=new Set(ids)
    if(!next.delete(id))next.add(id)
    setIds(next)
  }
  const filtered=people?.filter(p=>(p.nickname+' '+p.id).toLowerCase().includes(query.trim().toLowerCase()))
  return <Modal title="邀请朋友" close={close} busy={busy}>
    <h2>邀请朋友</h2>
    <p>可多选，保存后朋友就能进入这棵树。</p>
    <div className="chips"><span><Avatar who={tree.owner}/>{tree.owner.nickname} · 树主</span>
      {(people??tree.members).filter(p=>ids.has(p.id)).map(p=>
        <button key={p.id} onClick={()=>toggle(p.id)} aria-label={'移除'+p.nickname}>{p.nickname}<X size={13}/></button>)}</div>
    <div className="pick">
      <button className="opener" aria-expanded={open} onClick={()=>setOpen(!open)}>
        <UserRoundPlus size={17}/>选择成员 <small>已选 {ids.size} 人</small><ChevronDown size={17}/>
      </button>
      {open && <div className="choices">
        <label className="search"><Search size={16}/><input aria-label="查找朋友" placeholder="搜索昵称或账号" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <div className="people">
          {filtered?.map(p=><label key={p.id}><Avatar who={p}/><span>{p.nickname}{p.id===me.id?'（我）':''}<small>@{p.id}</small></span>
            <input type="checkbox" checked={ids.has(p.id)} onChange={()=>toggle(p.id)}/></label>)}
          {!filtered?.length && <p>{error || (people?'没有找到匹配的朋友':'正在寻找朋友…')}</p>}
        </div>
      </div>}
    </div>
    {saveError && <p role="alert">{saveError}</p>}
    <button className="primary" disabled={busy||!people} onClick={()=>save([...ids])}>保存名单</button>
  </Modal>
}

export function Card({draw,close}:{draw:Draw;close:()=>void}) {
  const classic=draw.message==='Merry Christmas'
  return <Modal title="圣诞贺卡" close={close} kind="unfold">
    <article className="paper">
      <div className="fold" aria-hidden="true"><Mail size={44}/></div>
      <div className="letter">
        <div className="foil">✦</div>
        <small>给 {draw.recipient.nickname}</small>
        <h2 lang="en">Merry Christmas</h2>
        {draw.name && <strong><Gift size={18}/>{draw.name}</strong>}
        {!classic && <p>{draw.message}</p>}
        <div className="sign"><Avatar who={draw.sender}/>{draw.sender.nickname} 赠</div>
      </div>
    </article>
    <button className="primary" onClick={close}>收好贺卡</button>
  </Modal>
}
