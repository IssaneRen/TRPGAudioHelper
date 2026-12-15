import React,{useRef,useLayoutEffect,useState} from 'react'
import {Download} from 'lucide-react'
import {download} from './library'
import {drawCover} from './visual/cover'
import {isPicture} from './visual/stickers'

export function CoverPanel({script,notify}) {
  const ref=useRef()
  const hasCover=isPicture(script.cover)
  const [art,select]=useState(hasCover)
  const initial=script.name.split(/\s+·\s+/).at(-1).trim()
  const [name,set]=useState(initial)
  useLayoutEffect(()=>{
    if(!art) drawCover(ref.current.getContext('2d'),script,name.trim()||initial)
  },[art,script,name])
  async function save(){
    try {
      const canvas=art?document.createElement('canvas'):ref.current
      if(art) {
        const img=ref.current
        await img.decode()
        canvas.width=img.naturalWidth
        canvas.height=img.naturalHeight
        canvas.getContext('2d').drawImage(img,0,0)
      }
      canvas.toBlob(blob=>blob?download(blob,script.name+(art?' · 插画':' · 实际走势')+'.png'):notify('封面生成失败'))
    } catch {notify('无法读取封面，请切换到实际走势')}
  }
  return <>
    {hasCover&&<div className="row tabs">
      <button className={art?'active':''} onClick={()=>select(true)}>综艺插画</button>
      <button className={!art?'active':''} onClick={()=>select(false)}>实际走势</button>
    </div>}
    {art?<img className="poster-preview" ref={ref} src={script.cover} alt="综艺插画封面"/>:<>
      <label>封面主角<input value={name} onChange={e=>set(e.target.value)} maxLength={24}/></label>
      <canvas className="poster-preview" ref={ref} width={1080} height={1440} aria-label="实际走势封面"/>
    </>}
    <p>{art?'插画中的曲线为示意。':'按开盘价和每段收盘价绘制，横轴为事件顺序。'}封面单独下载，视频片头不变。</p>
    <button className="primary" onClick={save}><Download/>下载 PNG 封面</button>
  </>
}
