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
  const { w, h, wide, tall, extra, chartTop, chartBottom, chartRight, panelY, panelHeight } = scene.layout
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
  const fill = ctx.createLinearGradient(0, 0, w, h)
  fill.addColorStop(0, '#15202f')
  fill.addColorStop(.55, '#0c1119')
  fill.addColorStop(1, '#101621')
  box(ctx, 0, 0, w, h, fill)
  ctx.save()
  ctx.translate(0,extra*.035)
  const season=script.category==='电竞' && typeof segment.season==='string' && segment.season
  if(season){
    const team=typeof segment.team==='string'?segment.team:''
    const detail=[segment.day??segment.year,segment.stage].filter(t=>typeof t==='string').join(' / ')
    box(ctx,44,35,77,66,'#cf333c')
    text(ctx,season,83,68,72,32,white,900,mono,'center')
    text(ctx,[script.name,team].filter(Boolean).join(' · '),137,52,570,36,white,900)
    text(ctx,detail,138,95,620,24,muted,650)
    text(ctx,count(index+1)+' / '+count(segments.length),w-46,57,177,25,gold,700,mono,'right')
    const innerBpm=segment.fx?.some(f=>f.type==='spotlight') && Number.isFinite(segment.insertBpm) && segment.insertBpm>0 ? segment.insertBpm : config.bpm
    const ticks=Math.min(12,Math.ceil(segment.beats*innerBpm/config.bpm))
    for(let i=0;i<ticks;i++) box(ctx,w-46-(ticks-i)*22,89,17,6,scene.progress*ticks>=i?gold:'#3f4d63')
  }else{
    box(ctx, 44, 43, 53, 53, '#cf333c')
    text(ctx, Array.from(script.name).filter(c => /[\p{L}\p{N}]/u.test(c)).at(-1) || 'K', 70, 70, 45, 41, white, 900, serif, 'center')
    text(ctx, script.name, 116, 58, 612, 38, white, 800, serif)
    text(ctx, config.header, 116, 99, 605, 21, muted)
    text(ctx, 'DAY ' + count(index + 1) + ' / ' + count(segments.length), w-46, 67, 204, 24, gold, 700, mono, 'right')
  }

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
  ctx.translate(w-1000,0)
  const glow = ctx.createLinearGradient(500, 0, 956, 0)
  glow.addColorStop(0, tint + '00')
  glow.addColorStop(1, tint + '2a')
  box(ctx, 500, 117, 456, 78, glow)
  text(ctx, price(current), 948, 159, 418, 61, tint, 800, mono, 'right')
  text(ctx, (segment.value > previous ? '▲ ' : segment.value < previous ? '▼ ' : '') + pct(previous, segment.value),
    948, 221, 412, 26, tint, 700, mono, 'right')

  ctx.restore()
  ctx.save()
  ctx.translate(0,extra*.052)
  line(ctx, 44, 251, w-44, 251, '#303949', 2)
  line(ctx, 44, 251, 44 + (w-88) * scene.overall, 251, gold, 4)
  if (ticker) drawBadges(ctx, segments, scene, ticker.badges, i => color(open(i), segments[i].value))
  else if (!season && !wide && !tall) text(ctx, '事件 K', 44, 283, 130, 23, white, 700)
  text(ctx, 'MA5   ' + price(ma(index, 5)), ticker ? 296 : (wide || tall ? 44 : 201), 283, ticker ? 289 : 328, 21, gold, 500, mono)
  text(ctx, 'MA20  ' + price(ma(index, 20)), ticker ? 617 : (wide || tall ? 435 : 556), 283, ticker ? 336 : 385, 21, '#adbbe1', 500, mono)

  ctx.restore()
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
  const base = wide ? 876 : chartBottom
  const y = n => base - (n - bottom) / (top - bottom) * (base-chartTop)
  const spacing = n => Math.min(73, (chartRight-86) / Math.max(1, Math.min(13, n)))
  const step = lerp(spacing(index - 1), spacing(index), up)
  const x = i => chartRight-30 - (index - i) * step + (index > 0 ? step * (1 - up) : 0)
  for (let i = 0; i <= 4; i++) {
    const tick = lerp(bottom, top, i / 4)
    line(ctx, 44, y(tick), chartRight, y(tick), '#2a3444', 1.4)
    if (Math.abs(y(tick) - y(current)) > 35) {
      text(ctx, price(tick), chartRight+178, y(tick), 161, 20, muted, 500, mono, 'right')
    }
  }
  for (let i = 0; 43+i*100 < chartRight; i++) line(ctx, 43 + i * 100, chartTop-6, 43 + i * 100, base+4, '#ffffff0b')
  ctx.save()
  ctx.beginPath()
  ctx.rect(30, chartTop-19, chartRight-26, base-chartTop+39)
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
  line(ctx, 44, y(current), chartRight+3, y(current), tint, 1.7)
  ctx.restore()
  box(ctx, chartRight+7, y(current) - 20, 177, 40, tint)
  text(ctx, price(current), chartRight+174, y(current), 158, 22, '#09121b', 750, mono, 'right')

  // Put the opening reveal in the chart space before a price history has formed.
  ctx.save()
  ctx.translate(0,tall ? extra*.18 : wide ? 58 : 0)
  if (ticker && segment.ticker?.keyword) {
    drawKeyword(ctx, scene, segment.ticker, index && tint !== muted ? tint : null)
  } else if (season && !segment.sticker && !scene.layers?.some(({fx:f})=>['shout','spotlight','photos','pig','digits','stamp'].includes(f.type)) && typeof segment.accent==='string' && index>2) {
    drawKeyword(ctx,scene,{keyword:segment.accent},tint)
  } else if (index < 3 && !scene.layers?.length && (!segment.sticker || (!wide && !tall))) {
    const width = 510 - index * 72
    const left = 78 + 22 * (1 - up)
    const reveal = segment.title.split(/[-—·｜]/, 2)
    text(ctx, reveal.length === 2 ? reveal[0] : config.header, left, 444, width, 26, gold, 700)
    text(ctx, reveal.at(-1), left, 512, width, 55, white, 900, serif)
    box(ctx, left, 568, width * .58 * up, 4, tint)
  }
  ctx.restore()
  const px = wide ? chartRight+210 : 42
  const py = wide ? chartTop-6 : panelY
  const pw = w-px-46
  const ph = wide ? base-py+8 : panelHeight
  box(ctx, px, py, pw, ph, '#ffffff08')
  box(ctx, px, py, 6, ph, tint)
  const left = px+30+(1-up)*17
  const headY = py+(wide ? 64 : tall ? 61 : 42)
  const bodyY = py+(wide ? 152 : tall ? 133 : 105)
  text(ctx, segment.title, left, headY, pw-57, wide ? 38 : tall ? 48 : 41, white, 800, serif)
  if (wide) box(ctx,px+30,py+104,pw-60,2,tint)
  paragraph(ctx, segment.text, left, bodyY, pw-62, py+ph-bodyY+9, tall ? 34 : 28, '#d5dfec', progress)
  const source = segment.source.split('\n')[0]
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/（chapters\/[^）]+）/g, '')
  text(ctx, source.length > 32 ? source.slice(0, 31) + '…' : source, 44, h-55-extra*.018, wide || tall ? w-330 : 420, tall ? 21 : 18, muted, 500, sans)
  text(ctx, config.footer, w-43, h-55-extra*.018, wide || tall ? 258 : 462, tall ? 21 : 18, muted, 500, sans, 'right')
}

// Use the same closes as the rolling plot. No invented candles at the ends.
export function overview(ctx, config, script, scene) {
  const {w,h,wide}=scene.layout
  const {opening,segments}=script
  const values=[opening,...segments.map(e=>e.value)]
  const high=Math.max(...values),low=Math.min(...values)
  const x0=62, x1=wide ? w*.61 : w-62
  const top=wide ? 248 : h*.215, base=wide ? h-135 : h*.68
  const step=(x1-x0)/segments.length
  const y=v=>base-(base-top)*(v-low)/(high-low||1)
  const bg=ctx.createLinearGradient(0,0,w,h)
  bg.addColorStop(0,'#15202f')
  bg.addColorStop(.72,'#0b1018')
  bg.addColorStop(1,'#101621')
  box(ctx,0,0,w,h,bg)
  const reveal=ease(scene.elapsed*1.3)
  ctx.save()
  ctx.globalAlpha=reveal
  ctx.translate(0,24*(1-reveal))
  text(ctx,config.header+' · 全景',x0,100,w-240,58,white,900,serif)
  text(ctx,script.name,x0,171,w-200,31,muted,600)
  text(ctx,'END',w-62,104,124,28,gold,800,mono,'right')
  for(let i=0;i<=5;i++) line(ctx,x0,top+i*(base-top)/5,x1,top+i*(base-top)/5,'#253242',1.5)
  const path=[]
  for(let i=1;i<values.length;i++){
    const a=y(values[i-1]),b=y(values[i]),x=x0+step*(i-.5)
    const ink=color(values[i-1],values[i])
    box(ctx,x-step*.34,Math.min(a,b),step*.68,Math.max(2,Math.abs(a-b)),ink)
    path.push([x,b])
  }
  ctx.beginPath()
  ctx.moveTo(x0,y(opening))
  for(const [x,b] of path)ctx.lineTo(x,b)
  ctx.strokeStyle='#f3f6ffb8'
  ctx.lineWidth=2
  ctx.stroke()
  const left=wide ? x1+57 : x0
  const width=w-left-62, y0=wide ? top+65 : base+78
  text(ctx,price(opening)+' → '+price(values.at(-1)),left,y0,width,32,gold,700,mono)
  line(ctx,left,y0+52,left+width*reveal,y0+52,gold,3)
  paragraph(ctx,script.outroText||config.footer,left,y0+126,width,h-y0-185,42,white,scene.progress)
  text(ctx,config.footer,left,h-67,width,23,muted,500)
  ctx.restore()
}
