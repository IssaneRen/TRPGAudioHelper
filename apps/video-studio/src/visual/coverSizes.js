import {zipSync} from 'fflate'

// One source, five opaque PNGs. Keep the short edge at 1080 for every export.
export const coverSizes = [
  {ratio:'16:9',width:1920,height:1080},
  {ratio:'9:16',width:1080,height:1920},
  {ratio:'4:3',width:1440,height:1080},
  {ratio:'3:4',width:1080,height:1440},
  {ratio:'1:1',width:1080,height:1080}
]

export function fitCover(sw,sh,{width,height}) {
  if(!(sw>0 && sh>0)) throw Error('封面尺寸无效')
  const scale=Math.min(width/sw,height/sh)
  const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale))
  return [Math.floor((width-w)/2),Math.floor((height-h)/2),w,h]
}

export function paintCover(canvas,source,size) {
  const rect=fitCover(source.naturalWidth||source.width,source.naturalHeight||source.height,size)
  canvas.width=size.width
  canvas.height=size.height
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#000'
  ctx.fillRect(0,0,size.width,size.height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(source,...rect)
}
export const coverFile=({ratio})=>'cover-'+ratio.replace(':','x')+'.png'
export function packCovers(images) {
  if(images.length!==coverSizes.length) throw Error('封面数量不完整')
  const files=Object.fromEntries(coverSizes.map((size,i)=>[coverFile(size),images[i]]))
  return zipSync(files,{level:0})
}
