import {box,clamp,ease,lerp,line,mono,sans,serif,text} from './paint.js'
import {drawReaction} from './reactions.js'
import {stickers} from './stickers.js'

const white='#f4f7ff', muted='#9baabe', gold='#ffda49', red='#ff4158', green='#34e6ad'
const price=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})

// Reduce the font size instead of letting Canvas compress the glyphs horizontally.
export function fitText(ctx,value,x,y,width,size,color,weight=500,font=sans,align='left'){
  if(!value || width<=0)return
  ctx.font=weight+' '+size+'px '+font
  const measured=ctx.measureText(value).width
  if(measured>width)ctx.font=weight+' '+(size*width/measured)+'px '+font
  ctx.textAlign=align
  ctx.textBaseline='middle'
  ctx.fillStyle=color
  ctx.fillText(value,x,y)
}

export function validAuction(a) {
  return a && [a.biddingBeats,a.holdBeats].every(n=>Number.isFinite(n)&&n>0&&n<=128)
    && (a.chartScale===undefined || ['log','linear'].includes(a.chartScale))
    && (a.spectators===undefined || typeof a.spectators==='boolean')
    && (a.sticker===undefined || typeof a.sticker==='string' && Object.hasOwn(stickers,a.sticker))
}

// Count backwards from candle one, retaining the source track's fractional pickup.
// Shortening the intro trims from the front without shifting any subsequent events.
export function auctionState(script,seconds,bpm,fps=30) {
  const {biddingBeats,holdBeats}=script.introAuction
  const framesPerBeat=fps*60/bpm
  const since=offset=>(seconds*fps-Math.round((script.introBeats-offset)*framesPerBeat))/framesPerBeat
  const sinceOpen=since(holdBeats)
  const sinceBid=since(holdBeats+biddingBeats)
  const progress=clamp(sinceBid/Math.max(1/framesPerBeat,sinceBid-sinceOpen))
  const wave=Math.sin(sinceBid*14)*.035+Math.sin(sinceBid*5.2)*.055
  const ratio=.6+.4*ease(progress)+wave*(1-progress)
  return {sinceBid,sinceOpen,progress,quote:sinceOpen>=0?script.opening:script.opening*ratio}
}

function hook(ctx,script,beat,sinceBid,{w,h,extra}) {
  const pad=(w-1000)/2
  const y0=620+extra*.48
  const gridHeight=260+extra*.36
  const p=clamp(beat/(beat-sinceBid))
  const lift=1-ease(beat*1.8)
  const hit=Math.exp(-Math.abs(sinceBid+1)*7)
  const [heading,main,question]=(script.introText||script.name).trim().split(/\s+(?=画成)|\s+(?=会是)/)
  const clean=script.introAuction.style==='clean'
  ctx.save()
  ctx.translate(pad,extra*.22)
  if(clean){
    fitText(ctx,heading,52,186,500,62,white,800)
    if(main==='画成K线'){
      fitText(ctx,'画成',48,324,252,120,white,900)
      fitText(ctx,'K线',305,324,246,120,red,900)
    }else fitText(ctx,main,52,324,500,112,white,900)
    fitText(ctx,question,52,472,500,54,gold,700)
  }else{
    ctx.translate(52-19*lift,4+18*lift)
    ctx.rotate(-.035)
    text(ctx,heading,0,195,540,65,white,900)
    if(main){
      ctx.save()
      ctx.translate(0,332)
      ctx.scale(1+.035*hit,1+.035*hit)
      if(main==='画成K线'){
        text(ctx,'画成',0,0,272,139,white,900)
        text(ctx,'K线',278,0,249,146,red,900)
      } else text(ctx,main,0,0,535,125,white,900)
      ctx.restore()
    }
    if(question){
      box(ctx,4,440,431,88,gold)
      text(ctx,question,219,485,398,59,'#090f1a',900,sans,'center')
    }
  }
  ctx.restore()
  if(script.introAuction.sticker && !script.hook){
    ctx.save()
    ctx.translate(pad+792+18*lift,340+extra*.22-26*hit+18*Math.cos(beat*Math.PI*2))
    ctx.rotate(-.09+.12*Math.sin(beat*Math.PI*2))
    const scale=1.42+.08*hit-.22*lift
    ctx.scale(scale,scale)
    ctx.translate(-128,-128)
    drawReaction(ctx,script.introAuction.sticker,p)
    ctx.restore()
  }
  const prices=[script.opening,...script.segments.map(e=>e.value)]
  const values=script.introAuction.chartScale==='log' && prices.every(n=>n>0) ? prices.map(Math.log) : prices
  const lo=Math.min(...values),span=Math.max(...values)-lo||1
  const x=i=>50+(w-100)*i/(values.length-1)
  const y=i=>y0+gridHeight-1-(gridHeight-3)*(values[i]-lo)/span
  ctx.lineJoin='round'
  ctx.lineCap='round'
  for(let row=0;row<5;row++)line(ctx,50,y0+row*gridHeight/4,w-50,y0+row*gridHeight/4,'#ffffff12',1.4)
  const pos=(.075+.925*clamp(p*1.14))*(values.length-1)
  const idx=Math.floor(pos),next=Math.min(values.length-1,idx+1)
  const head=lerp(y(idx),y(next),pos-idx)
  ctx.beginPath()
  for(let i=0;i<values.length;i++)ctx.lineTo(x(i),y(i))
  ctx.strokeStyle='#43556a'
  ctx.lineWidth=4
  ctx.stroke()
  ctx.beginPath()
  for(let i=0;i<=idx;i++)ctx.lineTo(x(i),y(i))
  ctx.lineTo(x(pos),head)
  ctx.strokeStyle=white
  ctx.lineWidth=7
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x(pos),head,11+5*hit,0,Math.PI*2)
  ctx.fillStyle=gold
  ctx.fill()
  const write=clean?fitText:text
  write(ctx,script.name,50,h-56,w-100,28,muted,700)
}

// Stay below the quote. The centre bird hides just before the stamp lands.
function spectators(ctx,b,open) {
  const bounce=Math.sin(b*Math.PI)
  const hit=Math.exp(-Math.abs(open)*6)
  const glance=Math.cos(b*Math.PI/2)
  const exit=ease((open-3.3)/.7)
  function bird(id,x,y,size,tilt) {
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(tilt)
    ctx.scale(size/256,size/256)
    ctx.translate(-128,-128)
    drawReaction(ctx,id,b/4)
    ctx.restore()
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(0,494,1000,307)
  ctx.clip()
  const left=ease(b/.55),right=ease((b-1)/.55)
  const duck=ease((open+.22)/.28)-ease((open-.5)/.5)
  const hop=20*Math.abs(bounce)
  bird(open>=0?'peek':'watch',-110+left*253-126*exit-86*duck,665-hop+94*duck,244,.22+.1*glance)
  if(right>0)bird(open>=0?'smirk':'peek',1110-right*253+126*exit+86*duck,648+hop+92*duck,241,-.26+.09*glance)
  const peek=ease((b-3)/.65)*(1-ease((open+.62)/.52))
  if(peek>0)bird('news',500+34*glance,948-278*peek+9*bounce,246,.08*bounce)
  if(b>=1 && open<0) {
    // Send a spark back and forth between the two birds on alternating beats.
    const p=(b-1)%2/2, x=500-267*Math.cos(Math.PI*(b-1)/2)
    const y=602-78*Math.sin(p*Math.PI)
    ctx.translate(x,y)
    ctx.rotate(b*Math.PI)
    ctx.scale(1-hit,1-hit)
    ctx.beginPath()
    for(let i=0;i<8;i++){
      const radius=i%2?7:23
      ctx.lineTo(radius*Math.cos(i*Math.PI/4),radius*Math.sin(i*Math.PI/4))
    }
    ctx.closePath()
    ctx.lineWidth=5
    ctx.strokeStyle='#120d21'
    ctx.stroke()
    ctx.fillStyle=gold
    ctx.fill()
  }
  ctx.restore()
}

export function drawAuction(ctx,config,script,scene,fps) {
  const clean=script.introAuction.style==='clean'
  const write=clean?fitText:text
  const {w,h,extra}=scene.layout
  const cx=w/2
  const stage=extra*.73
  const beat=scene.elapsed*config.bpm/60
  const {sinceBid,sinceOpen,progress,quote}=auctionState(script,scene.elapsed,config.bpm,fps)
  const open=sinceOpen>=0
  const pulse=(1-clamp(sinceOpen-Math.floor(sinceOpen)))**3
  const bg=ctx.createLinearGradient(0,0,w-100,h)
  bg.addColorStop(0,'#142135')
  bg.addColorStop(.65,'#090f18')
  bg.addColorStop(1,'#101621')
  box(ctx,0,0,w,h,bg)
  if(sinceBid<0){
    hook(ctx,script,beat,sinceBid,scene.layout)
    const sweep=clamp(1+sinceBid*2.5)
    if(sweep>0){
      const x=(w+400)*sweep-400
      const shine=ctx.createLinearGradient(x,0,x+400,0)
      shine.addColorStop(0,'#ffffff00')
      shine.addColorStop(.5,'#ffffff3a')
      shine.addColorStop(1,'#ffffff00')
      box(ctx,x,0,400,h,shine)
    }
    return
  }
  ctx.save()
  ctx.translate(0,extra*.085)
  write(ctx,script.name,47,73,630,46,white,850,serif)
  write(ctx,config.header,w-48,75,264,28,muted,600,sans,'right')
  line(ctx,46,131,w-46,131,'#394450',2)
  write(ctx,'开盘集合竞价',47,197,450,38,white,800)
  const seconds=Math.floor(600*progress)
  const pad=n=>String(n).padStart(2,'0')
  write(ctx,'09:'+pad(15+Math.floor(seconds/60))+':'+pad(seconds%60),w-50,197,350,36,white,700,mono,'right')
  ctx.restore()
  const color=open||quote>=script.opening?red:green
  const glow=ctx.createRadialGradient(cx,470+extra*.4,20,cx,470+extra*.4,516+extra*.3)
  glow.addColorStop(0,color+(open?'32':'1b'))
  glow.addColorStop(1,color+'00')
  box(ctx,0,0,w,h,glow)
  write(ctx,open?'开盘价':'预计开盘价',cx,305+extra*.31,720,32,muted,600,sans,'center')
  ctx.save()
  ctx.shadowColor=color+'70'
  ctx.shadowBlur=12+16*pulse
  write(ctx,price.format(quote),cx,423+extra*.4,w-125,(clean?120:120+6*pulse)+(w-1000)*.04,color,900,mono,'center')
  ctx.restore()
  ctx.save()
  ctx.translate(0,stage)
  for(let i=0;i<34;i++){
    const h=31+120*(.5+.5*Math.sin(i*8.37+sinceBid*7))*Math.abs(Math.cos(i*.87-sinceBid*2.2))+pulse*66
    box(ctx,60+i*(26.3+(w-1000)/34),787-h,14,h,i%3===0?green:red)
  }
  ctx.translate(cx-500,0)
  if(script.introAuction.spectators) spectators(ctx,sinceBid,sinceOpen)
  if(open) {
    ctx.save()
    const strike=1-ease(sinceOpen/.32)
    ctx.translate(500+strike*12*Math.sin(sinceOpen*61),654)
    ctx.rotate(-.14)
    const scale=1+strike*.44+.035*pulse
    ctx.scale(scale,scale)
    box(ctx,-201,-85,402,170,'#310911f5')
    ctx.strokeStyle=red
    ctx.lineWidth=9
    ctx.strokeRect(-201,-85,402,170)
    write(ctx,'开盘',0,0,350,126,red,900,serif,'center')
    ctx.restore()
  }
  ctx.restore()
  line(ctx,47,810+stage,w-47,810+stage,'#384658',3)
  line(ctx,47,810+stage,47+(w-94)*progress,810+stage,open?red:gold,4)
  write(ctx,open?'● 已开盘':'● 撮合中',cx,866+extra*.82,600,31,open?red:white,700,sans,'center')
  write(ctx,config.footer,cx,h-53,w-90,23,muted,500,sans,'center')
}
