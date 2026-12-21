import { clamp, ease, sans } from './paint.js'
import { drawReaction } from './reactions.js'

export const stickers = {flock:'围观',cards:'打牌',bell:'敲钟',peek:'探头',clock:'怀表',thread:'偷命运',sleep:'打盹',watch:'扶镜',smirk:'偷笑',sun:'偷白昼',news:'读报'}
export const motions = {pop:'弹出',bounce:'跳动',swing:'摇摆',sneak:'探入呼吸'}
export const isPicture = src => typeof src === 'string' && src.length <= 8388660 &&
  /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(src)
export function validSticker(s) {
  return s && (s.frames===undefined || (s.id==='image' && s.frames===36)) && (s.id==='image' ? isPicture(s.src) : typeof s.id==='string' && Object.hasOwn(stickers,s.id)) &&
    typeof s.motion==='string' && Object.hasOwn(motions,s.motion) &&
    Number.isFinite(s.beats) && s.beats>=.125 && s.beats<=128 &&
    (s.caption===undefined || typeof s.caption==='string' && s.caption.length<=12)
}

// Cache by immutable objects. Decoding a still frame also keeps animated WebP deterministic.
const ready = new WeakMap(), bitmaps = new WeakMap()
export function prepareStickers(script) {
  if (!ready.has(script)) {
    const images = script.segments.map(e=>e.sticker).filter(s=>s?.id==='image')
    ready.set(script,Promise.all(images.map(async s=>{
      if (!isPicture(s.src)) throw Error('表情图片格式无效')
      if (!bitmaps.has(s)) {
        const img = new Image()
        img.src = s.src
        await img.decode()
        const bitmap=await createImageBitmap(img)
        if(s.frames && (bitmap.width%6 || bitmap.height%6))throw Error('贴纸动图帧格尺寸错误')
        bitmaps.set(s,bitmap)
      }
    })))
  }
  return ready.get(script)
}

export function stickerWindow(segment) {
  return Math.min(segment.beats,segment.sticker?.beats??0)
}

export function drawSticker(ctx,segment,scene,bpm) {
  const s=segment.sticker
  if (!s || scene.card) return
  const t=scene.elapsed*bpm/60/stickerWindow(segment)
  if (!(t>=0 && t<1)) return
  const enter=clamp(t/.2), exit=ease((t-.81)/.19)
  const pulse=Math.sin(Math.PI*t*4)
  const sneak=s.motion==='sneak'
  const scale=sneak ? (.82+.18*ease(enter))*(1+.035*pulse) : (.58+.42*ease(enter)+.14*Math.sin(enter*Math.PI))*(1-.15*exit)
  const angle=s.motion==='swing' ? .21*pulse : -.065+.15*(1-enter)
  const lift=s.motion==='bounce'?Math.abs(pulse)*26:0
  ctx.save()
  ctx.globalAlpha*=ease(enter)*(1-exit)
  // Stay to the left of the live candle and above the story panel.
  // Candle two still carries the opening title. Use its empty right margin.
  const besideTitle=sneak && scene.index===1
  const slide=sneak?1-ease(enter):0
  const {tall,wide,extra} = scene.layout
  const liftY = tall ? extra*.24 : wide ? 105 : 0
  ctx.translate((besideTitle?533:204)+(besideTitle?100:-240)*slide,505+liftY+36*(1-ease(enter))+20*exit-lift-62*slide)
  if(besideTitle) ctx.scale(.78,.78)
  if(sneak) ctx.filter='brightness('+ease((t-.085)/.17)+')'
  ctx.rotate(angle)
  const zoom = tall && !besideTitle ? 1.14 : 1
  ctx.scale(scale*zoom,scale*zoom)
  ctx.translate(-128,s.caption?-148:-128)
  if (s.id==='image') {
    const img=bitmaps.get(s)
    if (img) {
      const grid=s.frames?6:1
      const frame=Math.floor(t*grid*grid)
      const w=img.width/grid,h=img.height/grid,k=242/Math.max(w,h)
      ctx.drawImage(img,frame%grid*w,Math.floor(frame/grid)*h,w,h,128-w*k/2,128-h*k/2,w*k,h*k)
    }
  } else drawReaction(ctx,s.id,t)
  if (sneak) ctx.filter='none'
  if (s.caption) {
    ctx.font='900 43px '+sans
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.lineJoin='round'
    ctx.strokeStyle='#15132c'
    ctx.lineWidth=13
    ctx.strokeText(s.caption,128,263,285)
    ctx.fillStyle='#ffe36a'
    ctx.fillText(s.caption,128,263,285)
  }
  ctx.restore()
}
