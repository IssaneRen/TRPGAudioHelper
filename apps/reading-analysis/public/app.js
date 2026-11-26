const el=id=>document.getElementById(id)
let article,marks=[],local=[],picked=null,busy=false,collapsing=false,drag=null,atEnd=false
const say=message=>{el('status').textContent=message}
async function api(path,data) {
  const res=await fetch('/site-api/api/'+path+(path.startsWith('reading/')?'?pool='+el('pool').value:''),{cache:'no-store',method:data?'POST':'GET',headers:data?{'content-type':'application/json'}:{},body:data?JSON.stringify(data):undefined})
  if(res.status===401){el('access').hidden=false;el('paper').hidden=el('decision').hidden=true;throw Error('请使用本站账号登录。')}
  if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'请求失败，请重试。')
  return res.json()
}
function textBlocks() {
  el('text').replaceChildren()
  for(const [i,t] of [...(article.paragraphs||[]),...local].entries()){
    const p=document.createElement('p')
    p.dataset.index=i
    let cursor=0
    for(const [start,length,href] of article.inlineLinks?.[i]||[]){
      p.append(t.slice(cursor,start))
      const a=document.createElement('a');a.textContent=t.slice(start,start+length);a.href=href;a.target='_blank';a.rel='noopener noreferrer';p.append(a)
      cursor=start+length
    }
    p.append(t.slice(cursor));el('text').append(p)
    for(const img of (article.illustrations||[]).filter(x=>x.after_paragraph===i+1)){const a=document.createElement('a');a.href=img.url;a.textContent=img.alt||'查看原图';a.target='_blank';a.rel='noopener noreferrer';el('text').append(a)}
  }
}
function showMarks(){
  el('count').textContent=marks.length;el('marked').replaceChildren()
  for(const m of marks){const li=document.createElement('li');li.textContent=m.quote;el('marked').append(li)}
}
function render(data){
  article=data.article;marks=data.marks;local=[];picked=null;collapsing=false;atEnd=false
  el('decision').hidden=true;el('paper').hidden=!article;el('paper').classList.remove('drain')
  el('progress').textContent='已评 '+data.reviewed+' / '+data.total+' 篇'
  if(!article){say('本轮文章已全部评完。');return}
  for(const id of ['title','card-title'])el(id).textContent=article.title
  for(const id of ['account','card-account'])el(id).textContent=article.account
  el('reads').textContent=article.reads==null?'':(article.readsLabel||(article.reads>=100000?'10万+':article.reads.toLocaleString('zh-CN')))+' 阅读'
  el('original').textContent=article.linkType==='publisher'?'作者原文 ↗':'在微信原文页阅读 ↗';el('original').href=article.url;el('evidence').hidden=!article.evidence;el('evidence').href=article.evidence||''
  el('credit').textContent=article.license||''
  if(article.licenseUrl){const a=document.createElement('a');a.href=article.licenseUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='许可条款';el('credit').append(' · ',a)}
  el('body-source').hidden=!article.bodySource||article.bodySource===article.url;el('body-source').href=article.bodySource||''
  el('paste').open=el('marks').open=false;el('input').value='';el('mark').hidden=true
  textBlocks();showMarks();window.scrollTo(0,0)
}
el('apply').onclick=()=>{
  const text=el('input').value.trim()
  if(!text)return
  local=text.split(/\n+/).filter(Boolean);textBlocks();el('paste').open=false;el('text').scrollIntoView();say('选中想标记的文字。')
}
document.addEventListener('selectionchange',()=>{
  const s=getSelection()
  if(!s?.rangeCount||s.isCollapsed)return
  const r=s.getRangeAt(0),p=r.startContainer.parentElement?.closest('#text p')
  if(!p||!p.contains(r.endContainer)){picked=null;el('mark').hidden=true;return}
  const quote=r.toString().trim()
  if(!quote||quote.length>600){picked=null;el('mark').hidden=true;return}
  const range=r.cloneRange();range.selectNodeContents(p);range.setEnd(r.startContainer,r.startOffset)
  picked={article:article.id,quote,paragraph:+p.dataset.index<(article.paragraphs||[]).length?+p.dataset.index:-1,start:range.toString().length+r.toString().indexOf(quote)}
  el('mark').hidden=false
})
el('mark').onpointerdown=e=>e.preventDefault()
el('mark').onclick=async()=>{
  if(!picked||busy)return
  busy=true
  try{await api('reading/mark',picked);if(!marks.some(x=>x.quote===picked.quote&&x.start===picked.start&&x.paragraph===picked.paragraph))marks.push(picked);showMarks();getSelection()?.removeAllRanges();el('mark').hidden=true;picked=null;say('选段已记录。')}catch(e){say(e.message)}finally{busy=false}
}
function finish(){
  if(!article||collapsing||el('paper').hidden||busy)return
  collapsing=true;el('paper').classList.add('drain')
  setTimeout(()=>{el('paper').hidden=true;el('decision').hidden=false;el('card').focus();window.scrollTo(0,0);collapsing=false},matchMedia('(prefers-reduced-motion: reduce)').matches?0:410)
}
el('finish').onclick=finish
function reached(){return el('end').getBoundingClientRect().bottom<=innerHeight+4}
let touchY=0
window.addEventListener('touchstart',e=>{atEnd=reached();touchY=e.touches[0].clientY},{passive:true})
window.addEventListener('touchend',e=>{if(atEnd&&reached()&&touchY-e.changedTouches[0].clientY>60&&!getSelection()?.toString())finish()},{passive:true})
window.addEventListener('wheel',e=>{const hit=reached();if(hit&&atEnd&&e.deltaY>28&&!getSelection()?.toString())finish();atEnd=hit},{passive:true})
el('back').onclick=()=>{el('decision').hidden=true;el('paper').hidden=false;el('paper').classList.remove('drain');el('end').scrollIntoView()}
async function vote(verdict){
  if(busy||!article)return
  busy=true;el('pool').disabled=true
  try{const data=await api('reading/vote',{article:article.id,verdict});say('评价已保存。');render(data)}catch(e){say(e.message)}finally{busy=false;el('pool').disabled=false}
}
const card=el('card'),hint='向右喜欢 · 向左不喜欢 · 长距离左滑 AI 味太重'
function intent(dx){return dx < -Math.min(132,card.clientWidth*.38)?'ai':dx < -42?'dislike':dx>42?'like':''}
card.onpointerdown=e=>{if(!busy){drag=e.clientX;card.setPointerCapture(e.pointerId)}}
card.onpointermove=e=>{if(drag===null)return;const dx=e.clientX-drag;card.style.transform='translateX('+dx*.43+'px) rotate('+dx*.035+'deg)';el('direction').textContent=({like:'喜欢',dislike:'不喜欢',ai:'AI 味太重'})[intent(dx)]||hint}
function reset(){drag=null;card.style.transform='';el('direction').textContent=hint}
card.onpointercancel=reset
card.onpointerup=e=>{if(drag===null)return;const choice=intent(e.clientX-drag);reset();if(choice)void vote(choice)}
document.querySelectorAll('[data-vote]').forEach(btn=>btn.onclick=()=>vote(btn.dataset.vote))
async function init(){try{const user=await api('account/me');el('pool-label').hidden=false;el('identity').textContent=user.nickname;el('export').hidden=user.role!=='admin';render(await api('reading/next'))}catch(e){say(e.message)}}
window.addEventListener('storage',e=>{if(!e.key||e.key==='ai-session-token')location.reload()})
el('pool').onchange=async()=>{el('pool').disabled=true;try{render(await api('reading/next'));say('')}catch(e){say(e.message)}finally{el('pool').disabled=false}}
void init()
