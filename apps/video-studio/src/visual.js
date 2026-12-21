import {drawHook,drawLive,prepareLive} from './visual/live.js'
import { prepareFx, drawFx, activeFx, sceneFx } from './visual/fx.js'
import { layoutFor } from './visual/format.js'
import { duration, locate, tier } from './timing.js'
import { box, clamp, text, paragraph, ease, serif, mono } from './visual/paint.js'
import { drawSticker, prepareStickers } from './visual/stickers.js'
import { drawAuction } from './visual/auction.js'
import { kline, overview } from './visual/kline.js'
import { mapFilm, prepareMap } from './visual/map.js'
export { drawMap } from './visual/map.js'

export async function prepare(config, script) {
  await prepareFx(script)
  if (config.format === 'map') await prepareMap(script)
  else await Promise.all([prepareStickers(script),prepareLive(script)])
}

function impact(ctx, effect, scene) {
  const hit = 1 - clamp(scene.elapsed / .47)
  if (!hit || effect === 'none') return
  if (effect === 'flash') {
    box(ctx, 0, 0, scene.layout.w, scene.layout.h, 'rgba(255,244,214,' + hit ** 4 * .26 + ')')
  } else if (effect === 'tear') {
    // Each strip samples a different range of scanlines. Re-seeking the same timestamp is deterministic.
    const size = ctx.canvas.width, rows = ctx.canvas.height
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (let i = 0; i < 16; i++) {
      const y = Math.floor(i * rows / 16)
      const shift = Math.sin(scene.elapsed * 65 + i * 7.73) * hit
      const height = Math.max(1, Math.floor(rows * (.01 + .04 * Math.abs(shift))))
      ctx.drawImage(ctx.canvas, 0, y, size, height, Math.round(shift * .085 * size), y, size, height)
      box(ctx, 0, y, size, height, 'rgba(146,0,7,' + (.42 * hit) + ')')
    }
    ctx.restore()
  }
}

export function draw(ctx, config, script, timeSeconds, fps=30) {
  const d = duration(config, script)
  const time = clamp(timeSeconds, 0, d)
  const scene = locate(config, script, time)
  scene.elapsed = time - scene.start
  scene.overall = time / d
  scene.time = time
  scene.layout = layoutFor(ctx.canvas.width, ctx.canvas.height)
  if(scene.card==='live'){
    const {live,beats}=script.segments[scene.index]
    // The same settled candle stays underneath the slide on both sides of the cut.
    return drawLive(ctx,scene,live,()=>{
      const elapsed=beats*60/config.bpm
      const frozen={...scene,card:undefined,progress:1,time:scene.start,elapsed,
        start:scene.start-elapsed,end:scene.start,overall:scene.start/d}
      frozen.layers=activeFx(config,script,frozen)
      drawBase(ctx,config,script,frozen,fps)
      drawFx(ctx,config,script,frozen)
    })
  }
  scene.layers = activeFx(config,script,scene)
  drawBase(ctx, config, script, scene, fps)
  drawFx(ctx, config, script, scene)
  if (scene.card==='intro' && script.hook)drawHook(ctx,script,scene,config)
}

function drawBase(ctx,config,script,scene,fps) {
  const {time}=scene
  const segment = script.segments[scene.index]
  const map = config.format === 'map'
  const effect = map && segment.effect === 'none' && !sceneFx(script,scene)?.some(f=>['mapTear','mapPulse'].includes(f.type)) ? tier(config, segment.value).effect : segment.effect
  ctx.save()
  try {
    const {w,h,unit:k} = scene.layout
    ctx.setTransform(k, 0, 0, k, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, w, h)
    if (!map && scene.card==='intro' && script.introAuction) {
      drawAuction(ctx,config,script,scene,fps)
      return
    }
    if (effect === 'shake' && scene.elapsed < .4) {
      const hit = 1 - scene.elapsed / .4
      ctx.translate(w/2, h/2)
      ctx.scale(1 + .036 * hit, 1 + .036 * hit)
      ctx.translate(-w/2 + Math.sin(time * 90) * 15 * hit, -h/2 + Math.cos(time * 70) * 10 * hit)
    }
    if (scene.card) {
      const ending = scene.card === 'outro'
      if (ending && !map && w !== h) {
        overview(ctx,config,script,scene)
        return
      }
      const ink = map ? '#2b2820' : '#f0f5ff'
      const accent = map ? '#a04128' : '#efc775'
      const reveal = ease(scene.elapsed * 1.3)
      box(ctx,0,0,w,h,map?'#f4ecd8':'#111825')
      ctx.globalAlpha = .13
      if (map) mapFilm(ctx,config,script,{...scene,progress:1,elapsed:2})
      else kline(ctx,config,script,{...scene,progress:1,elapsed:2})
      ctx.globalAlpha = 1
      const x = 46 + (w-1000)*.16, y = 170+(h-1000)*.28
      const span = w-2*x, depth = h-2*y
      ctx.translate(x-46,y-170)
      box(ctx,46,170,span,depth,map?'#f8f2e3':'#101723')
      box(ctx,96,253,(span-100)*reveal,4,accent)
      text(ctx,config.header,96,220,620,26,accent,600)
      text(ctx,ending?'END':'01',span-6,220,130,26,accent,700,mono,'right')
      ctx.translate(0,24*(1-reveal))
      ctx.globalAlpha = reveal
      text(ctx,script.name,96,364+(depth-660)*.27,span-100,68,ink,900,serif)
      const body=script[scene.card+'Text']||config.footer
      paragraph(ctx,body,96,480+(depth-660)*.46,span-100,260+(depth-660)*.54,body.length>60?29:40,ink,scene.progress)
      text(ctx,config.footer,96,117+depth,span-100,23,accent)
      return
    }
    if (map) mapFilm(ctx, config, script, scene)
    else kline(ctx, config, script, scene)
    impact(ctx, effect, scene)
    if (!map && !segment.fx?.some(f=>['pig','photos'].includes(f.type))) drawSticker(ctx,segment,scene,config.bpm)
  } finally {
    ctx.restore()
  }
}
