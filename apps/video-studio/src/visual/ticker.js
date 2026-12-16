import { box, text, serif, ease, clamp } from './paint.js'

const limits = { rank: 5, status: 7, badge: 1, keyword: 10, sub: 64 }
export function validTicker(cue, first, sticker) {
  if (!cue || typeof cue !== 'object' || Array.isArray(cue) || !Object.keys(cue).length) return false
  if ((first && !(cue.rank && cue.status)) || (cue.sub && !cue.keyword) || (cue.keyword && sticker)) return false
  return Object.entries(cue).every(([key, value]) => key === 'reset' ? typeof value === 'boolean' :
    Object.hasOwn(limits, key) && typeof value === 'string' && value.trim().length && (Array.from(value).length <= limits[key] || (key === 'badge' && /^\d{2}$/.test(value))))
}

// Reconstruct from the timeline so scrubbing and out-of-order exports match playback.
export function tickerAt(segments, index) {
  if (!segments[0].ticker?.rank || !segments[0].ticker.status) return null
  let rank, status
  const badges = []
  for (let i = 0; i <= index; i++) {
    const cue = segments[i].ticker
    if (!cue) continue
    rank = cue.rank ?? rank
    status = cue.status ?? status
    if (cue.reset) badges.length = 0
    if (cue.badge) {
      badges.push(i)
      if (badges.length > 4) badges.shift()
    }
  }
  return { rank, status, badges }
}

export function drawBadges(ctx, segments, scene, badges, tintAt) {
  badges.forEach((i, slot) => {
    const tint = tintAt(i)
    const scale = i === scene.index ? 1 + .35 * (1 - ease(scene.elapsed * 5)) : 1
    ctx.save()
    ctx.translate(66 + slot * 55, 283)
    ctx.scale(scale, scale)
    box(ctx, -20, -20, 40, 40, tint + '24')
    ctx.strokeStyle = tint
    ctx.lineWidth = 2
    ctx.strokeRect(-20, -20, 40, 40)
    text(ctx, segments[i].ticker.badge, 0, 0, 36, 32, '#fff', 900, serif, 'center')
    ctx.restore()
  })
}

export function drawKeyword(ctx, scene, cue, tint) {
  if (scene.card || !cue?.keyword) return
  const t = scene.elapsed
  const fade = clamp((scene.end - scene.start - t) * 30 / 8)
  const ink = tint ?? '#f2f5ff'
  ctx.save()
  ctx.globalAlpha *= clamp(t * 10) * fade
  const shade = ctx.createLinearGradient(40, 0, 660, 0)
  shade.addColorStop(0, '#0d121ef0')
  shade.addColorStop(.58, '#0d121ed9')
  shade.addColorStop(1, '#0d121e00')
  box(ctx, 40, 320, 620, 360, shade)
  ctx.shadowColor = ink + 'aa'
  ctx.shadowBlur = 24
  const scale = 1 + .35 * (1 - ease(t * 5))
  text(ctx, cue.keyword, 52, 475, Math.min(615, 550 * scale), 132 * scale, ink, 900, serif)
  ctx.shadowBlur = 4
  ctx.shadowColor = '#000'
  ctx.globalAlpha *= clamp((t * 30 - 4) / 5)
  text(ctx, cue.sub, 55, 588, 550, 27, '#fff', 800)
  ctx.restore()
}
