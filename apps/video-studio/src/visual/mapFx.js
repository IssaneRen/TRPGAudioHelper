// MapFilm / Tear 的旧帧数按 30 fps 换算，布局以原始 448 方图的短边为基准。
import { box, clamp, ease } from './paint.js'

export const mapTypes = Object.freeze(['mapTear','mapPulse'])
const scale = 1000 / 448
const unit = n => Number.isFinite(n) && n >= 0 && n <= 1
const beatNumber = n => Number.isFinite(n) && n >= 0 && n <= 128

export function mapTiming(fx) {
  const strength = fx.strength ?? 1
  const hit = fx.hit ?? (fx.finale ? 2 : 1)
  const echoes = fx.echoes ?? (fx.type === 'mapTear' && strength > .3 && !fx.finale ?
    [4,7,10,13].filter(b => b > hit) : [])
  return {strength,hit,echoes}
}

export function validMapFx(fx) {
  if (!mapTypes.includes(fx?.type) || (fx.strength !== undefined && !unit(fx.strength)) ||
      (fx.hit !== undefined && !beatNumber(fx.hit)) ||
      (fx.sound !== undefined && typeof fx.sound !== 'boolean')) return false
  const fields = ['type','at','beats','sound','hit','strength']
  if (fx.type === 'mapTear') fields.push('seed','pulse','echoes','finale')
  if (!Object.keys(fx).every(key => fields.includes(key))) return false
  if (fx.seed !== undefined && !(Number.isSafeInteger(fx.seed) && fx.seed >= 0)) return false
  if (fx.pulse !== undefined && !unit(fx.pulse)) return false
  if (fx.finale !== undefined && typeof fx.finale !== 'boolean') return false
  const {hit,echoes} = mapTiming(fx)
  return fx.echoes !== null && Array.isArray(echoes) && echoes.length <= 32 &&
    echoes.every((b,i) => beatNumber(b) && b > (i ? echoes[i-1] : hit))
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

// 预览和本地导出都从同一张未变形的帧取样，避免半幅变换后再读到已经移动的像素。
const copies = new WeakMap()
function snapshot(canvas) {
  let copy = copies.get(canvas)
  if (!copy) {
    copy = canvas.ownerDocument?.createElement('canvas') ?? new canvas.constructor(canvas.width,canvas.height)
    copies.set(canvas,copy)
  }
  if (copy.width !== canvas.width) copy.width = canvas.width
  if (copy.height !== canvas.height) copy.height = canvas.height
  const dest = copy.getContext('2d')
  dest.clearRect(0,0,canvas.width,canvas.height)
  dest.drawImage(canvas,0,0)
  return copy
}

function bands(ctx, image, w, h, frame, seed, glitch) {
  const f = Math.floor(frame/2)
  let top = 0
  for (let i=0; i<6; i++) {
    const bottom = i===5 ? h : h*((i+1)/6+(hash(f+i*5+seed)-.5)*.12)
    const moved = hash(f*3+i+seed) > .45
    const dx = moved ? (hash(f*7+i)-.5)*44*glitch*scale : 0
    ctx.save()
    ctx.beginPath()
    ctx.rect(0,top,w,bottom-top)
    ctx.clip()
    if (moved && glitch>.3) ctx.filter = i%2 ? 'hue-rotate(-25deg) saturate(1.6)' : 'hue-rotate(150deg) saturate(1.4)'
    ctx.drawImage(image,dx,0,w,h)
    ctx.restore()
    top = bottom
  }
  for (let i=0; i<3; i++) {
    if (hash(f*11+i)>.5) box(ctx,0,hash(f*13+i)*h,w,(1+2*hash(f+i))*scale,
      'rgba(255,'+(i?'40,40':'230,230')+','+(.5*glitch)+')')
  }
}

function split(ctx, image, w, h, frame, seed, rip) {
  const y0 = (.38+.2*hash(seed))*h, y1 = (.5+.22*hash(seed+1))*h
  const line = Array.from({length:23},(_,k) => [w*k/22,y0+(y1-y0)*k/22+(hash(seed*3+k)-.5)*16*scale])
  function trace() {
    ctx.beginPath()
    for (const [x,y] of line) ctx.lineTo(x,y)
  }
  const gap = rip*26*scale
  const angle = Math.atan2(line[22][1]-line[0][1],w)
  const [x,y] = line[11]
  const glow = ctx.createRadialGradient(x,y,0,x,y,w/2)
  glow.addColorStop(0,'#dd2516')
  glow.addColorStop(1,'#30000000')
  trace()
  ctx.strokeStyle = glow
  ctx.lineWidth = gap*1.6
  ctx.stroke()
  function oval(cx,rx,ry,color) {
    ctx.beginPath()
    ctx.ellipse(cx,y,rx,ry,0,0,2*Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
  oval(x,22*scale*rip,Math.max(.5,gap*.32*(.6+.4*Math.sin(frame/3))),'#ffdf40')
  oval(x+Math.sin(frame/7)*6*scale*rip,4*scale*rip,gap*.3,'#050101')
  for (const sign of [-1,1]) {
    ctx.save()
    ctx.translate(w/2-sign*(Math.sin(angle)*gap/2+(hash(frame)-.5)*3*scale*rip),h/2+sign*Math.cos(angle)*gap/2)
    ctx.rotate(sign*rip*Math.PI/300)
    ctx.translate(-w/2,-h/2)
    ctx.save()
    trace()
    const edge = sign<0 ? 0 : h
    ctx.lineTo(w,edge)
    ctx.lineTo(0,edge)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(image,0,0,w,h)
    ctx.restore()
    trace()
    ctx.strokeStyle = 'rgba(240,230,210,.9)'
    ctx.lineWidth = 1.3*scale
    ctx.stroke()
    ctx.restore()
  }
}

export function drawMapFx(ctx,fx,{config,layout:{w,h},beat,scene,seconds}) {
  const {hit,echoes,strength} = mapTiming(fx)
  const dt = beat-hit
  if (dt < -1e-9) return
  const tear = fx.type === 'mapTear'
  const t = Math.max(0,dt)*1800/config.bpm
  const frame = Math.floor((scene?.time ?? seconds)*30+1e-7)
  const pulse = (fx.pulse ?? strength)*clamp(1-t/(tear?20:18))
  let glitch=0, rip=0
  if (tear) {
    glitch = strength*(fx.finale ? .8*clamp(1-t/20) : clamp(1-t/16)*(.7+.3*Math.sin(t*2.3)))
    for (const b of echoes) {
      const u = (beat-b)*1800/config.bpm
      if (u >= -1e-7) glitch = Math.max(glitch,strength*.45*clamp(1-u/5))
    }
    const hold = fx.finale ? 1.2 : strength >= 1 ? 2.6 : 1.1
    const amplitude = fx.finale ? .75*strength : strength >= .55 ? .45+.55*(strength-.55)/.45 : 0
    rip = amplitude*ease(t/4)*(1-clamp((dt-hold)/(fx.finale ? 1.3 : 1.2)))
  }
  if (Math.max(glitch,rip,pulse)<.02) return
  const seed = fx.seed ?? (fx.finale ? 99 : (scene?.index ?? 0)*17+3)
  const shake = pulse > (tear ? .2 : .3) ? Math.sin(frame*2.7)*pulse*(tear?3:2.2)*scale : 0
  if (shake || rip>=.02 || glitch>=.02) {
    const image = snapshot(ctx.canvas)
    box(ctx,0,0,w,h,'#050101')
    ctx.save()
    ctx.translate(shake,shake*.4)
    if (rip>=.02) split(ctx,image,w,h,frame,seed,rip)
    else if (glitch>=.02) bands(ctx,image,w,h,frame,seed,glitch)
    else ctx.drawImage(image,0,0,w,h)
    ctx.restore()
  }
  if (Math.max(pulse,rip)>.02) {
    ctx.save()
    ctx.scale(w,h)
    const shadow = ctx.createRadialGradient(.5,.5,.29,.5,.5,.65)
    shadow.addColorStop(0,'rgba(130,0,8,0)')
    shadow.addColorStop(1,'rgba(130,0,8,'+.6*Math.max(pulse,rip)+')')
    box(ctx,0,0,1,1,shadow)
    ctx.restore()
  }
}
