// 本地离线台本 → 工作室配置。转换器不读盘、不请求外部资源，也不继承锁版。
import {validate} from './library.js'

const lines = value => Array.isArray(value) ? value.join('\n') : value ?? ''
const round = n => +n.toFixed(6)
const icons = Array.from('😇😊🙂🤨😟😰😱👿👹💀☠👁🕷🐙🕳⚰')

function convertTier(t, i) {
  const fx = lines(t.fx)
  return {
    min:t.min, label:t.name ?? t.rating, icon:icons[i] ?? '●', color:t.color,
    music:/^[a-d]$/i.test(t.bgm) ? t.bgm.toLowerCase() :
      t.min >= 0 ? 'a' : t.min >= -12 ? 'b' : t.min >= -32 ? 'c' : 'd',
    effect:/撕裂/.test(fx) ? 'tear' : /震屏|抖动/.test(fx) ? 'shake' : /泛光/.test(fx) ? 'flash' : 'none'
  }
}

function geometry(sc, geo) {
  const map=sc.map ?? {}
  const w=map.w ?? 1000, h=map.h ?? (geo==='1925' ? 375 : 1000)
  if (![w,h].every(n=>Number.isFinite(n)&&n>0)) throw Error('地图尺寸无效')
  const side=Math.max(w,h)
  function point([x,y]) {
    if (![x,y].every(Number.isFinite)) throw Error('地图坐标无效')
    return [round((x+(side-w)/2)*1000/side),round((y+(side-h)/2)*1000/side)]
  }
  return r=>{
    const polygon=r.poly?.map(point)
    const anchor=r.at ?? r.label ?? map.geo?.shapes?.[r.shapes?.[0]]?.c
    const [x,y]=anchor ? point(anchor) : polygon?.length ?
      [0,1].map(i=>round(polygon.reduce((s,p)=>s+p[i],0)/polygon.length)) : [500,500]
    return {x,y,shapes:r.shapes ?? [],...(polygon?.length>=3 ? {polygon} : {})}
  }
}

function cite(r, sc) {
  const facts=(r.factors ?? []).map(f=>typeof f==='string'?f:
    [f.label,f.score,f.source,f.locator,f.url].filter(v=>v!=null && v!=='').join(' · '))
  return [r.source,...facts,r.ev?.join(' / '),r.note,r.uncertain?'位置待核实':'',sc.credit,sc.footnote]
    .filter(Boolean).join('\n')
}

// 旧 1925 的冲击幅度按分数计算，撕裂则独立指定。仅在导入时展开成可复用的参数。
function regionFx(r, i, legacyPulse, hasTears) {
  if (Array.isArray(r.fx)) return r.fx
  if (hasTears) {
    const pulse = r.score <= -20 ? Math.min(1,-r.score/70) : 0
    if (r.tear > 0) return [{type:'mapTear',strength:r.tear,pulse,seed:i*17+3,sound:true}]
    if (pulse) return [{type:'mapPulse',strength:pulse,sound:true}]
  } else if (legacyPulse && r.score<=-10) {
    return [{type:'mapPulse',strength:Math.min(1,-r.score/50),sound:true}]
  }
}

export function convertMapDraft(data, {id, geo, skipUnscored=false, warn=()=>{}}={}) {
  const board=Array.isArray(data?.scripts)
  if (!board && !(data?.meta && Array.isArray(data.regions))) throw Error('需要旧版 board-data.json 或地图 story.json')
  const list=board ? data.scripts.filter(s=>!id || s.id===id) : [{...data,...data.meta,id:id??'map-story'}]
  if (!list.length) throw Error('找不到指定地图台本')
  const tiers=(board?data.tiers:data.ratings).map((t,i)=>convertTier(board?t:{...t,...data.fx?.[i]},i))
  let bpm
  const scripts=list.map(sc=>{
    const tm=board ? {...data.timing,...sc.timing} : data.meta
    bpm ??= tm.bpm
    if (tm.bpm!==bpm) throw Error('不同 BPM 需按脚本分别导出')
    const atlas=geo ?? (sc.id==='coc1925'||(!board&&sc.custom)?'1925':
      sc.id==='coc1921'||sc.map?.kind==='geo'||(!board&&sc.inset)?'1921':'custom')
    const locate=geometry(sc,atlas)
    const legacyPulse=sc.id==='coc1921' || (!board && sc.inset)
    const hasTears=sc.regions.some(r=>r.tear>0)
    const segments=[]
    for (const [i,r] of sc.regions.entries()) {
      if (!Number.isFinite(r.score)) {
        if (!skipUnscored) throw Error(sc.title+' · '+r.name+' 尚未评分，补分或显式跳过未评分区域')
        warn('跳过未评分区域 '+sc.id+' / '+r.name)
        continue
      }
      const next=sc.regions[i+1]?.beat ?? tm.outroBeat
      const beats=!board && Number.isFinite(next)&&Number.isFinite(r.beat) ? next-r.beat : tm.regionBeats
      const source=cite(r,sc)
      if (!source) warn('待补出处 '+sc.id+' / '+r.name)
      const fx=regionFx(r,i,legacyPulse,hasTears)
      if(fx && !r.fx && beats<=1)fx[0].hit=0
      segments.push({...(fx ? {fx} : {}),title:r.name,text:lines(r.text),source,value:r.score,beats,...locate(r),effect:'none'})
    }
    const m=sc.map
    const background=m?.bgOn && /^data:image\/(png|jpeg|webp);base64,/.test(m.bg) && !m.bgFit ? m.bg : undefined
    if (m?.bgOn && m.bg && !background) warn('外部或带裁切定位的底图须手动重新设置 '+sc.id)
    const offset=(tm.firstBeat??0)*bpm/60
    const outro=tm.outroBeats ?? round(tm.durationSec*bpm/60-offset-tm.outroBeat)
    return {id:sc.id,name:sc.title,opening:0,geo:atlas,segments,
      introBeats:round(tm.introBeats+offset),outroBeats:outro,
      ...(sc.fxAssets ? {fxAssets:sc.fxAssets} : {}),
      ...(sc.introFx ? {introFx:sc.introFx} : {}),
      ...(sc.outroFx ? {outroFx:sc.outroFx} : hasTears && outro>2 ? {outroFx:[{type:'mapTear',finale:true,sound:true}]} : {}),
      introText:lines(sc.intro),outroText:lines(sc.outro?.text??sc.finalText),
      ...(background ? {background} : {})}
  })
  if (Object.keys(data.iconTracks??{}).length || Object.keys(data.songChoices??{}).length || data.music) warn('自选音乐未迁移，使用地图四档配乐')
  const config={format:'map',id:'map',name:'地图几何冲刺',header:'地图几何冲刺',
    footer:'分值为剧情推演 · 地点为示意位置',music:'tier',bpm,tiers,scripts}
  validate(config)
  return config
}
