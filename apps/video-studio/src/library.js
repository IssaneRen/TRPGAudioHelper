import {validateLive} from './live.js'
import {validateFx} from './visual/fx.js'
import {validAuction} from './visual/auction.js'
import {isPicture,validSticker} from './visual/stickers.js'
import {duration} from './timing.js'
import {originalTrack,playbackConfig,withNewId} from './score.js'

import {validTicker} from './visual/ticker.js'
import {frameFormats} from './visual/format.js'
export const endpoint = '/site-api/api/video-studio'
export async function api(actor, body) {
  const r = await fetch(endpoint, {cache:'no-store', ...(body ? {
    method:'POST', headers:{'Content-Type':'application/json','x-video-account':actor.id},
    body:JSON.stringify(body)
  } : {})})
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('请重新登录并核对账号权限'), {auth:true})
  if (r.status === 413) throw Error('配置过大，请缩小素材或拆分脚本')
  const data = await r.json()
  if (!r.ok) throw Error(data.error || '无法连接内置库')
  return data
}
export function cache(user, value) {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('issane-video',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('drafts')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('drafts',value?'readwrite':'readonly')
      const store=tx.objectStore('drafts')
      const op=value?store.put(value,user):store.get(user)
      tx.oncomplete=()=>{
        db.close()
        if(value) document.cookie='studio_'+encodeURIComponent(user)+'='+encodeURIComponent(JSON.stringify(value.last))+'; Path=/apps/video-studio/; SameSite=Strict; Max-Age=31536000; Secure'
        resolve(value||op.result||{last:{},docs:[]})
      }
      tx.onabort=()=>{db.close(); reject(tx.error)}
    }
  })
}
export const fresh = ()=>crypto.randomUUID()
export function copyScript(script) {
  const copy={...withNewId(script,fresh()),name:script.name+' · 副本'}
  if (script.lock?.settings.format==='kline' && !script.aspect) copy.aspect='classic'
  return copy
}

// Classify legacy presets for display without changing the saved or locked payload.
export const categories=['小说','电竞','人物','跑团','其他']
export function categoryOf(script){
  if (script.category) return script.category
  if (/uzi|clearlove|电竞|简自豪|厂长|明凯/i.test(script.name)) return '电竞'
  if (/诡秘之主|阿蒙|伦道夫|克莱恩|奥黛丽/.test(script.name)) return '小说'
  if (/许家印/.test(script.name)) return '人物'
  if (/SAN 值|跑团|模组/.test(script.name)) return '跑团'
  return '其他'
}
export const blank = (map)=>({title:'新段落',text:'',source:'',value:map?0:100,beats:map?16:4,x:500,y:500,shapes:[],effect:'none'})
export const settings = ({scripts,...rest})=>rest
export const stamp = seconds => [Math.floor(seconds/60),Math.floor(seconds%60)].map(n=>String(n).padStart(2,'0')).join(':')
export async function sha(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
}
export function digest(config,script) {
  return sha(new TextEncoder().encode(JSON.stringify({settings:settings(playbackConfig(config,script)),script})))
}
export function download(blob,name) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name.replace(/[\\/:*?"<>|]/g,'-')
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export function sendFile(data) {
  download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),data.name+'.json')
}
export function fileData(file,type) {
  if (!file || !(type==='image'?/^image\/(png|jpeg|webp)$/:/^audio\/[\w.+-]+$/).test(file.type)
     || file.size>(type==='image'?6:12)*1024*1024) throw Error('素材格式不支持或过大，图片上限 6 MB，音频 12 MB')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}
export const effects={none:'常规',flash:'闪光',shake:'震动',tear:'撕裂'}
function check(test, label) {
  if(!test) throw Error('请检查'+label)
}
function text(v,max,required=false) {
  return typeof v==='string' && v.length<=max && (!required || v.trim())
}
const between=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const music=(m)=>typeof m==='string' && (/^(audrey|klein|carter|san|a|b|c|d|synth|silent)$/.test(m)||/^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/]+=*$/.test(m))
export function validate(c) {
  const map=c.format==='map'
  check((map||c.format==='kline') && text(c.name,120,true) && text(c.header,200)&&text(c.footer,400),'配置名称与文案')
  check(between(c.bpm,30,300) && (music(c.music)||map&&c.music==='tier'),'音乐和节拍（30–300 BPM）')
  check(Array.isArray(c.tiers)&&(!map||c.tiers.length)&&c.tiers.length<=40&&new Set(c.tiers.map(t=>t.min)).size===c.tiers.length,'分档数量或重复的下限')
  for(const t of c.tiers) check(between(t.min,-100000,100000)&&text(t.label,80,true)&&text(t.icon,40,true)&&music(t.music)&&Object.hasOwn(effects,t.effect)&&/^#[a-f\d]{6}$/i.test(t.color),'档位名称、图标、颜色和特效')
  check(Array.isArray(c.scripts)&&between(c.scripts.length,1,100)&&new Set(c.scripts.map(s=>s.id)).size===c.scripts.length,'脚本数量或重复编号')
  for(const s of c.scripts){
    check(text(s.id,80,true)&&/^[\w-]+$/.test(s.id)&&text(s.name,160,true)&&between(s.opening,0,1e15)&&['1921','1925','custom'].includes(s.geo),'脚本名称、开盘值或地图')
    if(s.aspect!==undefined) check(!map && frameFormats.some(f=>f.id===s.aspect),'K 线画幅')
    if(s.category!==undefined) check(!map && text(s.category,24,true),'K 线脚本分类')
    if(s.cover!==undefined) check(!map && isPicture(s.cover),'K 线封面图片')
    check(!s.background||text(s.background,8388608)&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s.background),'地图图片')
    if(s.introAuction!==undefined) check(!map && validAuction(s.introAuction),'片头集合竞价')
    check(Array.isArray(s.segments)&&between(s.segments.length,1,500),'段落数量（1–500）')
    validateFx(s)
    validateLive(s,isPicture,map)
    for(const [i,e] of s.segments.entries()){
      const label='《'+s.name+'》第 '+(i+1)+' 段'
      if(e.ticker!==undefined) check(!map && s.segments[0].ticker && validTicker(e.ticker,i===0,e.sticker),label+'的位格、状态、徽章或关键词（首段需位格和状态，关键词与贴纸错开）')
      if(e.sticker!==undefined) check(!map && validSticker(e.sticker),label+'的表情图、动效、拍数或短句')
      check(text(e.title,200,true)&&text(e.text,8000)&&text(e.source,4000)&&between(e.beats,.125,128)&&between(e.value,-1e15,1e15)&&Object.hasOwn(effects,e.effect),label+'的标题、文案、数值及拍数')
      check(between(e.x,0,1000)&&between(e.y,0,1000)&&Array.isArray(e.shapes)&&e.shapes.length<=150&&e.shapes.every(v=>text(v,100))&&
       (e.polygon===undefined||Array.isArray(e.polygon)&&e.polygon.length<=2048&&e.polygon.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>between(n,0,1000)))),label+'的坐标')
    }
    for(const card of ['intro','outro']){
      check(between(s[card+'Beats']??0,0,128)&&text(s[card+'Text']??'',4000),'片头和片尾')
    }
    if(s.scoreId!==undefined) check(!map && typeof s.scoreId==='string' && originalTrack(s),'脚本原配乐')
    if(s.score!==undefined) check(!map && music(s.score?.music) && between(s.score.bpm,30,300),'脚本配乐和节奏')
    if(s.score?.skipBeats!==undefined) check(between(s.score.skipBeats,0,1e15),'配乐跳过拍数')
    check(duration(playbackConfig(c,s),s)<=600,'《'+s.name+'》时长，单个视频最长 10 分钟')
  }
}
// Only server records confer a lock. Never silently overwrite a locked row with an older draft.
export function reconcile(local,remote) {
  if (!remote) return local
  const locked=remote.config.scripts.filter(s=>s.lock)
  const scripts=local.config.scripts.slice()
  for(const item of locked){
    const index=scripts.findIndex(s=>s.id===item.id)
    if(index<0) scripts.push(item)
    else {
      const {lock,...original}=item
      if (!scripts[index].lock && JSON.stringify(scripts[index])!==JSON.stringify(original))
        scripts.push(copyScript(scripts[index]))
      scripts[index]=item
    }
  }
  return {...local,config:{...local.config,scripts}}
}

// A collection can span several independently versioned documents. Keep the owning
// document with each option so a duplicate script id cannot target the wrong lock.
export function scriptChoices(active,remote,local=[]){
  if(!active) return []
  const current=remote.find(d=>d.config.id===active.id)?.config
  const key=current?.libraryId||current?.id
  const related=active.format==='kline' && current ?
    remote.filter(({config:r})=>r.format==='kline' && r.id!==active.id && (r.libraryId||r.id)===key):[]
  const docs=[{config:active},...related.map(r=>{
    const draft=local.find(d=>d.config.id===r.config.id)
    return draft?reconcile(draft,r):r
  })]
  return docs.flatMap(doc=>doc.config.scripts.map(script=>({
    doc,script,key:doc.config.id+'/'+script.id,category:categoryOf(script)
  })))
}
