import {box,clamp,ease,text,serif} from './paint.js'
import {isPicture} from './stickers.js'

const loaded=new WeakMap()
const ready=new WeakMap()
export function prepareLive(script){
  if(!ready.has(script)){
    const pics=[...(script.hook??[]),...script.segments.map(s=>s.live).filter(Boolean)]
    ready.set(script,Promise.all(pics.map(pic=>{
      if(!isPicture(pic.src)) throw Error('名场面或开场梗图格式错误')
      if(!loaded.has(pic)) {
        const image=new Image()
        image.src=pic.src
        const entry={}
        entry.done=image.decode().then(()=>createImageBitmap(image)).then(bitmap=>{
          if(pic.frames && (bitmap.width%6 || bitmap.height%6))throw Error('动图帧格尺寸错误')
          entry.bitmap=bitmap
        })
        loaded.set(pic,entry)
      }
      return loaded.get(pic).done
    })))
  }
  return ready.get(script)
}

function drawPic(ctx,pic,p,w,h){
  const img=loaded.get(pic).bitmap
  const grid=pic.frames?6:1
  const f=Math.min(grid*grid-1,Math.floor(clamp(p)*grid*grid))
  const sw=img.width/grid,sh=img.height/grid
  const k=Math.min(w/sw,h/sh)
  ctx.drawImage(img,f%grid*sw,Math.floor(f/grid)*sh,sw,sh,-sw*k/2,-sh*k/2,sw*k,sh*k)
}

// All positions and samples depend only on the frame clock, including backwards seeks.
export function drawHook(ctx,script,scene,config) {
  const {w,h,unit}=scene.layout
  const t=scene.elapsed/Math.min(3,script.introBeats*60/config.bpm)
  if(t>=1)return
  const count=script.hook.length
  const slot=Math.min(count-1,Math.floor(t*count))
  const p=t*count-slot
  const entry=ease(p*5)
  const bidding=script.introAuction && (script.introBeats-script.introAuction.biddingBeats-script.introAuction.holdBeats)<=scene.elapsed*config.bpm/60
  ctx.save()
  ctx.setTransform(unit,0,0,unit,0,0)
  ctx.translate(bidding?w*.76:w/2+280,bidding?h*.69:320+(h-1000)*.22)
  ctx.rotate((slot%2?1:-1)*(.09*(1-entry)+.038*Math.sin(p*Math.PI*2)))
  const k=.86+.14*entry+.065*Math.sin(entry*Math.PI)
  ctx.scale(k,k)
  ctx.globalAlpha=clamp((1-t)*14)
  drawPic(ctx,script.hook[slot],p,bidding?340:398,bidding?310:420)
  ctx.restore()
}

const surfaces=new WeakMap()
function surface(ctx){
  const {canvas}=ctx
  let c=surfaces.get(canvas)
  if(!c || c.width!==canvas.width || c.height!==canvas.height){
    c=canvas.ownerDocument?.createElement('canvas') ?? new canvas.constructor(canvas.width,canvas.height)
    c.width=canvas.width
    c.height=canvas.height
    surfaces.set(canvas,c)
  }
  return c
}

export function drawLive(ctx,scene,live,backdrop) {
  if(live.transition==='bottomDeck'){
    backdrop()
    return drawBottomDeck(ctx,scene.layout,live,scene.progress*live.beats)
  }
  if(live.transition!=='slideLeft')return paintLive(ctx,scene.layout,live,scene.progress,true)
  const b=scene.progress*live.beats
  const active=live.beats-(live.holdBeats??1)
  const remaining=active-b
  const travelBeats=Math.min(1.5,active/2)
  const travel=clamp(Math.min(b,remaining)/travelBeats)
  // The middle remains full-size. Hold on the closing chart for the return beats.
  const p=clamp((b-1)/(active-2))
  if(travel>=1)return paintLive(ctx,scene.layout,live,p,false)
  backdrop()
  if(travel<=0)return
  const layer=surface(ctx)
  paintLive(layer.getContext('2d'),scene.layout,live,p,false,clamp((travel-.43)/.45))
  // Composite as one layer so the photograph, text and flashes share the same opacity.
  const {width:w,height:h}=layer
  const enter=b<remaining
  const z=1-(enter?travel**1.55:travel)
  const offset=enter ? .99*z*z-2*z*z*z : -z*z*(1.6-.6*z)
  const scale=1-.075*z*z
  ctx.save()
  ctx.setTransform(1,0,0,1,0,0)
  const opacity=clamp(travel*1.35)
  ctx.globalAlpha=opacity*opacity*(3-2*opacity)
  ctx.drawImage(layer,w*(offset+(1-scale)/2),h*(1-scale)/2,w*scale,h*scale)
  ctx.restore()
}

function paintLive(ctx,{w,h,unit},live,p,fade,captionAlpha=1){
  ctx.save()
  ctx.setTransform(unit,0,0,unit,0,0)
  box(ctx,0,0,w,h,'#0a101a')
  if(live.motion==='farewell'||live.motion==='dig')drawPanels(ctx,loaded.get(live).bitmap,live,p,w,h,captionAlpha)
  else if(live.motion)drawPhoto(ctx,loaded.get(live).bitmap,live,p,w,h,captionAlpha)
  else drawMedia(ctx,live,p,(1-Math.cos(p*Math.PI))/2,w,h,unit)
  if(fade){
    ctx.globalAlpha=1-Math.min(ease(p*10),ease((1-p)*8))
    box(ctx,0,0,w,h,'#080c14')
  }
  ctx.restore()
}

function drawMedia(ctx,live,p,q,w,h,unit){
  ctx.translate(w/2,h/2)
  const glow=ctx.createRadialGradient(0,0,10,0,0,Math.max(w,h)*.65)
  glow.addColorStop(0,'#29354a')
  glow.addColorStop(1,'#090e15')
  box(ctx,-w/2,-h/2,w,h,glow)
  const band=live.caption?138:0
  ctx.translate(0,-band/2)
  // A full-frame motion sheet already has its own camera move and safe margins.
  const bitmap=loaded.get(live).bitmap
  const fillsFrame=!band && live.frames && Math.abs(bitmap.width/bitmap.height*h/w-1)<.01
  const scale=fillsFrame?1.012:.93+.07*q
  drawPic(ctx,live,p,w*scale,(h-band)*scale)
  ctx.setTransform(unit,0,0,unit,0,0)
  if(live.caption){
    const fade=ctx.createLinearGradient(0,h-band-70,0,h)
    fade.addColorStop(0,'#080c1400')
    fade.addColorStop(.48,'#080c14ed')
    fade.addColorStop(1,'#080c14')
    box(ctx,0,h-band-70,w,band+70,fade)
    box(ctx,w/2-37,h-124,74,4,'#edc36a')
    text(ctx,live.caption,w/2,h-74,w-96,47,'#fffaf3',800,serif,'center')
  }
}

// Animate from the native still, so text, raindrops and card edges are rasterized at export size.
function drawPhoto(ctx,img,live,p,w,h,captionAlpha){
  const {motion,lines}=live
  const b=p*(live.transition==='slideLeft'?live.beats-2-(live.holdBeats??1):live.beats), mid=w/2
  const gold='#ffda89', white='#fffaf0'
  const deck=motion==='deck', negative=motion==='negative', storm=motion==='storm'
  const cut=negative?3:4
  const open=ease((b-cut)*2.4)
  ctx.save()
  if(deck){
    const g=ctx.createRadialGradient(mid,h*.41,12,mid,h*.42,h*.61)
    g.addColorStop(0,'#2c594f')
    g.addColorStop(1,'#060e14')
    box(ctx,0,0,w,h,g)
    const a=ease((b-1.65)/2.3)
    const size=Math.min(w*.52,h*.31)*(1-.41*a)
    for(const j of [-4,4,-3,3,-2,2,-1,1,0]){
      const flip=ease((b-1.9-.215*Math.abs(j))/.94)
      ctx.save()
      ctx.translate(mid+a*j*w*.097,h*(.41+.009*a*j*j))
      ctx.rotate(j*a*.173+.028*Math.sin(5*p))
      drawCard(ctx,img,size,j?flip:1)
      ctx.restore()
    }
  }else{
    const k=Math.max(w/img.width,h/img.height)*(negative?1.44+p*.32:1.01+p*.095)
    const sw=w/k,sh=h/k
    const sy=negative ? .073*img.height:storm?0:(img.height-sh)*.29
    ctx.drawImage(img,(img.width-sw)/2,Math.min(sy,img.height-sh),sw,sh,0,0,w,h)
    if(negative){
      ctx.globalCompositeOperation='difference'
      box(ctx,0,0,w,h,'rgba(255,251,238,'+open+')')
      ctx.globalCompositeOperation='source-over'
      box(ctx,0,0,w,h,'rgba(23,9,8,'+(.28+.39*open)+')')
    }
    if(storm){
      box(ctx,0,0,w,h,'rgba(3,6,17,'+(.75-.62*open)+')')
      for(const at of [4,6,8])if(b>=at)box(ctx,0,0,w,h,'rgba(210,235,255,'+(.63*Math.exp((at-b)*7))+')')
    }
    if(motion==='rain'){
      box(ctx,0,0,w,h,'#091f323d')
      ctx.strokeStyle='#dceeff57'
      ctx.lineWidth=1.5
      ctx.beginPath()
      for(let i=0;i<183;i++){
        const z=(i*73%131)/131, x=((i*.618034+2-p*z*.28)%1)*w
        const y=((i*.324718+p*(.86+z))%1)*h
        ctx.moveTo(x,y)
        ctx.lineTo(x-5*z,y+32*z)
      }
      ctx.stroke()
    }
  }
  const g=ctx.createLinearGradient(0,0,0,h)
  g.addColorStop(0,'#020712c9')
  g.addColorStop(.24,'#07101900')
  g.addColorStop(.49,negative?'#00000050':'#08111e12')
  g.addColorStop(.83,'#03070cf4')
  g.addColorStop(1,'#04070c')
  box(ctx,0,0,w,h,g)
  const title=(i,y,size,alpha=1,color=white)=>{
    if(!alpha)return
    ctx.globalAlpha=alpha*captionAlpha
    ctx.shadowColor='#000'
    ctx.shadowBlur=12
    text(ctx,lines[i],mid,h*y+14*(1-alpha),w*.88,Math.min(w*size,h*size*.76),color,900,serif,'center')
    ctx.shadowBlur=0
    ctx.globalAlpha=1
  }
  title(0,.095,.039,1,gold)
  ctx.globalAlpha=captionAlpha
  box(ctx,mid-w*.06,h*.131,w*.12,2,gold)
  ctx.globalAlpha=1
  if(motion==='rain'){
    for(let i=1;i<=3;i++)title(i,.52+i*.113,i===3 ? .099:.069,ease((b-.25-(i-1)*1.46)*1.35),i===3?gold:white)
  }else if(negative){
    title(1,.63,.082,1-open)
    title(2,.56,.151,open)
    title(3,.788,.052,ease(b-4.35),gold)
  }else{
    title(1,.788,.075,1-ease((b-(deck?2.25:3.42))*2))
    title(2,.757,.054,ease((b-(deck?2.5:4.05))*2))
    title(3,.858,.081,ease((b-(deck?3.77:5.52))*2.5),gold)
  }
  ctx.restore()
}

// Four separately drawn panels. Cut on action, then let the last pose settle.
function drawPanels(ctx,img,live,p,w,h,captionAlpha){
  const dig=live.motion==='dig'
  const edits=dig ? [[0,0],[1,1],[2,0],[2.75,1],[3.5,2],[5,3],[8,3]]
    : [[0,0],[1.15,1],[2.55,2],[4.05,3],[6,3]]
  const t=p*edits.at(-1)[0]
  const i=edits.findLastIndex(([at],j)=>at<=t && j<edits.length-1)
  const [at,f]=edits[i],dt=t-at
  const u=dt/(edits[i+1][0]-at)
  const sw=img.width/2,sh=img.height/2
  const kick=dig && f<3 ? (1-ease(dt*2.8)):0
  const z=dig ? (f===3 ? 1+.15*ease(dt*1.5):1.03+.05*kick) :
    (f===3 ? 1.08-.08*u:1+.048*u)
  const scale=Math.max(w/(sw-6),h/(sh-6))*z
  const cw=w/scale,ch=h/scale
  const x=(sw-cw)/2
  const y=(sh-ch)*(dig && f===3 ? .16 : .45+.18*kick)
  ctx.drawImage(img,f%2*sw+x,Math.floor(f/2)*sh+y,cw,ch,0,0,w,h)
  if(dig && f===1){
    // Clods continue along the shovel's arc after the pose changes.
    for(let j=0;j<13;j++){
      const r=(j*47%19)/19, v=(j*11%13)/13
      ctx.fillStyle=j%2?'#57382a':'#805238'
      ctx.beginPath()
      ctx.ellipse(w*(.2+.13*v-dt*(.18+.57*r)),h*(.16-.49*v*dt+.55*dt*dt),
        4+r*10,3+v*6,dt*7,0,2*Math.PI)
      ctx.fill()
    }
  }
  if(!dig && f!==2){
    for(let j=0;j<7;j++){
      const u=(j*.413+p*.38)%1
      ctx.fillStyle=j%2?'#d1caa48c':'#52613fa8'
      ctx.beginPath()
      ctx.ellipse(w*((j*.618+p*.19+.024*Math.sin(14*u))%1),h*u,9,3.5,11*u,0,2*Math.PI)
      ctx.fill()
    }
  }
  const g=ctx.createLinearGradient(0,h*.7,0,h)
  g.addColorStop(0,'#060a1100')
  g.addColorStop(1,'#060a11ec')
  box(ctx,0,h*.7,w,h*.3,g)
  const last=f===3, reveal=last && dig
  const a=reveal?ease((dt-.55)*3):dig?1:ease((dt+.04)*3)
  ctx.globalAlpha=captionAlpha*a
  ctx.shadowColor='#080b12'
  ctx.shadowBlur=10
  const size=last ? (reveal ? 103:85):60
  text(ctx,live.lines[f],w/2,h*.872+(1-a)*16,w*.89,size,last?'#ffdf9a':'#fffdfa',900,serif,'center')
}

function drawCard(ctx,img,size,flip){
  ctx.scale(size*Math.min(1,img.width/img.height*1.7/.98)*Math.max(.025,Math.abs(Math.cos(Math.PI*flip))),size)
  ctx.shadowColor='#000a'
  ctx.shadowBlur=25
  box(ctx,-.51,-.87,1.02,1.74,'#ffebbf')
  ctx.shadowBlur=0
  if(flip<.5){
    box(ctx,-.48,-.84,.96,1.68,'#152f3c')
    for(let i=0;i<8;i++){
      ctx.rotate(Math.PI/4)
      ctx.strokeStyle='#ffda89'
      ctx.lineWidth=.007
      ctx.strokeRect(-.13,-.36,.26,.72)
    }
  }else ctx.drawImage(img,-.49,-.85,.98,1.7)
}

// Use the chart floor as the pivot. The top of the plot and price stay visible.
function drawBottomDeck(ctx,layout,live,b){
  const {w,unit,chartBottom,chartTop,chartRight,panelY,panelHeight,wide}=layout
  const remaining=live.beats-(live.holdBeats??1)-b
  if(b<=1.25 || remaining<=0)return
  const smooth=x=>{const u=clamp(x);return u*u*(3-2*u)}
  const rise=smooth((b-1.25)/1.9)*smooth(remaining/1.35)
  const spread=smooth((b-4.4)/2.2)*smooth((remaining-.55)/1.25)
  const pic=loaded.get(live).bitmap
  const left=wide?chartRight+210:42, top=wide?chartTop-6:panelY
  const width=w-left-46, height=wide?chartBottom-top+8:panelHeight
  const center=chartRight*.52
  const span=Math.min(center*2,chartRight+120)
  const size=Math.min(span*.36,(chartBottom-chartTop)*.49)*(.16+.84*rise)*(1-.33*spread)
  const y=chartBottom-(size*(.93+.24*spread)+30*rise)
  const alpha=smooth((b-1.25)/.6)*smooth(remaining/.7)
  ctx.save()
  ctx.setTransform(unit,0,0,unit,0,0)
  ctx.globalAlpha=alpha
  const glow=ctx.createRadialGradient(center,y,0,center,y,span*.53)
  glow.addColorStop(0,'#061321ea')
  glow.addColorStop(1,'#06132100')
  box(ctx,0,chartTop,w,chartBottom-chartTop,glow)
  for(const j of [-4,4,-3,3,-2,2,-1,1,0]){
    if(j && !spread)continue
    const flip=j?smooth((b-4.94-.24*Math.abs(j))/.85):smooth((b-1.95)/1.12)
    ctx.save()
    ctx.translate(center+span*.062*j*spread,y+size*.026*j*j*spread)
    ctx.rotate(.145*j*spread-.16*(1-rise))
    drawCard(ctx,pic,size,flip)
    ctx.restore()
  }
  // Swap the two lines in the existing caption area as the other cards turn.
  const cover=smooth((b-1.71)/.47)*smooth((remaining-.12)/.54)
  ctx.globalAlpha=cover
  box(ctx,left,top,width,height,'#151d29')
  box(ctx,left,top,6,height,'#e8bd75')
  const captions=smooth((b-2.18)/.43)*smooth((remaining-.66)/.41)
  const first=1-smooth((b-4.09)/.38),next=smooth((b-4.47)/.4)
  const label=(i,fraction,sz,color,a)=>{
    ctx.globalAlpha=captions*a
    text(ctx,live.lines[i],left+width/2,top+height*fraction,width-52,sz,color,850,serif,'center')
  }
  label(0,.3,38,'#f8e1ad',first)
  label(1,.65,54,'#fffaf2',first*smooth((b-2.55)/.53))
  label(2,.3,39,'#fffaf2',next)
  label(3,.65,54,'#ffda89',smooth((b-6.1)/.58))
  ctx.restore()
}
