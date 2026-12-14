import { tier } from '../timing.js'
import { england, world } from './atlas.js'
import { box, line, text, paragraph, clamp, ease, lerp, mono, serif, sans } from './paint.js'

const ink = '#252420', muted = '#6a6353', red = '#992d24'
const atlases = { '1921': england, '1925': world }
const paths = new Map()
const backgrounds = new WeakMap()

export async function prepareMap(script) {
  const src = script.background
  if (!src) return
  const loaded = backgrounds.get(script)
  if (loaded?.src === src) return loaded.ready
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(src)) throw Error('请使用 PNG、JPEG 或 WebP 底图')
  const image = new Image()
  image.src = src
  const ready = image.decode()
  backgrounds.set(script, { src, ready, image })
  await ready
}

function path(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d))
  return paths.get(d)
}

function regionPaths(segment, atlas) {
  if (segment.polygon?.length) {
    const polygon = new Path2D()
    for (const [x, y] of segment.polygon) polygon.lineTo(x, y)
    if (segment.polygon.length > 2) polygon.closePath()
    return [polygon]
  }
  if (!atlas) return []
  return segment.shapes.filter(k => Object.hasOwn(atlas.shapes, k)).map(k => path(atlas.shapes[k]))
}

function baseMap(ctx, script, atlas, unit) {
  box(ctx, 0, 0, 1000, 1000, '#d9dfd8')
  const bg = backgrounds.get(script)
  if (bg && script.background === bg.src && bg.image.naturalWidth) {
    const { naturalWidth: w, naturalHeight: h } = bg.image
    const scale = 1000 / Math.max(w, h)
    ctx.drawImage(bg.image, (1000 - w * scale) / 2, (1000 - h * scale) / 2, w * scale, h * scale)
    return
  }
  for (let x = 0; x <= 1000; x += 50) {
    line(ctx, x, 0, x, 1000, '#41564e20', unit)
    line(ctx, 0, x, 1000, x, '#41564e20', unit)
  }
  ctx.fillStyle = '#f8f1dd'
  ctx.lineWidth = 1.4 * unit
  ctx.strokeStyle = '#645c4c'
  if (atlas === world) {
    for (const d of world.land) {
      ctx.fill(path(d), 'evenodd')
      ctx.stroke(path(d))
    }
    ctx.strokeStyle = '#59534688'
    ctx.stroke(path(world.states))
  } else if (atlas === england) {
    for (const d of england.context) ctx.fill(path(d))
    for (const [id, d] of Object.entries(england.shapes)) {
      ctx.strokeStyle = id.startsWith('county-') ? '#59534677' : '#423a2f'
      ctx.fill(path(d))
      ctx.stroke(path(d))
    }
    ctx.strokeStyle = '#658e94'
    ctx.stroke(path(england.river))
    ctx.stroke(path(england.coast))
  }
}

function pin(ctx, x, y, radius, color, icon, active) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 2 * Math.PI)
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = active ? ink : '#f7efe1'
  ctx.lineWidth = radius / 7
  ctx.stroke()
  text(ctx, icon, x, y + radius * .06, radius * 1.75, radius * 1.54, '#fff', 600, sans, 'center')
}

// All paths, imported drawings and point editing share a centered 1000 × 1000 space.
function regionMap(ctx, config, script, index, progress, unit, editing) {
  const atlas = atlases[script.geo]
  const segments = script.segments
  const active = segments[index]
  baseMap(ctx, script, atlas, unit)
  const decorated = segments.map((segment, i) => ({
    segment, i, level: tier(config, segment.value),
  }))
  ctx.lineJoin = 'round'
  for (const { segment, i, level } of decorated) {
    if (i > index && !editing && !segment.polygon?.length) continue
    for (const p of regionPaths(segment, atlas)) {
      ctx.fillStyle = i <= index ? level.color + (i === index ? 'eb' : 'aa') : '#fff7e680'
      ctx.fill(p, 'evenodd')
      ctx.strokeStyle = i === index ? ink : '#382e2066'
      ctx.lineWidth = unit * (i === index ? 3 : 1)
      ctx.stroke(p)
    }
  }
  ctx.setLineDash([6 * unit, 6 * unit])
  for (let i = 1; i <= index; i++) {
    const a = segments[i - 1], b = segments[i]
    line(ctx, a.x, a.y, b.x, b.y, '#472d23a0', 2.2 * unit)
  }
  ctx.setLineDash([])
  for (const { segment, i, level } of decorated) {
    if (i === index || (i > index && !editing)) continue
    const { x, y } = segment
    if (!editing && Math.hypot(x - active.x, y - active.y) < 48 * unit) continue
    if (editing) {
      text(ctx, String(i + 1), x, y - 28, 63, 25, ink, 700, mono, 'center')
    }
    pin(ctx, x, y, (editing ? 15 : 16) * unit, level.color, level.icon, false)
  }
  if (!active) return
  const { x, y } = active
  const level = decorated[index].level
  const pulse = Math.sin(progress * Math.PI * 8)
  const r = editing ? 22 : 32 + 2 * pulse + 12 * (1 - ease(progress * 4))
  ctx.beginPath()
  ctx.arc(x, y, unit * (r + 8 + 3 * pulse), 0, 2 * Math.PI)
  ctx.strokeStyle = red
  ctx.lineWidth = 2.6 * unit
  ctx.stroke()
  pin(ctx, x, y, r * unit, level.color, level.icon, true)
  if (editing) {
    for (const [u, v] of active.polygon ?? []) {
      box(ctx, u - 7, v - 7, 14, 14, red)
      box(ctx, u - 4, v - 4, 8, 8, '#fff')
    }
  }
}

export function drawMap(ctx, config, script, index) {
  ctx.save()
  const k = ctx.canvas.width / 1000
  ctx.setTransform(k, 0, 0, k, 0, 0)
  regionMap(ctx, config, script, index, 1, 1, true)
  ctx.restore()
}

function camera(ctx, config, script, scene, x, y, w, h) {
  const { index, progress, elapsed } = scene
  const selected = script.segments[index]
  const previous = script.segments[index - 1] || { x: 500, y: 500 }
  const travel = clamp(Math.max(progress * 3, elapsed / .7, progress * selected.beats / 2))
  const p = travel * travel * (3 - 2 * travel)
  const zoom = script.geo === '1925' ? 4 : 1.48
  const distance = Math.hypot(selected.x - previous.x, selected.y - previous.y)
  const dip = Math.sin(Math.PI * p) * clamp(distance / 450)
  const k = w / 1000 * lerp(lerp(index ? zoom : 1, zoom, p), 1, dip)
  const cx = clamp(lerp(previous.x, selected.x, p) * k, w / 2 - 16, 1000 * k - w / 2 + 16)
  const cy = clamp(lerp(previous.y, selected.y, p) * k, h / 2 - 16, 1000 * k - h / 2 + 16)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  box(ctx, x, y, w, h, '#d9dfd8')
  ctx.translate(x + w / 2 - cx, y + h / 2 - cy)
  ctx.scale(k, k)
  regionMap(ctx, config, script, index, progress, 1 / k, false)
  ctx.restore()
  ctx.strokeStyle = '#786e59'
  ctx.lineWidth = 2
  ctx.strokeRect(x, y, w, h)
  if (script.geo === '1921' && selected.shapes.some(id => Object.hasOwn(england.shapes, id) &&
      !id.startsWith('county-') && id.length > 2)) {
    box(ctx, x + 12, y + 12, 197, 38, '#faf2dbeb')
    text(ctx, '洛夫克拉夫特乡野', x + 22, y + 31, 177, 22, ink, 700, serif)
  }
}

function legend(ctx, tiers, active, t) {
  const rowLength = Math.ceil(tiers.length / (tiers.length > 12 ? 2 : 1))
  const cell = Math.min(86, 916 / rowLength)
  const radius = Math.min(cell * .35, 27)
  box(ctx, 0, 828, 1000, 126, '#222328')
  tiers.forEach((v, i) => {
    const col = i % rowLength, row = Math.floor(i / rowLength)
    const x = 500 + (col + .5 - Math.min(tiers.length - rowLength * row, rowLength) / 2) * cell
    const y = tiers.length <= 12 ? 891 : 860 + row * 62
    const on = active === v
    if (on) {
      ctx.strokeStyle = '#e4b245'
      ctx.lineWidth = 3
      ctx.strokeRect(x - cell * .45, y - 29, cell * .9, 58)
    }
    ctx.globalAlpha = on ? 1 : .76
    pin(ctx, x, y, radius * (on ? 1 + .04 * Math.sin(t * 8) : .8), v.color, v.icon, on)
  })
  ctx.globalAlpha = 1
}

export function mapFilm(ctx, config, script, scene) {
  const { index, progress } = scene
  const row = script.segments[index]
  const rating = tier(config, row.value)
  const world = script.geo === '1925'
  const paper = ctx.createRadialGradient(435, 275, 50, 500, 450, 750)
  paper.addColorStop(0, '#fbf7e9')
  paper.addColorStop(1, '#dfd1b2')
  box(ctx, 0, 0, 1000, 1000, paper)
  text(ctx, script.name, 40, 59, 654, 47, ink, 900, serif)
  text(ctx, config.header, 959, 62, 251, 24, muted, 700, sans, 'right')
  line(ctx, 40, 104, 960, 104, ink, 3)
  const arrival = ease(Math.max(progress * 4, scene.elapsed * 3))
  const cx = world ? 199 : 690, width = world ? 316 : 506
  const y = world ? 613 : 671
  if (world) {
    camera(ctx, config, script, scene, 40, 128, 920, 416)
    paragraph(ctx, row.text, 381, 593, 572, 230, 20, ink, progress)
  } else {
    camera(ctx, config, script, scene, 427, 134, 532, 470)
    paragraph(ctx, row.text, 42, 158, 351, 632, 24, ink, progress)
  }
  text(ctx, row.title, cx, y + (1 - arrival) * 10, width, 54, ink, 900, serif, 'center')
  const pop = ease((progress * row.beats - .7) * 2)
  const score = (row.value > 0 ? '+' : '') + row.value
  text(ctx, rating.label + '  ' + score, cx, y + 73, width, 43 + 10 * (1 - pop), red, 800, serif, 'center')
  text(ctx, '已解锁  ' + (index + 1) + ' / ' + script.segments.length, cx, y + 123, width, 20, muted, 600, sans, 'center')
  box(ctx, cx - 125, y + 143, 250, 5, '#46352533')
  box(ctx, cx - 125, y + 143, 250 * scene.overall, 5, ink)
  legend(ctx, config.tiers, rating, scene.time)
  text(ctx, config.footer, 500, 974, 906, 19, muted, 500, sans, 'center')
}
