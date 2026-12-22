import { box, clamp, ease, lerp, line, mono, sans, text } from './paint.js'
import { fitText } from './auction.js'

const gold='#ffdb53', red='#ff475a', green='#33e2ae', white='#f6f8ff'
const faces=['normal','star','shock','cool','sweat','grin','tear','blank','mad','seven']
const number=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const string=(s,max=100)=>typeof s==='string' && s.length<=max && s.trim().length>0
const list=(a,max,check)=>Array.isArray(a) && a.length>0 && a.length<=max && a.every(check)
const color=s=>typeof s==='string' && /^#[\da-f]{6}$/i.test(s)
const position={x:v=>number(v,0,1),y:v=>number(v,0,1),scale:v=>number(v,.2,2)}
const title={...position,color,text:s=>string(s,20)}
const isMarker=m=>m && typeof m==='object' && Object.keys(m).every(k=>['index','label','dy'].includes(k))
  && Number.isSafeInteger(m.index) && m.index>=0 && string(m.label,24) && (m.dy===undefined||number(m.dy,-500,500))

// The timeline validates the common window and resolves each image key against fxAssets.
const fields={
  wave:{...position,image:string},
  spotlight:{...position,image:string},
  confetti:{count:v=>Number.isInteger(v)&&number(v,1,256),avoidLeft:v=>typeof v==='boolean',color},
  pig:{...position,face:s=>faces.includes(s),caption:s=>string(s,24)},
  photos:{...position,images:a=>list(a,32,s=>string(s)),labels:a=>list(a,32,s=>string(s,40)),every:v=>number(v,.125,512)},
  digits:{...title,text:s=>string(s,8),caption:s=>string(s,32),step:v=>number(v,0,512),lastAt:v=>number(v,0,512)},
  barrage:title,stamp:title,shout:title,
  logFinale:{period:string,lines:a=>list(a,2,s=>string(s)),markers:a=>list(a,64,isMarker),footer:string,credit:s=>string(s,250)}
}
export const careerTypes=Object.freeze(Object.keys(fields))
export function validCareerFx(fx) {
  if(!fx || !careerTypes.includes(fx.type))return false
  const schema=fields[fx.type]
  for(const key of Object.keys(fx)){
    if(['type','at','beats'].includes(key))continue
    if(!Object.hasOwn(schema,key) || !schema[key](fx[key]))return false
  }
  for(const key of ['image','images','text'])if(key in schema && !Object.hasOwn(fx,key))return false
  return !fx.labels || fx.labels.length===fx.images.length
}

function outline(ctx,str,x,y,w,size,col){
  ctx.font='900 '+size+'px '+sans
  ctx.lineJoin='round'
  ctx.lineWidth=14
  ctx.strokeStyle='#080f20'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.strokeText(str,x,y,w)
  ctx.fillStyle=col
  ctx.fillText(str,x,y,w)
}

function fit(ctx,image,w,h){
  const scale=Math.min(w/image.width,h/image.height)
  const width=image.width*scale,height=image.height*scale
  ctx.drawImage(image,-width/2,-height/2,width,height)
}

function layer(ctx,w,h){
  if(typeof OffscreenCanvas!=='undefined')return new OffscreenCanvas(w,h)
  if(typeof document==='undefined')return new ctx.canvas.constructor(w,h)
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  return canvas
}

// Reuse the silhouette and soft two-tone edge while the decoded bitmap is alive.
const silhouettes=new WeakMap()
function silhouette(ctx,image){
  if(silhouettes.has(image))return silhouettes.get(image)
  const matte=layer(ctx,600,660),mc=matte.getContext('2d')
  mc.translate(300,330)
  fit(mc,image,600,660)
  mc.globalCompositeOperation='source-in'
  box(mc,-300,-330,600,660,'#0c0c1c')
  const rim=layer(ctx,640,700),rc=rim.getContext('2d')
  for(let j=0;j<32;j++){
    const r=j*Math.PI/16
    rc.drawImage(matte,20+11*Math.cos(r),20+11*Math.sin(r))
  }
  rc.globalCompositeOperation='source-in'
  const edge=rc.createLinearGradient(30,20,580,665)
  edge.addColorStop(0,'#fffaf3')
  edge.addColorStop(.56,'#ffdfd6')
  edge.addColorStop(1,'#ff495e')
  box(rc,0,0,640,700,edge)
  const result={matte,rim}
  silhouettes.set(image,result)
  return result
}

function spotlight(ctx,image,progress,unit){
  if(!image)return
  const {matte,rim}=silhouette(ctx,image)
  const q=progress*7
  const enter=ease(q/.87),reveal=ease((q-.38)/.54)
  const k=(.87+.13*enter)*(1+.035*Math.sin(Math.PI*(q-1)))*.49
  ctx.globalAlpha*=clamp(.18+q*4)*ease((7-q)/.42)
  ctx.translate((1-enter)*410,-(1-enter)*349)
  ctx.scale(k,k)
  ctx.shadowColor='#ef214f99'
  ctx.shadowBlur=23*unit
  ctx.drawImage(rim,-320,-350)
  ctx.shadowBlur=0
  ctx.drawImage(matte,-300,-330)
  ctx.globalAlpha*=reveal
  fit(ctx,image,600,660)
}

function confetti(ctx,fx,{layout,progress,beat,beats},chartBottom){
  const {chartRight,chartTop}=layout
  const left=fx.avoidLeft?Math.max(480,chartRight*.6):40
  ctx.beginPath()
  ctx.rect(left,chartTop,chartRight-left,chartBottom-chartTop)
  ctx.clip()
  ctx.globalAlpha*=clamp(beats-beat)
  const colors=[gold,red,'#fff2d7','#7bcfff']
  for(let i=0;i<(fx.count??44);i++){
    const v=(i*43%89)/89
    const x=(476+Math.sin(i*2.39)*progress*740+Math.cos(i*.4)*217)*chartRight/773
    const y=chartTop+(-81-450*v*progress+progress**2*(475+v*440))*(chartBottom-chartTop)/350
    if(y<chartTop||y>chartBottom||x<left||x>chartRight)continue
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(i+beat*4.1)
    box(ctx,-5,-2,13,5,fx.color??colors[i%4])
    ctx.restore()
  }
}

function photos(ctx,fx,{image,beat}){
  const index=Math.min(fx.images.length-1,Math.floor(beat/(fx.every??2)))
  const img=image(fx.images[index])
  if(!img)return
  const k=Math.min(420/img.width,296/img.height)
  const w=img.width*k,h=img.height*k
  const x=-w/2,y=-h/2
  box(ctx,x-10,y-10,w+20,h+20,'#040811')
  box(ctx,x-4,y-4,w+8,h+8,white)
  ctx.drawImage(img,x,y,w,h)
  const title=fx.labels?.[index]
  if(!title)return
  const width=clamp(title.length*29+35,188,420)
  const left=Math.min(x-7,217-width)
  box(ctx,left,y-28,width,43,gold)
  text(ctx,title,left+width/2,y-6,width-14,27,'#080e1e',900,sans,'center')
}

function digits(ctx,fx,q){
  ctx.rotate(-.07)
  box(ctx,-246,-95,497,195,'#080d1df5')
  const accent=fx.color??gold
  box(ctx,-246,-95,497,5,accent)
  text(ctx,fx.caption,0,-53,365,30,white,800,sans,'center')
  const chars=Array.from(fx.text)
  const width=Math.min(90,450/chars.length)
  for(const [i,ch] of chars.entries()){
    const last=fx.lastAt!=null && i===chars.length-1
    const elapsed=q-(last?fx.lastAt:i*(fx.step??.5))
    if(elapsed<0)continue
    const hit=1-ease(elapsed/.4)
    ctx.save()
    ctx.translate((i-(chars.length-1)/2)*width,26-50*hit)
    ctx.scale(1+.45*hit,1+.45*hit)
    outline(ctx,ch,0,0,width+5,129,last?red:accent)
    ctx.restore()
  }
}

function barrage(ctx,fx,q,height){
  ctx.beginPath()
  ctx.rect(-150,-height/2,300,height)
  ctx.clip()
  const n=Math.round(height/52)
  for(let i=0;i<n;i++){
    const p=(q*(.41+(i%3)*.09)+i*.37)%1
    const label=Array.from(fx.text).length===1?fx.text.repeat(3+i%4):fx.text
    outline(ctx,label,265-544*p,((i+.5)/n-.5)*height,225,32+i%3*6,fx.color??(i%2?gold:white))
  }
}

function stamp(ctx,fx,{beat,beats}){
  const pop=fx.type==='shout',z=clamp(beat/.28)
  if(pop)ctx.translate(0,23*(1-z))
  ctx.rotate(-.105+(pop ? .05*(1-z):0))
  const k=pop ? .55+.45*ease(z)+.15*Math.sin(z*Math.PI):1+.42*(1-ease(beat/.36))
  ctx.scale(k,k)
  ctx.globalAlpha*=(pop?z:1)*clamp((beats-beat)/.4)
  box(ctx,-171,-54,342,110,'#090e1cf2')
  ctx.lineWidth=6
  ctx.strokeStyle=fx.color??gold
  ctx.strokeRect(-167,-50,334,102)
  outline(ctx,fx.text,0,0,300,59,fx.color??gold)
}

function pig(ctx,face,t){
 const ink='#361b30',pink='#ffb4b2',hot='#fa6e8d',cream='#fffaf2',gold='#ffd340',blue='#56ceff'
 const phase=Math.PI*2*t, sides=[-1,1]
 ctx.save()
 ctx.lineCap=ctx.lineJoin='round'
 const paint=(fill,stroke=ink,w=5)=>{
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke()}
 }
 const oval=(x,y,a,b,fill,stroke=ink,w=5,rot=0)=>{
   ctx.beginPath();ctx.ellipse(x,y,a,b,rot,0,Math.PI*2);paint(fill,stroke,w)
 }
 const path=(pts,fill=null,stroke=ink,w=5)=>{
   ctx.beginPath();ctx.moveTo(...pts[0])
   for(const p of pts.slice(1))p.length===2?ctx.lineTo(...p):ctx.quadraticCurveTo(...p)
   paint(fill,stroke,w)
 }
 const star=(x,y,r,col)=>{
   const pts=Array.from({length:11},(_,i)=>{
     const a=i*Math.PI/5-Math.PI/2,l=i%2?r*.48:r
     return [x+l*Math.cos(a),y+l*Math.sin(a)]
   })
   path(pts,col,ink,3)
 }
 const glyph=(s,x,y,size,col)=>{
   ctx.font='1000 '+size+'px "Arial Black","PingFang SC",sans-serif'
   ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.strokeStyle=ink;ctx.lineWidth=8;ctx.strokeText(s,x,y);ctx.fillStyle=col;ctx.fillText(s,x,y)
 }
 // Paws stay planted as the ears and face move.
 ctx.save()
 ctx.translate(0,-4*Math.cos(phase))
 ctx.rotate((face==='shock'?-.14:0)+.036*Math.sin(phase))
 for(const d of sides){
   ctx.save();ctx.scale(d,1);ctx.translate(69,-49);ctx.rotate(.12*Math.cos(phase+d))
   const ear=[[0,24],[-21,-51,43,-36],[62,-31,32,18],[0,24]]
   path(ear,pink,cream,15);path(ear,pink)
   path([[12,4],[11,-22,35,-23],[31,-8,22,6]],hot,null)
   ctx.restore()
 }
 oval(0,4,105,84,pink,cream,16)
 oval(0,4,105,84,pink)
 path([[-26,-61],[-7,-67,12,-63]],null,'#ffdbcc',8)
 const wide=['shock','sweat','tear'].includes(face)
 for(const d of sides){
   ctx.save();ctx.scale(d,1)
   oval(76,26,19,10,'#ff8194',null)
   for(let i=0;i<3;i++)path([[66+i*8,21],[62+i*8,29]],null,'#e45575',2)
   const x=49
   if(face==='star')star(x,-5,28+2*Math.cos(phase),gold)
   else if(face==='seven'){
     ctx.scale(d,1);glyph('7',x*d,-5,59,gold)
   }else if(face==='blank')path([[29,-7],[68,-7]],null,ink,8)
   else if(face==='grin')path([[31,0],[49,-30,68,0]],null,ink,7)
   else if(face==='mad'){
     oval(49,-2,18,18,cream)
     oval(41,0,8,12,ink,null)
     path([[23,-9],[70,-35]],null,ink,10)
   }else if(face!=='cool'){
     oval(x,-5,21,wide?25:20,cream)
     oval(46,-4,face==='shock'?5:12,face==='shock'?6:17,ink,null)
     if(face!=='shock')oval(49,-11,5,5,cream,null)
     if(face==='tear'){
       path([[32,9],[47,15,65,9],[65,54],[49,72,32,65],[32,9]],blue,'#1767a2',3)
       oval(45,34+8*Math.sin(phase),4,12,cream,null)
     }
   }
   ctx.restore()
 }
 if(face==='cool'){
   path([[-91,-19],[90,-19]],null,ink,8)
   for(const d of sides){
     ctx.save();ctx.scale(d,1)
     path([[10,-18],[82,-18],[76,24,48,19],[16,20,10,-18]],'#19182c')
     path([[38,-10],[28,3]],null,'#a6e8fc',5);path([[54,-10],[40,8]],null,'#a6e8fc',4)
     ctx.restore()
   }
 }
 if(face==='sweat'||face==='shock'){
   const y=-40+9*Math.cos(phase)
   path([[82,y-32],[113,y+8,86,y+11],[63,y+10,82,y-32]],blue,'#22527a',4)
   oval(81,y,3,6,cream,null)
 }
 if(face==='blank')path([[-21,58],[21,58]],null,ink,5)
 else if(['grin','star','seven','mad'].includes(face)){
   path([[-29,45],[0,49,29,45],[20,89,-10,74],[-27,69,-29,45]],ink)
   oval(1,65,14,6,hot,null)
 }else if(wide)oval(0,57,12,12+3*Math.sin(phase),ink)
 else path([[-11,54],[10,65,25,48]],null,ink,5)
 oval(0,23,34,23,hot)
 for(const d of sides)oval(13*d,24,5,10,ink,null)
 if(face==='mad')glyph('!',89,-76,56,gold)
 if(face==='shock')glyph('?',-82,-73,64,cream)
 if(face==='star'||face==='seven')for(const d of sides)star(108*d,-45,13+5*Math.cos(phase+d),gold)
 ctx.restore()
 for(const d of sides){
   const y=72+((face==='mad'||face==='star')?15*Math.sin(phase+d):0)
   oval(d*68,y,24,18,pink,cream,13)
   oval(d*68,y,24,18,pink,ink,5,-d*.35)
   path([[d*67,y+14],[d*64,y+6]],null,ink,4)
 }
 ctx.restore()
}

function compactPrice(value){
  if(Math.abs(value)>=1e8)return (value/1e8).toFixed(2)+'亿'
  if(Math.abs(value)>=1e4)return (value/1e4).toFixed(2)+'万'
  return value.toFixed(2)
}

function logFinale(ctx,fx,{script,config,layout,seconds,progress,beat}){
  const {w,h,extra}=layout
  const clean=script.introAuction?.style==='clean'
  const write=clean?fitText:text
  const p=clamp(clean?beat/2:Math.max(seconds/3.15,progress/.85))
  const values=[script.opening,...script.segments.map(s=>s.value)]
  const positive=values.every(v=>v>0)
  const points=positive?values.map(Math.log):values.map(v=>Math.sign(v)*Math.log1p(Math.abs(v)))
  const lo=Math.min(...points),hi=Math.max(...points)
  const top=450+extra*.22,bottom=h-230
  const x=i=>68+(w-136)*i/Math.max(1,points.length-1)
  const y=i=>lerp(bottom-17,top+8,hi===lo ? .5:(points[i]-lo)/(hi-lo))
  box(ctx,0,0,w,h,'#0d1521')
  write(ctx,script.name,56,78,w-485,42,white,900)
  write(ctx,fx.period,w-55,78,350,28,gold,700,mono,'right')
  line(ctx,55,134,w-55,134,'#586178',2)
  const lines=fx.lines??(script.outroText||config.footer||'').split('\n')
  write(ctx,lines[0],55,220+extra*.08,w-110,54,white,900)
  write(ctx,lines[1],55,307+extra*.11,w-110,49,gold,900)
  if(clean)write(ctx,'开盘 '+compactPrice(values[0])+'     →     收盘 '+compactPrice(values.at(-1)),
    55,378+extra*.14,w-110,27,'#b2c3da',600)
  for(let j=0;j<5;j++){
    const row=lerp(top,bottom,j/4)
    line(ctx,55,row,w-55,row,'#26334b',1.5)
  }
  const head=p*(points.length-1)
  for(let i=1;i<points.length;i++){
    const a=clamp(head-i+1)
    const tint=points[i]===points[i-1]?'#adbbce':points[i]>points[i-1]?red:green
    line(ctx,x(i-1),y(i-1),x(i),y(i),'#334159',4)
    if(a)line(ctx,x(i-1),y(i-1),x(i-1+a),lerp(y(i-1),y(i),a),tint,6)
  }
  for(const {index:i,label,dy=-49} of fx.markers??[]){
    if(i>head)continue
    ctx.beginPath()
    ctx.arc(x(i),y(i),7,0,Math.PI*2)
    ctx.fillStyle=gold
    ctx.fill()
    if(clean){
      const mx=clamp(x(i),113,w-113),my=clamp(y(i)+dy,top-40-Math.min(32,extra*.075),bottom+16)
      write(ctx,label,mx,my,160,25,white,700,sans,'center')
      write(ctx,compactPrice(values[i]),mx,my+28,160,22,gold,600,sans,'center')
    }else text(ctx,label,clamp(x(i),108,w-108),clamp(y(i)+dy,top-60,bottom+40),163,23,white,700,sans,'center')
  }
  line(ctx,55,h-166,w-55,h-166,'#475267',2)
  const axis=positive?'对数坐标':'对称对数坐标'
  write(ctx,fx.footer??('职业生涯全景  ·  '+axis+'  /  指数为编辑演绎'),55,h-125,w-110,24,'#b2c3da',600)
  write(ctx,fx.credit,55,h-63,w-110,21,'#93a6bf')
}

function greeting(ctx,fx,{image,beat}){
  const isPig=fx.type==='pig'
  const k=.86+.12*ease(beat*2)+.07*Math.exp(-Math.abs(beat-1)*6)
  ctx.translate(0,15*Math.cos(beat*Math.PI*2))
  ctx.rotate(-.08+(isPig?0:.11*Math.sin(beat*Math.PI*2)))
  ctx.scale(k,k)
  if(isPig){
    ctx.scale(1.3,1.3)
    pig(ctx,fx.face??'seven',beat)
    if(fx.caption)outline(ctx,fx.caption,0,121,270,42,gold)
  }else{
    const img=image(fx.image)
    if(img)fit(ctx,img,370,370)
  }
}

function reaction(ctx,fx,{beat,beats}){
  const z=clamp(beat/.28)
  ctx.globalAlpha*=z*clamp((beats-beat)/.3)
  ctx.translate(0,(1-ease(z))*94-6*Math.cos(beat*Math.PI*2))
  ctx.rotate(-.07+.024*Math.cos(beat*Math.PI))
  const k=.75+.43*ease(z)+.14*Math.sin(z*Math.PI)
  ctx.scale(k,k)
  pig(ctx,fx.face??'normal',beat)
  if(fx.caption)outline(ctx,fx.caption,0,121,310,46,gold)
}

export function drawCareerFx(ctx,fx,state){
  const {scene,layout,beat,image,progress}=state
  const {w,h,extra,chartTop,chartRight,wide,unit}=layout
  const chartBottom=wide?876:layout.chartBottom
  const height=chartBottom-chartTop
  ctx.save()
  try {
    if(fx.type==='logFinale')return logFinale(ctx,fx,state)
    if(fx.type==='confetti')return confetti(ctx,fx,state,chartBottom)
    const scale=fx.scale??1
    // Chart anchors are fractions of the original square chart. User overrides are canvas fractions.
    const place=(x,y)=>{
      ctx.translate(fx.x==null?x:fx.x*w,fx.y==null?y:fx.y*h)
      ctx.scale(scale,scale)
    }
    if(fx.type==='wave'||(fx.type==='pig' && scene.card==='intro')){
      place(795+(w-1000)/2,321+extra*.22)
      return greeting(ctx,fx,state)
    }
    const chart=(x,y)=>place(x*chartRight/773,chartTop+(y-326)*height/350)
    switch(fx.type){
      case 'spotlight':
        chart(566,493)
        return spotlight(ctx,image(fx.image),progress,unit)
      case 'pig':
        chart(228,475)
        return reaction(ctx,fx,state)
      case 'photos':
        chart(262,510)
        return photos(ctx,fx,state)
      case 'digits':
        chart(300,505)
        return digits(ctx,fx,beat)
      case 'barrage':
        chart(547,501)
        return barrage(ctx,fx,beat,height)
      case 'stamp':
      case 'shout':
        chart(270,fx.type==='stamp'?475:425)
        if(fx.type==='shout' && scene.card==='intro' && state.script.introAuction?.style==='clean'){
          const cx=fx.x==null?270*chartRight/773:fx.x*w
          const width=Math.min(480,2*(Math.min(cx,w-cx)-24)/scale)
          ctx.globalAlpha*=ease(beat/.38)*ease((state.beats-beat)/.5)
          return fitText(ctx,fx.text,0,0,width,40,fx.color??gold,700,sans,'center')
        }
        return stamp(ctx,fx,state)
    }
  } finally {
    ctx.restore()
  }
}
