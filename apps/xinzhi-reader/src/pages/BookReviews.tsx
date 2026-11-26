import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStore } from '@/lib/store'
import type { Article } from '@/types'
import './book-reviews.css'

interface Review { owner:string; nickname:string; id:string; book:string; title:string; body:string; updated:string }
async function request<T>(path:string, options:RequestInit={}):Promise<T> {
  const r=await fetch('/site-api/api/'+path,{cache:'no-store',...options})
  if(!r.ok)throw Object.assign(new Error((await r.json().catch(()=>({}))).error || '书评暂不可用'),{status:r.status})
  return r.json()
}
async function bookKey(book:Article) {
  if(book.serverBook)return book.id.slice(7)
  if(book.fileDigest)return book.fileDigest
  const identity=book.source.url || [book.title,book.author,book.blocks.map(b=>[b.text,...(b.items||[])].join(' ')).join('\n')].join('\n')
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
export function BookReviews(){
  const [query,setQuery]=useSearchParams()
  const books=useStore(s=>s.articles), highlights=useStore(s=>s.highlights)
  const selected=books.find(b=>b.id===query.get('article'))
  const [rows,setRows]=useState<Review[]>([]),[owner,setOwner]=useState<string|null>(),[key,setKey]=useState(''),[message,setMessage]=useState(''),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[offset,setOffset]=useState(0),[revision,reload]=useState(0)
  const [id,setId]=useState(()=>crypto.randomUUID())
  useEffect(()=>{
    const refresh=()=>reload(n=>n+1)
    window.addEventListener('focus',refresh)
    const changed=(event:StorageEvent)=>{if(!event.key||event.key==='ai-session-token')window.location.reload()}
    window.addEventListener('storage',changed)
    return ()=>{window.removeEventListener('focus',refresh);window.removeEventListener('storage',changed)}
  },[])
  useEffect(()=>{
    let active=true
    setRows([]);setKey('')
    ;(async()=>{
      const user=await request<{id:string}>('account/me')
      const k=selected?await bookKey(selected):query.get('book')||''
      const list=await request<Review[]>('reading/reviews?'+new URLSearchParams({book:k,offset:String(offset)}))
      if(active){setOwner(user.id);setKey(k);setRows(list)}
    })().catch(e=>{if(active){setOwner(e.status===401?null:undefined);setMessage(e.status===401?'登录后可阅读和发表书评。':e.message)}})
    return ()=>{active=false}
  },[selected,query,offset,revision])
  async function save() {
    if(!selected || !key || !body.trim())return
    setBusy(true)
    try{await request('reading/reviews',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({id,book:key,title:selected.title,body})});setBody('');setId(crypto.randomUUID());setOffset(0);reload(n=>n+1);setMessage('书评已发表')}
    catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  async function remove(row:Review){
    if(!window.confirm('删除这条书评？'))return
    try{await request('reading/reviews?id='+encodeURIComponent(row.id),{method:'DELETE'});setOffset(0);reload(n=>n+1);setMessage('书评已删除')}catch(e){setMessage((e as Error).message)}
  }
  function choose(parameters:Record<string,string>){setOffset(0);setBody('');setId(crypto.randomUUID());setMessage('');setQuery(parameters)}
  return <main className="page book-reviews"><header className="page-head"><h1 className="display">共读书评</h1><p>读完一本书，留几句给下一位读者。</p></header>
    <p role="status">{message}</p>
    {owner===null && <a className="primary-button" href={'/account?next='+encodeURIComponent(location.pathname+location.search)}>账号登录</a>}
    {owner&&<><div className="reviews-tools"><button className="ghost-button" onClick={()=>choose({})}>全部书评</button><label>我的书架 <select value={selected?.id||''} onChange={e=>choose(e.target.value?{article:e.target.value}:{})}><option value="">选择一本书</option>{books.map(b=><option value={b.id} key={b.id}>{b.title}</option>)}</select></label></div>
      {selected&&<form className="review-compose" onSubmit={e=>{e.preventDefault();void save()}}><h2>《{selected.title}》</h2>
      {highlights.some(h=>h.articleId===selected.id && h.note)&&<label>引用我的批注 <select value="" onChange={e=>{const h=highlights.find(x=>x.id===e.target.value);if(h?.note)setBody(h.note)}}><option value="">选择批注</option>{highlights.filter(h=>h.articleId===selected.id&&h.note).map(h=><option value={h.id} key={h.id}>{h.note?.slice(0,45)}</option>)}</select></label>}
      <textarea required maxLength={4000} aria-label="我的书评" placeholder="写下你的书评…" value={body} onChange={e=>setBody(e.target.value)}/><small>发表后，所有登录账号可见。</small><button className="primary-button" disabled={!key||busy||!body.trim()}>发表书评</button></form>}
      {rows.map(r=><article className="shared-review" key={r.owner+'/'+r.id}><button onClick={()=>choose({book:r.book})}>《{r.title}》</button><p>{r.body}</p><footer>{r.nickname} · {new Date(r.updated).toLocaleDateString('zh-CN')}{r.owner===owner&&<button onClick={()=>void remove(r)}>删除</button>}</footer></article>)}
      {!rows.length&&<p>这一页还没有书评。</p>}<div className="reviews-tools">{offset>0&&<button onClick={()=>setOffset(Math.max(0,offset-40))}>上一页</button>}{rows.length===40&&<button onClick={()=>setOffset(offset+40)}>下一页</button>}</div></>}
    <Link className="inline-link" to="/">返回阅读流</Link></main>
}
