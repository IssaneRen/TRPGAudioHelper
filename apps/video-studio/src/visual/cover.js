import {drawReaction} from './reactions.js'
import {stickers} from './stickers.js'
import {line,sans} from './paint.js'

const yellow='#ffdb50',ivory='#fffaf1',red='#ff394d'
export function coverPoints(script) {
  const prices=[script.opening,...script.segments.map(s=>s.value)]
  const lo=Math.min(...prices), hi=Math.max(...prices)
  return prices.map((v,i)=>[74+i*932/(prices.length-1),hi===lo?1080:1285-446*(v-lo)/(hi-lo)])
}

// A separate portrait composition. Never crop the square player or include editor chrome.
export function drawCover(ctx,script,name) {
  ctx.save()
  const background=ctx.createLinearGradient(0,0,1080,1440)
  background.addColorStop(0,'#101521')
  background.addColorStop(.65,'#111c37')
  background.addColorStop(1,'#070b17')
  ctx.fillStyle=background
  ctx.fillRect(0,0,1080,1440)
  ctx.save()
  ctx.translate(955,647)
  for(let i=0;i<120;i++) {
    ctx.rotate(Math.PI/60)
    line(ctx,0,-596,0,i%5?-582:-550,'#ffdb5035',i%5?2:5)
  }
  ctx.restore()
  for(let y=800;y<=1320;y+=64) line(ctx,60,y,1020,y,'#a7bbff25',1.5)
  for(let x=60;x<=1020;x+=64) line(ctx,x,800,x,1312,'#a7bbff25',1.5)

  function lettering(str,size,y,width,fill,outline) {
    ctx.font='900 '+size+'px '+sans
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.lineJoin='round'
    ctx.lineWidth=size*.11
    ctx.strokeStyle='#070814'
    ctx.strokeText(str,0,y+size*.07,width)
    ctx.strokeStyle=outline
    ctx.lineWidth=size*(outline===fill ? .014 : .045)
    ctx.strokeText(str,0,y,width)
    ctx.fillStyle=fill
    ctx.fillText(str,0,y,width)
  }
  ctx.save()
  ctx.translate(540,331)
  ctx.rotate(-.05)
  ctx.transform(1,0,-.09,1,0,0)
  const span=Math.min(435,119*Array.from(name).length)
  ctx.save()
  ctx.translate(-span/2-110,0)
  lettering('如果把',73,-180,217,ivory,ivory)
  ctx.translate(span/2+110,0)
  lettering(name,116,-184,span-8,yellow,yellow)
  ctx.translate(span/2+110,0)
  lettering('的一生',73,-180,217,ivory,ivory)
  ctx.restore()
  ctx.translate(-222,0)
  lettering('画成',230,14,462,ivory,ivory)
  ctx.translate(462,0)
  lettering('K线',245,14,426,red,'#ffecce')
  ctx.translate(-240,0)
  ctx.fillStyle=yellow
  ctx.fillRect(-324,167,648,139)
  ctx.fillStyle='#101122'
  ctx.font='900 96px '+sans
  ctx.fillText('会是什么样？',14,244,594)
  for(const side of [-1,1]) {
    for(let i=-1;i<2;i++) line(ctx,side*362,236+30*i,side*(430-Math.abs(i)*15),236+62*i,yellow,12)
  }
  ctx.restore()

  const points=coverPoints(script)
  const peak=points.reduce((best,p,i)=>p[1]<=points[best][1]?i:best,0)
  const mascot=script.segments.find(s=>Object.hasOwn(stickers,s.sticker?.id))?.sticker.id
  if(mascot) {
    ctx.save()
    ctx.translate(points[peak][0]>540?106:611,660)
    ctx.rotate(-.045)
    ctx.scale(1.36,1.36)
    drawReaction(ctx,mascot,0)
    ctx.restore()
  }
  ctx.save()
  ctx.lineJoin='round'
  ctx.lineCap='round'
  ctx.shadowBlur=19
  for (const [start,end,color] of [[0,peak,ivory],[peak,points.length-1,red]]) {
    if(start===end) continue
    ctx.beginPath()
    ctx.moveTo(...points[start])
    for(let i=start+1;i<=end;i++)ctx.lineTo(...points[i])
    ctx.strokeStyle=ctx.shadowColor=color
    ctx.lineWidth=8
    ctx.stroke()
  }
  ctx.restore()
  for(const i of [peak,points.length-1]){
    ctx.beginPath()
    ctx.arc(...points[i],13,0,2*Math.PI)
    ctx.fillStyle=i===peak?yellow:red
    ctx.strokeStyle=ivory
    ctx.lineWidth=5
    ctx.fill()
    ctx.stroke()
  }
  ctx.textAlign='center'
  ctx.fillStyle='#b4bfd6'
  ctx.font='600 30px '+sans
  ctx.fillText(script.name+'   /   人生 K 线   ·   '+script.segments.length+' 个事件',540,1372,940)
  ctx.restore()
}
