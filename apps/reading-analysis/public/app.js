import { sourcePage, readLayouts, annotatedBody } from './source-view.js'
import { reviewGesture } from './review-gesture.js'
const el=id=>document.getElementById(id)
let article,marks=[],picked=null,busy=false,source=null,frame=null,annotationOpen=false
const say=message=>{el('status').textContent=message}
async function api(path,data) {
  const res=await fetch('/site-api/api/'+path+(path.startsWith('reading/')?'?pool='+el('pool').value:''),{cache:'no-store',method:data?'POST':'GET',headers:data?{'content-type':'application/json'}:{},body:data?JSON.stringify(data):undefined})
  if(res.status===401){el('access').hidden=false;el('paper').hidden=el('decision').hidden=true;throw Error('请使用本站账号登录。')}
  if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'请求失败，请重试。')
  return res.json()
}
async function changeView(annotating) {
  annotationOpen=annotating
  const item=article
  el('text').hidden=!annotating
  el('frame-slot').hidden=annotating
  el('mark').hidden=true;picked=null
  el('annotation-mode').setAttribute('aria-pressed',String(annotating))
  el('source-mode').setAttribute('aria-pressed',String(!annotating))
  if(annotating){
    if (!el('text').childElementCount) {
      const layout=(await readLayouts())[item.id]
      if(item===article && annotationOpen)annotatedBody(el('text'),item,layout)
    }
  }else if(source&&!frame){
    frame=document.createElement('iframe');frame.title=item.title+' · '+source.label
    frame.referrerPolicy='no-referrer'
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups')
    frame.src=source.url;el('frame-slot').append(frame)
  }
}
el('annotation-mode').onclick=()=>changeView(true)
el('source-mode').onclick=()=>changeView(false)
function showMarks(){
  el('count').textContent=marks.length;el('marked').replaceChildren()
  for(const m of marks){const li=document.createElement('li');li.textContent=m.quote;el('marked').append(li)}
}
function render(data){
  gesture.reset();article=data.article;marks=data.marks;picked=null;source=null;frame=null;annotationOpen=false
  el('frame-slot').replaceChildren();el('text').replaceChildren()
  el('decision').hidden=true;el('paper').hidden=!article
  el('progress').textContent='已评 '+data.reviewed+' / '+data.total+' 篇'
  if(!article){say('本轮文章已全部评完。');return}
  for(const id of ['title','card-title'])el(id).textContent=article.title
  for(const id of ['account','card-account'])el(id).textContent=article.account
  el('reads').textContent=article.reads==null?'':(article.readsLabel||(article.reads>=100000?'10万+':article.reads.toLocaleString('zh-CN')))+' 阅读'
  el('original').textContent=article.linkType==='publisher'?'作者原文 ↗':'在微信原文页阅读 ↗';el('original').href=article.url;el('evidence').hidden=!article.evidence;el('evidence').href=article.evidence||''
  el('credit').textContent=article.license||''
  if(article.licenseUrl){const a=document.createElement('a');a.href=article.licenseUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='许可条款';el('credit').append(' · ',a)}
  el('body-source').hidden=!article.bodySource||article.bodySource===article.url;el('body-source').href=article.bodySource||''
  el('marks').open=false;el('mark').hidden=true
  source=sourcePage(article)
  el('views').hidden=!source&&!article.paragraphs?.length
  el('source-mode').hidden=!source||Boolean(source.external);el('source-mode').textContent=source?.label||''
  el('open-page').hidden=!source;el('open-page').href=source?.url||article.url
  el('annotation-mode').hidden=!article.paragraphs?.length
  el('annotation-mode').textContent=source&&!source.external?'选段标注':'图文与标注'
  el('open-page').textContent=source?.external?'打开作者原页 ↗':'单独打开 ↗'
  void changeView((!source||source.external)&&Boolean(article.paragraphs?.length))
  showMarks();window.scrollTo(0,0)
}
document.addEventListener('selectionchange',()=>{
  const s=getSelection()
  if(!s?.rangeCount||s.isCollapsed)return
  const r=s.getRangeAt(0), start=r.startContainer
  const p=(start.nodeType===Node.ELEMENT_NODE?start:start.parentElement)?.closest('#text [data-index]')
  if(!p||!p.contains(r.endContainer)){picked=null;el('mark').hidden=true;return}
  const quote=r.toString().trim()
  if(!quote||quote.length>600){picked=null;el('mark').hidden=true;return}
  const range=r.cloneRange();range.selectNodeContents(p);range.setEnd(r.startContainer,r.startOffset)
  picked={article:article.id,quote,paragraph:Number(p.dataset.index),start:range.toString().length+r.toString().indexOf(quote)}
  el('mark').hidden=false
})
el('mark').onpointerdown=e=>e.preventDefault()
el('mark').onclick=async()=>{
  if(!picked||busy)return
  busy=true
  try{await api('reading/mark',picked);if(!marks.some(x=>x.quote===picked.quote&&x.start===picked.start&&x.paragraph===picked.paragraph))marks.push(picked);showMarks();getSelection()?.removeAllRanges();el('mark').hidden=true;picked=null;say('选段已记录。')}catch(e){say(e.message)}finally{busy=false}
}
async function vote(verdict){
  if(busy||!article)return
  busy=true;el('pool').disabled=true
  try{const data=await api('reading/vote',{article:article.id,verdict});say('评价已保存。');render(data)}catch(e){say(e.message)}finally{busy=false;el('pool').disabled=false}
}
const gesture=reviewGesture(()=>Boolean(article)&&!busy,vote)
document.querySelectorAll('[data-vote]').forEach(btn=>btn.onclick=()=>vote(btn.dataset.vote))
async function init(){try{const user=await api('account/me');el('pool-label').hidden=false;el('identity').textContent=user.nickname;el('export').hidden=user.role!=='admin';render(await api('reading/next'))}catch(e){say(e.message)}}
window.addEventListener('storage',e=>{if(!e.key||e.key==='ai-session-token')location.reload()})
el('pool').onchange=async()=>{el('pool').disabled=true;try{render(await api('reading/next'));say('')}catch(e){say(e.message)}finally{el('pool').disabled=false}}
void init()
