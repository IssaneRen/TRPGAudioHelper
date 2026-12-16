import { tickerAt, drawBadges, drawKeyword } from './ticker.js'
import { box, line, text, paragraph, ease, lerp, mono, serif, sans } from './paint.js'

const red = '#ff475a', green = '#33e2ae', muted = '#98a5b7', gold = '#e9bf71', white = '#f2f4f9'
const currency = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const price = n => currency.format(n)
const pct = (from, to) => from ? ((to > from ? '+' : '') + ((to - from) * 100 / from).toFixed(2) + '%') : '—'
const color = (from, to) => to === from ? muted : to > from ? red : green
const count = n => String(n).padStart(2, '0')

export function kline(ctx, config, script, scene) {
  const { index, progress, elapsed } = scene
  const { segments, opening } = script
  const segment = segments[index]
  const open = i => segments[i - 1]?.value ?? opening
  const previous = open(index)
  const up = ease(Math.min(1, Math.max(elapsed * 2.8, progress * 3)))
  const current = up === 1 ? segment.value : lerp(previous, segment.value, up)
  const tint = color(previous, segment.value)
  const end = i => i === index ? current : segments[i].value
  const ma = (i, n) => {
    const first = Math.max(0, i + 1 - n)
    let total = 0
    for (let j = first; j <= i; j++) total += end(j)
    return total / (i - first + 1)
  }
  const fill = ctx.createLinearGradient(0, 0, 1000, 1000)
  fill.addColorStop(0, '#15202f')
  fill.addColorStop(.55, '#0c1119')
  fill.addColorStop(1, '#101621')
  box(ctx, 0, 0, 1000, 1000, fill)
  box(ctx, 44, 43, 53, 53, '#cf333c')
  text(ctx, Array.from(script.name).filter(c => /[\p{L}\p{N}]/u.test(c)).at(-1) || 'K', 70, 70, 45, 41, white, 900, serif, 'center')
  text(ctx, script.name, 116, 58, 612, 38, white, 800, serif)
  text(ctx, config.header, 116, 99, 605, 21, muted)
  text(ctx, 'DAY ' + count(index + 1) + ' / ' + count(segments.length), 954, 67, 204, 24, gold, 700, mono, 'right')

  const ticker = tickerAt(segments, index)
  if (ticker) {
    const shift = segment.ticker?.status ? 16 * (1 - ease(elapsed * 5)) : 0
    const labelX = 60 + Math.min(248, ticker.rank.length * 54)
    text(ctx, ticker.rank, 44, 157, labelX - 60, 54, '#cddbf2', 900)
    text(ctx, ticker.status, labelX + shift, 157, 490 - labelX, 35, white, 800, serif)
    text(ctx, '开盘 ' + price(opening), 44, 220, 211, 20, '#c4ccd7', 600)
    text(ctx, '较发行价 ' + pct(opening, current), 274, 220, 215, 20, color(opening, current))
  } else {
    text(ctx, '开盘  ' + price(opening), 44, 155, 452, 26, '#c4ccd7', 600)
    text(ctx, '较发行价  ' + pct(opening, current), 44, 199, 449, 23, color(opening, current))
  }
  const glow = ctx.createLinearGradient(500, 0, 956, 0)
  glow.addColorStop(0, tint + '00')
  glow.addColorStop(1, tint + '2a')
  box(ctx, 500, 117, 456, 78, glow)
  text(ctx, price(current), 948, 159, 418, 61, tint, 800, mono, 'right')
  text(ctx, (segment.value > previous ? '▲ ' : segment.value < previous ? '▼ ' : '') + pct(previous, segment.value),
    948, 221, 412, 26, tint, 700, mono, 'right')

  line(ctx, 44, 251, 956, 251, '#303949', 2)
  line(ctx, 44, 251, 44 + 912 * scene.overall, 251, gold, 4)
  if (ticker) drawBadges(ctx, segments, scene, ticker.badges, i => color(open(i), segments[i].value))
  else text(ctx, '事件 K', 44, 283, 130, 23, white, 700)
  text(ctx, 'MA5   ' + price(ma(index, 5)), ticker ? 296 : 201, 283, ticker ? 289 : 328, 21, gold, 500, mono)
  text(ctx, 'MA20  ' + price(ma(index, 20)), ticker ? 617 : 556, 283, ticker ? 336 : 385, 21, '#adbbe1', 500, mono)

  const first = Math.max(0, index - 13)
  function range(i) {
    const start = Math.max(0, i - 13)
    const bounds = segments.slice(start, i + 1).map(s => s.value).concat(open(start))
    const lo = Math.min(...bounds), hi = Math.max(...bounds)
    const pad = Math.max((hi - lo) * .17, Math.abs(hi) * .02, .01)
    return [lo >= 0 ? Math.max(0, lo - pad) : lo - pad, hi + pad]
  }
  const now = range(index), before = index ? range(index - 1) : now
  const bottom = lerp(before[0], now[0], up)
  const top = lerp(before[1], now[1], up)
  const y = n => 676 - (n - bottom) / (top - bottom) * 350
  const spacing = n => Math.min(73, 687 / Math.max(1, Math.min(13, n)))
  const step = lerp(spacing(index - 1), spacing(index), up)
  const x = i => 743 - (index - i) * step + (index > 0 ? step * (1 - up) : 0)
  for (let i = 0; i <= 4; i++) {
    const tick = lerp(bottom, top, i / 4)
    line(ctx, 44, y(tick), 773, y(tick), '#2a3444', 1.4)
    if (Math.abs(y(tick) - y(current)) > 35) {
      text(ctx, price(tick), 951, y(tick), 161, 20, muted, 500, mono, 'right')
    }
  }
  for (let i = 0; i < 8; i++) line(ctx, 43 + i * 100, 320, 43 + i * 100, 680, '#ffffff0b')
  ctx.save()
  ctx.beginPath()
  ctx.rect(30, 307, 747, 389)
  ctx.clip()
  for (let i = first; i <= index; i++) {
    const a = y(open(i)), b = y(end(i))
    const c = color(open(i), segments[i].value)
    const width = index === 0 ? 51 : step * .54
    // Each event only specifies a close. Wicks are a fixed graphic cap rather than invented high/low data.
    if (a !== b) line(ctx, x(i), Math.min(a, b) - 7, x(i), Math.max(a, b) + 7, c, 2)
    ctx.strokeStyle = c
    ctx.lineWidth = 3
    const h = Math.max(2, Math.abs(b - a))
    if (b >= a || i === 0) box(ctx, x(i) - width / 2, Math.min(a, b), width, h, c)
    ctx.strokeRect(x(i) - width / 2, Math.min(a, b), width, h)
  }
  for (const n of [5, 20]) {
    ctx.beginPath()
    for (let i = first; i <= index; i++) ctx.lineTo(x(i), y(ma(i, n)))
    ctx.strokeStyle = n === 5 ? gold : '#adbbe1'
    ctx.lineWidth = 2.8
    ctx.stroke()
  }
  ctx.setLineDash([8, 6])
  line(ctx, 44, y(current), 776, y(current), tint, 1.7)
  ctx.restore()
  box(ctx, 780, y(current) - 20, 177, 40, tint)
  text(ctx, price(current), 947, y(current), 158, 22, '#09121b', 750, mono, 'right')

  // Put the opening reveal in the chart space before a price history has formed.
  if (ticker && segment.ticker?.keyword) {
    drawKeyword(ctx, scene, segment.ticker, index && tint !== muted ? tint : null)
  } else if (index < 3) {
    const width = 510 - index * 72
    const left = 78 + 22 * (1 - up)
    const reveal = segment.title.split(/[-—·｜]/, 2)
    text(ctx, reveal.length === 2 ? reveal[0] : config.header, left, 444, width, 26, gold, 700)
    text(ctx, reveal.at(-1), left, 512, width, 55, white, 900, serif)
    box(ctx, left, 568, width * .58 * up, 4, tint)
  }
  box(ctx, 42, 716, 912, 188, '#ffffff08')
  box(ctx, 42, 716, 6, 188, tint)
  const left = 72 + (1 - up) * 17
  text(ctx, segment.title, left, 758, 855, 41, white, 800, serif)
  paragraph(ctx, segment.text, left, 821, 850, 92, 28, '#d5dfec', progress)
  const source = segment.source.split('\n')[0]
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/（chapters\/[^）]+）/g, '')
  text(ctx, source.length > 32 ? source.slice(0, 31) + '…' : source, 44, 945, 420, 18, muted, 500, sans)
  text(ctx, config.footer, 957, 945, 462, 18, muted, 500, sans, 'right')
}
