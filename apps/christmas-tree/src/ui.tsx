import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Mail, Search, X } from 'lucide-react'
import { Gift, UserRoundPlus } from './sketch'
import { atGiftLimit, request, themes, type Draw, type Detail, type Person } from './api'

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
      {!atGiftLimit(tree) && <p>{tree.owed ? `已用过的抽奖机会需要补挂 ${tree.owed} 份礼物抵扣，之后再送礼可获得新机会。` :
        `送到${tree.owner.nickname}的圣诞树，获得 1 次抽奖机会。`}</p>}
      {tree.giftLimit!=null && <p>已送 {tree.sentCount} 份，上限 {tree.giftLimit} 份（含已抽走的礼物）。</p>}
      {atGiftLimit(tree) ? <button type="button" className="primary" disabled={busy} onClick={close}>已达上限，返回树下</button> : <>
      <label>礼物名称 <small>选填</small>
        <input value={name} maxLength={60} onChange={e=>setName(e.target.value)} placeholder="比如，一杯热可可"/>
      </label>
      <label>附一张贺卡 <small>{message.length} / 300</small>
        <textarea value={message} rows={4} maxLength={300} onChange={e=>setMessage(e.target.value)} placeholder="Merry Christmas"/>
      </label>
      <p className="privacy">头像挂在盒子上，礼物名称和贺卡只给抽到的人看。</p>
      {error && <p role="alert">{error}</p>}<button className="primary" disabled={busy}><Gift size={18}/>{busy?'正在挂上…':'挂上圣诞树'}</button>
      </>}
    </form>
  </Modal>
}

type ManageProps = Pick<EditProps,'tree'|'busy'|'error'> & {
  manage:(action:'gift-limit'|'remove-gifts',data:object)=>Promise<boolean|undefined>
  clearError:()=>void
}

function GiftSettings({tree,busy,error,manage,clearError}:ManageProps) {
  const [account,setAccount]=useState('')
  const [pending,setPending]=useState<string[]>([])
  const [status,setStatus]=useState('')
  const members=new Map(tree.members.map(p=>[p.id,p]))
  const people=new Map(members)
  const counts=new Map<string,number>()
  for(const {sender} of tree.gifts){
    people.set(sender.id,sender)
    counts.set(sender.id,(counts.get(sender.id)??0)+1)
  }
  const gifts=tree.gifts.filter(g=>g.sender.id===account)
  const limits=tree.limits ?? {}
  const current=Object.hasOwn(limits,account)?limits[account]:''
  const fallback=limits['']==null?'不限':`${limits['']} 份`
  function reset(){
    setPending([])
    setStatus('')
    clearError()
  }
  async function save(action:'gift-limit'|'remove-gifts',data:object){
    reset()
    if(await manage(action,data))setStatus(action==='gift-limit'?'上限已保存':'礼物已删除')
  }
  return <div className="gift-settings">
    <label>管理对象
      <select disabled={busy} value={account} onChange={e=>{reset();setAccount(e.target.value)}}>
        <option value="">全员默认（{fallback}）</option>
        {account && !people.has(account) && <option value={account} disabled>@{account} · 已离开</option>}
        {Array.from(people.values(),p=><option key={p.id} value={p.id}>
          {p.nickname} @{p.id} · 树上 {counts.get(p.id)??0} 份{Object.hasOwn(limits,p.id)?' · 限 '+limits[p.id]+' 份':''}
        </option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {(!account||members.has(account)) && <form key={account+':'+current} onSubmit={e=>{
      e.preventDefault()
      const value=new FormData(e.currentTarget).get('limit')
      void save('gift-limit',{account,limit:value===''?null:Number(value)})
    }}>
      <label>{account?'个人上限':'每人送礼上限'}（份）
        <input type="number" min="0" step="1" name="limit" defaultValue={current} disabled={busy} onChange={reset}
          placeholder={account?'沿用全员默认（'+fallback+'）':'不限'}/>
      </label>
      <p className="privacy">留空{account?'沿用全员默认':'不限，单独设置的成员除外'}，填 0 暂停送礼。已抽走的也计入上限，调低上限会保留已有礼物。</p>
      <button className="primary" disabled={busy}>保存上限</button>
    </form>}
    {!account && <p className="privacy">选择一位送礼人，可单独设置上限或删除还在树上的礼物。</p>}
    {account && !gifts.length && <p>树上没有这位朋友的礼物。</p>}
    {!!gifts.length && (!pending.length ? <>
      <p>树上的礼物 · 按挂上顺序</p>
      <div className="records">
        {gifts.map((gift,i)=><div key={gift.id}>
          <Avatar who={gift.sender}/><span>第 {i+1} 份{gifts.length>1 && i===gifts.length-1?'（最新）':''}</span>
          <button disabled={busy} onClick={()=>{reset();setPending([gift.id])}}>删除</button>
        </div>)}
      </div>
      {gifts.length>1 && <button className="gift-link" disabled={busy}
        onClick={()=>{reset();setPending(gifts.map(g=>g.id))}}>删除此人树上的全部礼物</button>}
    </> : <div className="confirm-gifts">
      <p>确认删除 {people.get(account)?.nickname} 的 {pending.length} 份礼物？贺卡也会删除，并扣回对应抽奖机会。已用的机会需补挂礼物抵扣。</p>
      <button disabled={busy} onClick={reset}>取消</button>
      <button className="gift-link" disabled={busy} onClick={()=>save('remove-gifts',{sender:account,ids:pending})}>确认删除</button>
    </div>)}
  </div>
}

export function Invite({tree,me,busy,close,error:saveError,save,manage,clearError}:EditProps & ManageProps & {save:(ids:string[])=>void}) {
  const [settings,setSettings]=useState(false)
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
  const title=settings?'礼物管理':'邀请朋友'
  return <Modal title={title} close={close} busy={busy}>
    <div className="invite-heading"><h2>{title}</h2>
      <button className="gift-link" disabled={busy} onClick={()=>{clearError();setSettings(!settings)}}>
        {settings?'返回邀请':'礼物管理'}
      </button>
    </div>
    {settings?<GiftSettings tree={tree} busy={busy} error={saveError} manage={manage} clearError={clearError}/>:<>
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
    </>}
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
