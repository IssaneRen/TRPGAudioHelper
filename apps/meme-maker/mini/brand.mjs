import {createCanvas,loadImage} from '@napi-rs/canvas'
import fs from 'node:fs'
const green='#c1fa57',ink='#131611'
const c=createCanvas(1080,1440),x=c.getContext('2d')
function panel(left,top,w,h,r,color,stroke=0){
  x.fillStyle=color;x.beginPath();x.roundRect(left,top,w,h,r);x.fill()
  if(stroke){x.strokeStyle=ink;x.lineWidth=stroke;x.stroke()}
}
function text(value,cx,cy,size,color=ink){
  x.textAlign='center';x.textBaseline='middle'
  x.fillStyle=color;x.font='bold '+size+'px "PingFang SC",sans-serif'
  x.fillText(value,cx,cy)
}
fs.copyFileSync('mascot.png','out/icon.png')
panel(0,0,1080,1440,0,green)
text('梗图制作器',540,152,158)
panel(224,268,632,81,44,ink);text('点模板 · 换表情 · 改台词',540,308,44,'white')
const posters=await Promise.all(['audrey','klein'].map(n=>loadImage('out/'+n+'.png')))
for(const [i,img] of posters.entries()){
 x.save();x.translate(i?414:696,i?821:824);x.rotate(i?-.085:.11);x.scale(.94,.94)
 panel(-321,-421,676,892,26,ink)
 panel(-333,-437,676,892,26,'white',7)
 x.drawImage(img,-327,-428,664,872)
 x.restore()
}
text('印象九宫格  /  从夯到拉  /  反应三连',540,1366,44)
fs.writeFileSync('out/cover.png',c.toBuffer('image/png'))
