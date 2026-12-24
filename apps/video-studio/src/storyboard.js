export const imageExtensions='.jpg,.jpeg,.png,.webp,.avif,.gif'
export const validImage=name=>typeof name==='string' && name.length<=255 && name.trim()===name &&
  !/[\\/:*?"<>|\x00-\x1f]/.test(name) && /^.+\.(?:png|jpe?g|webp|avif|gif)$/i.test(name)
export const fileKey=name=>name.normalize('NFC').toLowerCase()
export function matchFiles(files){
  const matches=new Map()
  for(const file of files){
    if(!validImage(file.name))continue
    const key=fileKey(file.name)
    // A duplicate basename in two directories must never silently select one.
    matches.set(key,matches.has(key)?null:file)
  }
  return matches
}

export const numberLabel=(index,width=3)=>String(index+1).padStart(width,'0')
export function timecode(frame,fps){
  const ms=Math.round(frame*1000/fps)
  return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0')
}
export const overlaps=(a,b)=>a.start<b.end&&a.end>b.start
export function captionLinks({shots,captions}){
  const links=shots.map(()=>[])
  captions.forEach((cue,index)=>{
    const linked=shots.map((s,i)=>overlaps(s,cue)?i:-1).filter(i=>i!==-1)
    for(const i of linked)links[i].push({index,first:linked[0],last:linked.at(-1)})
  })
  return links
}

const exact=(obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k))
const text=(s,max)=>typeof s==='string' && s.length<=max && !/data:\s*[^,]*;base64,/i.test(s)
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
export function validateBoard(doc){
  if(!exact(doc,['id','name','fps','shots','captions'])||typeof doc.id!=='string'||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(doc.id)||!text(doc.name,120)||!doc.name.trim()||!integer(doc.fps,1,120)||
    !Array.isArray(doc.shots)||!integer(doc.shots.length,1,2000)||
    !Array.isArray(doc.captions)||doc.captions.length>2000)throw Error('请检查分镜稿格式、稿名和帧率')
  let end=0
  doc.shots.forEach((s,i)=>{
    const label='第 '+(i+1)+' 镜'
    if(!exact(s,['start','end','title','kind','role','image','visual','notes','edit'])||
       s.start!==end||!integer(s.end,end+1,86400*doc.fps))throw Error(label+'的字段或帧范围不正确')
    if(!text(s.title,160)||!s.title.trim()||!text(s.kind,80)||!text(s.role,160)||
       !['visual','notes','edit'].every(k=>text(s[k],4000)))throw Error(label+'缺少标题或文字不合要求')
    if(s.image!==''&&!validImage(s.image))throw Error(label+'请只填图片文件名，如 shot_001.jpg')
    end=s.end
  })
  doc.captions.forEach((c,i)=>{
    if(!exact(c,['start','end','summary','text'])||!integer(c.start,doc.captions[i-1]?.start??0,end-1)||
       !integer(c.end,c.start+1,end)||!text(c.summary,1000)||!text(c.text,4000))throw Error('请检查字幕 S'+numberLabel(i,2))
  })
  if(new Blob([JSON.stringify({document:doc,revision:0})]).size>2*1024*1024)throw Error('分镜稿不能超过 2 MB')
  return doc
}
