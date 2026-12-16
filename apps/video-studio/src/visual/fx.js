import {isPicture} from './stickers.js'
import {careerTypes,validCareerFx,drawCareerFx} from './careerFx.js'
import {mapTiming,mapTypes,validMapFx,drawMapFx} from './mapFx.js'

export const fxTypes=[...careerTypes,...mapTypes]
export const sceneFx=(script,scene)=>scene.card ? script[scene.card+'Fx'] : script.segments[scene.index].fx
const loaded=new WeakMap()
const checked=new WeakSet()
const keyPattern=/^[a-zA-Z0-9_-]{1,64}$/

export function validateFx(script,{preview=false}={}) {
  const assets=script.fxAssets===undefined?{}:script.fxAssets
  if(!assets || typeof assets!=='object'||Array.isArray(assets)||Object.keys(assets).length>64)
    throw Error('特效图库需为对象，最多 64 张')
  let size=0
  for(const [id,src] of Object.entries(assets)){
    if(!keyPattern.test(id)||!isPicture(src))throw Error('特效图片编号或格式无效 '+id)
    size+=src.length
  }
  if(size>24*1024*1024)throw Error('特效图库编码后超过 24 MB')
  function check(list,slot,total){
    if(list===undefined)return
    if(!Array.isArray(list)||list.length>12)throw Error(slot+' 特效应为数组，最多 12 层')
    list.forEach((fx,i)=>{
      const label=slot+' 特效 '+(i+1)
      if(!fx || !(validMapFx(fx)||validCareerFx(fx)))throw Error(label+' 类型或参数错误')
      if(fx.at!==undefined&&!(Number.isFinite(fx.at)&&fx.at>=0&&fx.at<128)
        ||fx.beats!==undefined&&!(Number.isFinite(fx.beats)&&fx.beats>0&&fx.beats<=128))
        throw Error(label+' 起拍或时长错误')
      const hit=mapTypes.includes(fx.type)?mapTiming(fx).hit:0
      if((!preview && total>0 && (fx.at??0)+hit>=total) || hit>=(fx.beats??Infinity))
        throw Error(label+' 起拍或冲击点超出时长，请调小 at 或 hit')
      if(fx.type==='logFinale'&&(slot!=='片尾'||fx.markers?.some(m=>m.index>script.segments.length)))
        throw Error(label+' 对数总览仅限片尾，标记不能超出段数')
      for(const id of fx.images??(fx.image?[fx.image]:[]))
        if(!Object.hasOwn(assets,id)) throw Error(label+' 缺少图片 '+id)
    })
  }
  check(script.introFx,'片头',script.introBeats)
  check(script.outroFx,'片尾',script.outroBeats)
  script.segments.forEach((e,i)=>check(e.fx,'第 '+(i+1)+' 段',e.beats))
}

// Editors replace script and asset objects immutably. Share pending decodes across seek requests.
export async function prepareFx(script){
  if(!checked.has(script)){
    validateFx(script,{preview:true})
    checked.add(script)
  }
  const assets=script.fxAssets
  if(!assets)return
  if(!loaded.has(assets)){
    const pictures=new Map()
    const ready=Promise.all(Object.entries(assets).map(async ([id,src])=>{
      const image=new Image()
      image.src=src
      try {
        await image.decode()
        pictures.set(id,await createImageBitmap(image))
      }catch{throw Error('特效图片无法解码 '+id)}
    }))
    loaded.set(assets,{pictures,ready})
  }
  await loaded.get(assets).ready
}

export function activeFx(config,script,scene){
  const list=sceneFx(script,scene)
  if(!list?.length)return []
  const layers=[]
  const total=scene.card ? script[scene.card+'Beats'] : script.segments[scene.index].beats
  for(const fx of list){
    const at=fx.at??0, beats=fx.beats??(total-at)
    const beat=scene.elapsed*config.bpm/60-at
    if(beat < -1e-8 || beats<=0 || beat>beats+1e-8 || (beat>=beats-1e-8 && at+beats<total))continue
    const local=Math.min(beats,Math.max(0,beat))
    layers.push({fx,beats,beat:local,seconds:local*60/config.bpm,progress:local/beats})
  }
  return layers
}

export function drawFx(ctx,config,script,scene){
  const {layout,layers}=scene
  const images=loaded.get(script.fxAssets)?.pictures
  for(const {fx,...times} of layers){
    const state={config,script,scene,layout,...times,image:key=>images?.get(key)}
    ctx.save()
    try {
      ctx.setTransform(layout.unit,0,0,layout.unit,0,0)
      ctx.globalAlpha=1
      ctx.globalCompositeOperation='source-over'
      if(mapTypes.includes(fx.type))drawMapFx(ctx,fx,state)
      else drawCareerFx(ctx,fx,state)
    } finally {ctx.restore()}
  }
}

// Marker 0 denotes the opening quote. Other markers follow their event on reorder.
export function withTimeline(script,segments){
  const patch={segments}
  if(script.outroFx?.some(f=>f.markers)){
    patch.outroFx=script.outroFx.map(f=>{
      if(!f.markers)return f
      const markers=f.markers.map(m=>m.index===0?m:
        {...m,index:segments.indexOf(script.segments[m.index-1])+1}).filter((m,i)=>m.index||!f.markers[i].index)
      return {...f,markers:markers.length?markers:undefined}
    })
  }
  return patch
}

// No prose, scores, locks, publication metadata or audio are accepted from a layer pack.
export function exportFx(s){
  return {format:'studio-fx',name:s.name+' · 特效',fxAssets:s.fxAssets,introFx:s.introFx,outroFx:s.outroFx,
    chartScale:s.introAuction?.chartScale,segments:s.segments.map(e=>e.fx??[])}
}
export function importFx(s,pack){
  if(s.lock)throw Error('请先复制锁版脚本')
  if(pack?.format!=='studio-fx'||!Array.isArray(pack.segments)||pack.segments.length!==s.segments.length)
    throw Error('特效包类型或段数不匹配，请核对台本')
  const {fxAssets,introFx,outroFx,chartScale}=pack
  if(chartScale!==undefined&&!['linear','log'].includes(chartScale))throw Error('片头坐标无效')
  const segments=s.segments.map((e,i)=>{
    const fx=pack.segments[i]
    if(!Array.isArray(fx))throw Error('段落特效应为数组')
    return {...e,fx:fx.length?fx:undefined}
  })
  const update={segments,fxAssets,introFx,outroFx}
  if(s.introAuction)update.introAuction={...s.introAuction,chartScale}
  validateFx({...s,...update})
  return update
}
