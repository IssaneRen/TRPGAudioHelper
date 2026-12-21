import {modes,example,templatePage,layout,draw,tile,move,findTarget} from '../web/poster.js'
import {blank} from '../web/works.js'
import {slotFor,validateCatalog} from '../web/materials.js'
import {album,limit,pick,post,version} from './bridge.mjs'

const $=id=>document.getElementById(id)
const list=CATALOG, assets=validateCatalog(list)
const cache=new Map(), pending=new Map(), local=new Map()
let mode=0, page=0, state, plan, selected, undo=[], tab='pics', folded=false, serial=0, group='精选', busy=false
let timer, frame, revision=0
const canvas=$('poster'), paper=$('paper')
const current=()=>state.items[selected]
const copy=v=>JSON.parse(JSON.stringify(v))
function notify(text) {
  clearTimeout(timer)
  $('message').textContent=text
  $('message').hidden=false
  timer=setTimeout(()=>$('message').hidden=true,2600)
}
function button(parent,text,action,on=false) {
  const b=document.createElement('button')
  b.textContent=text
  if (on) b.className='on'
  b.onclick=action
  parent.appendChild(b)
  return b
}
function image(src,alt) {
  const img=new Image()
  img.alt=alt
  img.draggable=false
  img.src=src
  return img
}
function load(id) {
  if (!id || cache.has(id)) return Promise.resolve()
  if (pending.has(id)) return pending.get(id)
  const promise=new Promise((resolve,reject)=>{
    const img=new Image()
    img.onload=()=>{cache.set(id,img); pending.delete(id); resolve()}
    img.onerror=()=>{pending.delete(id);reject(Error('图片加载失败，请换一张'))}
    img.src='./assets/'+id+'.webp'
  })
  pending.set(id,promise)
  return promise
}
function preload(work) { return Promise.all(work.items.map(m=>load(m.id))) }
function gallery() {
  $('studio').hidden=true
  $('home').hidden=false
  $('resume').hidden=!state
  const data=templatePage(mode,page)
  $('prev').disabled=data.current===0
  $('next').disabled=data.current===data.total-1
  $('pages').hidden=data.total===1
  $('count').textContent=(data.current+1)+' / '+data.total
  $('cards').textContent=''
  data.cards.forEach(({name,index})=>{
    const card=button($('cards'),name,()=>start(example(mode,index)))
    card.insertBefore(image('./assets/card-'+mode+'-'+index+'.webp',''),card.firstChild)
  })
  Array.from($('tabs').children).forEach((b,i)=>b.classList.toggle('on',i===mode))
}
modes.forEach((name,i)=>button($('tabs'),name,()=>{mode=i;page=0;gallery()}))
$('prev').onclick=()=>{page--;gallery()}
$('next').onclick=()=>{page++;gallery()}
$('empty').onclick=()=>start(blank(mode))
$('back').onclick=()=>{if(!busy) gallery()}
$('resume').onclick=()=>start()
function start(work) {
  if (busy) return
  if (work) {
    if(state && undo.length) {
      $('confirm').hidden=false
      $('replace').onclick=()=>{undo=[];$('confirm').hidden=true;start(work)}
      return
    }
    cache.clear()
    local.clear()
    $('upload').querySelector('span').textContent='上传素材'
    state=work
    undo=[]
    selected=state.items.some(m=>m.id) && state.mode===0 ? 4 : 0
  }
  mode=state.mode
  $('home').hidden=true
  $('studio').hidden=false
  $('label').textContent=modes[mode]
  $('message').hidden=true
  folded=false
  refresh('pics')
}
$('cancel').onclick=()=>$('confirm').hidden=true
function record() {
  undo.push(copy({state,selected}))
  if(undo.length>12) undo.shift()
  $('undo').disabled=false
}
$('undo').onclick=()=>{
  if (!undo.length || busy) return
  const prev=undo.pop()
  selected=prev.selected
  state=prev.state
  refresh(tab)
}
function fit() {
  if (!plan || $('studio').hidden) return
  const s=Math.min(($('stage').clientWidth-8)/plan.width,($('stage').clientHeight-8)/plan.height)
  paper.style.width=plan.width*s+'px'
  paper.style.height=plan.height*s+'px'
}
window.addEventListener('resize',fit)
function paint() {
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
    draw(canvas.getContext('2d'),state,plan,cache,assets)
  })
}
function refresh(view) {
  tab=view
  $('panel').hidden=folded
  $('fold').textContent=folded?'展开面板':'收起面板'
  $('undo').disabled=!undo.length
  $('pics').className=tab==='pics'?'on':''
  $('words').className=tab==='words'?'on':''
  $('form').hidden=tab!=='words'
  $('library').hidden=tab!=='pics'
  $('pos').textContent='第 '+(selected+1)+' 格'
  if(tab==='words') fields()
  plan=layout(state,!folded)
  if (canvas.width!==plan.width || canvas.height!==plan.height) {
    canvas.width=plan.width
    canvas.height=plan.height
  }
  fit()
  const box=plan.boxes.find(b=>b.index===selected)
  $('mark').hidden=folded || mode===2
  Object.assign($('mark').style,{left:box.x/plan.width*100+'%',top:box.y/plan.height*100+'%',
    width:box.w/plan.width*100+'%',height:box.h/plan.height*100+'%'})
  const r=++revision, used=new Set()
  for(const s of [state,...undo.map(u=>u.state)]) for(const m of s.items) used.add(m.id)
  for(const id of cache.keys()) if(!used.has(id)) {cache.delete(id);local.delete(id)}
  paint()
  preload(state).then(()=>{if(revision===r)paint()},()=>{if(revision===r)notify('有图片没加载出来，点格子换一张')})
}
$('fold').onclick=()=>{folded=!folded;refresh(tab)}
$('pics').onclick=()=>refresh('pics')
$('words').onclick=()=>refresh('words')
function fields() {
  const form=$('form'), m=current(), slot=slotFor(assets,m.id)
  form.textContent=''
  function field(name,obj,key,max,value=obj[key],multi=false) {
    const label=document.createElement('label'), span=document.createElement('span')
    span.textContent=name
    const input=document.createElement(multi?'textarea':'input')
    if(multi) input.rows=2
    input.value=value
    input.maxLength=max
    let changed=false
    input.oninput=()=>{
      if(!changed){record();changed=true}
      const v=input.value.split('\n').slice(0,2).join('\n')
      if (v!==input.value) input.value=v
      obj[key]=v
      paint()
    }
    label.append(span,input)
    form.appendChild(label)
  }
  field('配文',m,'caption',40,m.caption,true)
  if(slot) field('图内字',m,'line',32,m.line??slot.original,true)
  field('标题',state,'title',32)
  if(mode===1) field('档名',state.rows,m.row,10)
  if(mode===4) state.columns.forEach((v,i)=>field(i?'右列':'左列',state.columns,i,10))
  button(form,'清空此格',()=>{record();state.items[selected]=tile('',m.caption,m.row);refresh('pics')})
  if(mode===1) {
    button(form,'加一格',()=>{
      if(state.items.length>=16)return notify('最多放 16 张')
      record();state.items.push(tile('','',m.row));selected=state.items.length-1;refresh('pics')
    })
    if(state.items.length>1) button(form,'删一格',()=>{record();state.items.splice(selected,1);selected=0;refresh(tab)})
  }
}
function put(id,index=selected) {
  if (busy) return
  const m=state.items[index]
  record()
  state.items[index]=tile(id,m.caption,m.row)
  selected=index
  if(!m.id && state.items.some(item=>!item.id))selected=state.items.findIndex(item=>!item.id)
  refresh('pics')
}
function photos() {
  const box=$('photos')
  box.textContent=''
  const chosen=list.filter(item=>group==='精选'||item.group===group||(group==='可改字'&&item.type==='editable'))
  let cursor=0
  function batch(){
    const end=Math.min(chosen.length,cursor+30)
    for(;cursor<end;cursor++){
      const item=chosen[cursor]
      const b=button(box,'',()=>put(item.id))
      b.appendChild(image('./assets/'+item.id+'.webp',item.name))
      if (item.type==='editable') {
        const badge=document.createElement('b')
        badge.textContent= item.slot.original?'换字':'加字'
        b.appendChild(badge)
      }
      const grip=document.createElement('i')
      grip.className='grip'
      grip.textContent='✥'
      b.appendChild(grip)
      b.onpointerdown=e=>drag(e,item.id)
    }
  }
  box.onscroll=()=>{if(box.scrollTop+box.clientHeight>=box.scrollHeight-100)batch()}
  batch()
  box.scrollTop=0
}
for (const key of new Set(['精选','诡秘之主','可改字',...list.map(m=>m.group)])) {
  const b=button($('groups'),key,()=>{
    group=key
    Array.from($('groups').children).forEach(el=>el.classList.toggle('on',el===b))
    photos()
  },key===group)
}
function hit(e) {
  const bounds=canvas.getBoundingClientRect()
  if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)return {}
  return findTarget(plan,(e.clientX-bounds.left)*plan.width/bounds.width,(e.clientY-bounds.top)*plan.height/bounds.height)
}
function drag(e,id,from) {
  if(busy || !id || !e.isPrimary) return
  const source=e.currentTarget
  let ghost,ready=from!=null || e.pointerType==='mouse' || e.target.className==='grip'
  const hold=setTimeout(()=>{ready=true;show(e)},260)
  function show(p){
    if(!ghost){
      ghost=image(local.get(id)||'./assets/'+id+'.webp','')
      ghost.className='ghost'
      document.body.appendChild(ghost)
    }
    ghost.style.transform='translate('+(p.clientX-35)+'px,'+(p.clientY-70)+'px)'
  }
  function shift(p) {
    if(p.pointerId!==e.pointerId || Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY)<6)return
    if(!ready)return end()
    show(p)
  }
  function end(p) {
    if(p && p.pointerId!==e.pointerId)return
    clearTimeout(hold)
    source.onpointermove=source.onpointerup=source.onpointercancel=source.onlostpointercapture=null
    if(!ghost)return
    ghost.remove()
    if(!p || p.type!=='pointerup')return
    source.addEventListener('click',block,true)
    function block(ev){ev.stopImmediatePropagation();ev.preventDefault()}
    setTimeout(()=>source.removeEventListener('click',block,true),350)
    const target=hit(p)
    if(from==null){if(target.index!=null)put(id,target.index);return}
    if(target.index==null && !(mode===1 && target.row!=null))return
    record()
    const item=state.items[from]
    move(state,from,target)
    selected=mode===1?state.items.indexOf(item):target.index
    refresh('pics')
  }
  source.setPointerCapture(e.pointerId)
  source.onpointermove=shift
  source.onpointerup=source.onpointercancel=source.onlostpointercapture=end
}
canvas.onpointerdown=e=>{
  const t=hit(e)
  if(!folded && !t.field && t.index!=null) drag(e,state.items[t.index].id,t.index)
}
canvas.onclick=e=>{
  const t=hit(e)
  folded=false
  if(t.index!=null)selected=t.index
  if(t.field==='row'){
    const i=state.items.findIndex(m=>m.row===t.row)
    if(i>=0)selected=i
    else {record();state.items.push(tile('','',t.row));selected=state.items.length-1}
  }
  refresh(t.field?'words':'pics')
  if(t.field){
    const fields=$('form').querySelectorAll('input,textarea')
    const i=t.field==='title'?fields.length-1-(mode===4?2:mode===1?1:0):t.field==='row'||t.field==='right'?fields.length-1:t.field==='left'?fields.length-2:0
    fields[i].focus()
  }
}
let build
version(window.xhs).then(v=>build=v)
$('upload').onclick=async()=>{
  if (busy) return
  const work=state, index=selected, r=revision
  try {
    const url=await pick(window.xhs,()=>$('file').click(),build)
    if(url && r===revision) await acceptImage(url,work,index)
  } catch(e) {
    if(!/cancel|取消/i.test(e.errMsg||''))notify('选图失败，请检查相册权限')
  }
}
$('file').onchange=async e=>{
  const file=e.target.files[0], work=state, index=selected
  e.target.value=''
  if(!file || busy)return
  if(!file.type.startsWith('image/'))return notify('请选择一张图片')
  const url=URL.createObjectURL(file)
  try{await acceptImage(url,work,index)} finally{URL.revokeObjectURL(url)}
}
async function acceptImage(url,work,index) {
  try{
    const img=await new Promise((resolve,reject)=>{
      const pic=new Image()
      pic.onload=()=>resolve(pic)
      pic.onerror=reject
      pic.src=url
    })
    if(state!==work)return
    const thumb=document.createElement('canvas'),scale=Math.min(1,680/Math.max(img.width,img.height))
    thumb.width=Math.max(1,Math.round(img.width*scale));thumb.height=Math.max(1,Math.round(img.height*scale))
    thumb.getContext('2d').drawImage(img,0,0,thumb.width,thumb.height)
    const id='local-'+(++serial)
    cache.set(id,thumb)
    local.set(id,thumb.toDataURL('image/jpeg',.85))
    put(id,index)
    $('upload').querySelector('span').textContent='重新上传'
  }catch{notify('图片无法打开，请换一张')}

}
$('save').onclick=()=>output(false)
$('publish').onclick=()=>output(true)
async function output(publish){
  if(busy)return
  if(!state.items.some(m=>m.id))return notify('先选一张图吧')
  busy=true
  $('save').disabled=true
  $('publish').disabled=true
  $('studio').classList.add('busy')
  const out=document.createElement('canvas')
  try{
    const snapshot=copy(state), dims=layout(snapshot)
    await limit(preload(snapshot),10000)
    const ratio=Math.min(1,1920/dims.height)
    out.width=Math.round(dims.width*ratio);out.height=Math.round(dims.height*ratio)
    const ctx=out.getContext('2d')
    ctx.scale(ratio,ratio)
    draw(ctx,snapshot,dims,cache,assets)
    const url=out.toDataURL('image/jpeg',.94)
    if(publish) return await post(window.xhs,url)
    const tip=await album(window.xhs,url,REWARD_ENABLED)
    $('tip').hidden=!tip
    $('reward').disabled=false
    $('mask').hidden=false
  }catch(err){
    notify(err?.errMsg || err?.message || '保存失败，请检查相册权限后重试')
  }finally{
    out.width=out.height=1
    $('save').disabled=busy=false
    $('studio').classList.remove('busy')
    $('publish').disabled=false
  }
}
$('done').onclick=()=>$('mask').hidden=true
$('reward').onclick=async()=>{
  if($('mask').hidden || $('tip').hidden || $('reward').disabled)return
  $('reward').disabled=true
  try{await limit(window.xhs.miniTool.rewardAuthor(),30000)}
  catch{notify('赞赏未完成，图片已保存')}
  finally{$('tip').hidden=true}
}
photos()
gallery()
