import React,{useEffect,useRef,useState} from 'react'
import {fileData,sendFile} from './library.js'
import {importFx,exportFx,prepareFx,validateFx} from './visual/fx.js'

const templates={
  stamp:['盖章',{text:'拿下！'}],shout:['弹字',{text:'反击！'}],
  confetti:['彩纸',{count:44}],pig:['小猪反应',{face:'seven',caption:'到我了'}],
  digits:['数字逐拍',{text:'1234',step:.5}],barrage:['弹幕',{text:'7'}],
  wave:['挥手登场',{image:'pic1'}],spotlight:['聚光特写',{image:'pic1',beats:7}],
  photos:['轮播图',{images:['pic1'],every:2}],logFinale:['对数总览',{markers:[{index:1,label:'开局'}]}],
  mapTear:['地图撕裂',{strength:.8,hit:1,echoes:[4,7]}],mapPulse:['地图冲击',{hit:1}]
}
const pretty=list=>JSON.stringify(list??[],null,2)
export function FxPanel({s,i,change,notify}){
  const [slot,select]=useState('fx')
  const list=slot==='fx'?s.segments[i].fx:s[slot]
  const [draft,write]=useState(pretty(list))
  const [busy,wait]=useState(false)
  const active=useRef()
  useEffect(()=>{active.current=s;return ()=>{active.current=null}},[s])
  useEffect(()=>write(pretty(list)),[slot,list])
  const assets=s.fxAssets??{}
  function parse(){
    const data=JSON.parse(draft)
    if(!Array.isArray(data))throw Error('请填写数组，清空用 []')
    return data
  }
  function apply(){
    try{
      const data=parse()
      const fx=data.length?data:undefined
      const update=slot==='fx'?{segments:s.segments.map((e,j)=>j===i?{...e,fx}:e)}:{[slot]:fx}
      validateFx({...s,...update})
      change(update)
      write(pretty(fx))
      notify('已应用到当前脚本，记得保存')
    }catch(err){notify(err.message)}
  }
  async function upload(file){
    if(!file)return
    wait(true)
    try{
      let n=1
      while(Object.hasOwn(assets,'pic'+n))n++
      const fxAssets={...assets,['pic'+n]:await fileData(file,'image')}
      await prepareFx({...s,fxAssets})
      if(active.current===s) change({fxAssets})
      else notify('脚本已切换或修改，请重新选图')
    }catch(err){notify(err.message)}finally{wait(false)}
  }
  async function load(file){
    if(!file)return
    wait(true)
    try{
      if(file.size>28*1024*1024)throw Error('特效包超过 28 MB')
      const pack=JSON.parse(await file.text())
      const update=importFx(s,pack)
      await prepareFx({...s,...update})
      if(active.current!==s)return notify('脚本已切换或修改，请重新选择特效包')
      if(confirm('按顺序替换片头、片尾、所有段落的公共特效和图库？保留原贴纸、剧情、音乐及拍数。小猪或轮播图会隐藏本段原贴纸。')){
        change(update)
        notify('特效包已应用，请预览后保存')
      }
    }catch(err){notify(err.message)}finally{wait(false)}
  }
  function remove(id){
    const fxAssets={...assets}
    delete fxAssets[id]
    try{
      validateFx({...s,fxAssets})
      change({fxAssets:Object.keys(fxAssets).length?fxAssets:undefined})
    }catch(err){notify(err.message+'，请先移除引用')}
  }
  return <details className="public-fx">
    <summary>公共特效 · 本段 {s.segments[i].fx?.length??0} 层</summary>
    <div className="split">
      <label>作用位置<select value={slot} onChange={ev=>select(ev.target.value)} disabled={draft!==pretty(list)}>
        <option value="fx">第 {i+1} 段</option><option value="introFx">片头</option><option value="outroFx">片尾</option>
      </select></label>
      <label>添加一层<select value="" onChange={ev=>{
        const type=ev.target.value
        if(type)try{write(pretty([...parse(),{type,...templates[type][1]}]))}catch(err){notify(err.message)}
      }}>
        <option value="">选择效果…</option>
        {Object.entries(templates).map(([id,[name]])=><option key={id} value={id} disabled={id==='logFinale'&&slot!=='outroFx'}>{name}</option>)}
      </select></label>
    </div>
    <small>{slot!=='fx'&&!s[slot==='introFx'?'introBeats':'outroBeats']?'该位置已关闭，请先设置拍数。':''}at 从第 0 拍算起，beats 为持续拍数。后写的层在上方，清空填 []。小猪和轮播图会隐藏本段原贴纸。</small>
    <textarea aria-label="特效 JSON" spellCheck={false} value={draft} rows={7} onChange={e=>write(e.target.value)}/>
    <div className="row"><button disabled={busy} onClick={apply}>应用特效</button>
      <button onClick={()=>write(pretty(list))}>撤销输入</button></div>
    {draft!==pretty(list)&&<small>请先应用，切段会放弃未应用的输入。</small>}
    <label>脚本图库 · 用图片编号替换 pic1
      <input type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={ev=>{
        upload(ev.target.files[0]);ev.target.value=''
      }}/></label>
    <button disabled={busy||draft!==pretty(list)} onClick={()=>sendFile(exportFx(s))}>导出整本特效包</button>
    <label>导入同段数特效包<input type="file" accept=".json,application/json" disabled={busy||draft!==pretty(list)}
      onChange={ev=>{load(ev.target.files[0]);ev.target.value=''}}/></label>
    {Object.entries(assets).map(([id,src])=><div className="row" key={id}>
      <img width={40} height={40} style={{objectFit:'contain'}} alt="" src={src}/>
      <code>{id}</code><button disabled={busy} onClick={()=>remove(id)}>移除</button>
    </div>)}
  </details>
}
