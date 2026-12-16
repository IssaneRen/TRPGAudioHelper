import React,{useRef,useEffect,useState} from 'react'
import {Download,ImagePlus} from 'lucide-react'
import {download,fileData} from './library'
import {drawCover} from './visual/cover'
import {coverSizes,paintCover,coverFile,packCovers} from './visual/coverSizes'

async function decode(src) {
  const image=new Image()
  image.src=src
  await image.decode()
  return image
}
const png=canvas=>new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(Error('封面导出失败')),'image/png')
})

export function CoverPanel({script,change,notify}) {
  const canvases=useRef([]),input=useRef()
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false)
  const initial=script.name.split(/\s+·\s+/).at(-1).trim()
  const [name,set]=useState(initial)
  useEffect(()=>{
    let active=true
    setReady(false)
    async function prepare() {
      let source
      if(script.cover) source=await decode(script.cover)
      else {
        source=document.createElement('canvas')
        source.width=1080
        source.height=1440
        drawCover(source.getContext('2d'),script,name.trim()||initial)
      }
      if(!active)return
      coverSizes.forEach((size,i)=>paintCover(canvases.current[i],source,size))
      setReady(true)
    }
    prepare().catch(()=>{if(active)notify('封面读取失败，请检查原图')})
    return ()=>{active=false}
  },[script,name,initial])
  async function replace(file) {
    if(!file)return
    setBusy(true)
    try {
      const cover=await fileData(file,'image')
      await decode(cover)
      if(input.current)change({cover})
    } catch(error){notify(error.message||'原图读取失败')}
    finally {setBusy(false)}
  }
  async function save(index) {
    setBusy(true)
    try {
      if(index!==undefined){
        download(await png(canvases.current[index]),script.name+'-'+coverFile(coverSizes[index]))
      } else {
        const images=[]
        for(const canvas of canvases.current)images.push(new Uint8Array(await (await png(canvas)).arrayBuffer()))
        download(new Blob([packCovers(images)],{type:'application/zip'}),script.name+'-封面合集.zip')
      }
    } catch {notify('导出失败，请重新打开封面再试')}
    finally {setBusy(false)}
  }
  return <>
    <div className="row wrap">
      <p className="grow">原图等比居中，空白处补黑。点图下载 PNG。</p>
      {!script.lock&&<>
        <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={input}
          onChange={e=>{replace(e.target.files[0]);e.target.value=''}}/>
        <button disabled={busy} onClick={()=>input.current.click()}><ImagePlus/>{script.cover?'更换原图':'选择原图'}</button>
      </>}
    </div>
    {!script.cover&&<label>封面主角<input value={name} onChange={e=>set(e.target.value)} maxLength={24}/></label>}
    <div className="poster-set">
      {coverSizes.map(({ratio,width,height},i)=>
        <button key={ratio} disabled={!ready||busy} onClick={()=>save(i)} aria-label={'下载 '+ratio+' PNG 封面'}>
          <canvas ref={el=>{canvases.current[i]=el}} width={width} height={height}/>
          <span>{ratio} <small>{width} × {height}</small></span>
        </button>)}
    </div>
    <button className="primary" disabled={!ready||busy} onClick={()=>save()}><Download/>{busy?'处理中…':'打包下载 '+coverSizes.length+' 张封面 · ZIP'}</button>
  </>
}
