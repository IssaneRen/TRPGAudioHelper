// The original workbench exported square frames. Never infer a new aspect from a character ID.
export const frameFormats = [
  {id:'classic',label:'原版竖屏',width:1080,height:1630},
  {id:'3:4',label:'3:4',width:1080,height:1440},
  {id:'9:16',label:'9:16',width:1080,height:1920},
  {id:'1:1',label:'1:1',width:1080,height:1080},
  {id:'16:9',label:'16:9',width:1920,height:1080},
  {id:'4:3',label:'4:3',width:1440,height:1080}
]
// Verified Remotion deliveries predate aspect metadata. Match the release, never a title,
// and keep this out of the locked document so it still hashes to the original digest.
const portraitDeliveries = new Set([
  'ba20efbb6fcc9105cd75fdf4ac0228cbee82968ab76ad9d96750af2e138a42e2',
  'bedb9671d58a0d4e87d2db5bedc2617616d7eae64d22f2d4a03a738bdc9f06a6',
  '3a6122de6ea1881d131ed76f1950f74b7d9939204a980daa7e9e6d49cee88ab5'
])
export const frameAspect = script => script.aspect ?? (portraitDeliveries.has(script.lock?.videoHash)?'classic':'1:1')
export function frameSize(script,shortEdge=1080) {
  const format=frameFormats.find(f=>f.id===frameAspect(script))
  if(!format || !Number.isFinite(shortEdge) || shortEdge<2) throw Error('画幅或分辨率无效')
  const even=n=>2*Math.round(n*shortEdge/2160)
  return {width:even(format.width),height:even(format.height)}
}

// One logical unit system for both Canvas implementations. Keep text and strokes isotropic.
export function layoutFor(width,height) {
  const unit=Math.min(width,height)/1000
  const w=width<=height?1000:width/unit,h=height<=width?1000:height/unit
  const wide=width>height, tall=height>width
  const extra=h-1000
  const chartTop=326+extra*.085
  const chartBottom=676+extra*.74
  const chartRight=wide?Math.min(1010,w*.56):773
  return {w,h,unit,wide,tall,extra,chartTop,chartBottom,chartRight,
    panelY:716+.74*extra,panelHeight:188+.21*extra}
}
