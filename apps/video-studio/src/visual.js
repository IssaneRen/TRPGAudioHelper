import { duration, locate, tier } from './timing.js'
import { box, clamp, text, paragraph, ease, serif, mono } from './visual/paint.js'
import { drawSticker, prepareStickers } from './visual/stickers.js'
import { drawAuction } from './visual/auction.js'
import { kline } from './visual/kline.js'
import { mapFilm, prepareMap } from './visual/map.js'
export { drawMap } from './visual/map.js'

export async function prepare(config, script) {
  if (config.format === 'map') await prepareMap(script)
  else await prepareStickers(script)
}

function impact(ctx, effect, scene) {
  const hit = 1 - clamp(scene.elapsed / .47)
  if (!hit || effect === 'none') return
  if (effect === 'flash') {
    box(ctx, 0, 0, 1000, 1000, 'rgba(255,244,214,' + hit ** 4 * .26 + ')')
  } else if (effect === 'tear') {
    // Each strip samples a different range of scanlines. Re-seeking the same timestamp is deterministic.
    const size = ctx.canvas.width
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (let i = 0; i < 16; i++) {
      const y = Math.floor(i * size / 16)
      const shift = Math.sin(scene.elapsed * 65 + i * 7.73) * hit
      const height = Math.max(1, Math.floor(size * (.01 + .04 * Math.abs(shift))))
      ctx.drawImage(ctx.canvas, 0, y, size, height, Math.round(shift * .085 * size), y, size, height)
      box(ctx, 0, y, size, height, 'rgba(146,0,7,' + (.42 * hit) + ')')
    }
  }
}

export function draw(ctx, config, script, timeSeconds, fps=30) {
  const d = duration(config, script)
  const time = clamp(timeSeconds, 0, d)
  const scene = locate(config, script, time)
  const segment = script.segments[scene.index]
  scene.elapsed = time - scene.start
  scene.overall = time / d
  scene.time = time
  const map = config.format === 'map'
  const effect = map && segment.effect === 'none' ? tier(config, segment.value).effect : segment.effect
  ctx.save()
  try {
    const k = ctx.canvas.width / 1000
    ctx.setTransform(k, 0, 0, k, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, 1000, 1000)
    if (!map && scene.card==='intro' && script.introAuction) {
      drawAuction(ctx,config,script,scene,fps)
      return
    }
    if (effect === 'shake' && scene.elapsed < .4) {
      const hit = 1 - scene.elapsed / .4
      ctx.translate(500, 500)
      ctx.scale(1 + .036 * hit, 1 + .036 * hit)
      ctx.translate(-500 + Math.sin(time * 90) * 15 * hit, -500 + Math.cos(time * 70) * 10 * hit)
    }
    if (scene.card) {
      const ending = scene.card === 'outro'
      const ink = map ? '#2b2820' : '#f0f5ff'
      const accent = map ? '#a04128' : '#efc775'
      const reveal = ease(scene.elapsed * 1.3)
      box(ctx,0,0,1000,1000,map?'#f4ecd8':'#111825')
      ctx.globalAlpha = .13
      if (map) mapFilm(ctx,config,script,{...scene,progress:1,elapsed:2})
      else kline(ctx,config,script,{...scene,progress:1,elapsed:2})
      ctx.globalAlpha = 1
      box(ctx,46,170,908,660,map?'#f8f2e3':'#101723')
      box(ctx,96,253,808*reveal,4,accent)
      text(ctx,config.header,96,220,620,26,accent,600)
      text(ctx,ending?'END':'01',902,220,130,26,accent,700,mono,'right')
      ctx.translate(0,24*(1-reveal))
      ctx.globalAlpha = reveal
      text(ctx,script.name,96,364,808,68,ink,900,serif)
      const body=script[scene.card+'Text']||config.footer
      paragraph(ctx,body,96,480,808,260,body.length>60?29:40,ink,scene.progress)
      text(ctx,config.footer,96,777,808,23,accent)
      return
    }
    if (map) mapFilm(ctx, config, script, scene)
    else kline(ctx, config, script, scene)
    impact(ctx, effect, scene)
    if (!map) drawSticker(ctx,segment,scene,config.bpm)
  } finally {
    ctx.restore()
  }
}
