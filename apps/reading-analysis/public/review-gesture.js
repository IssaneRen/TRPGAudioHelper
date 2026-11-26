const clamp = x => Math.max(0, Math.min(1, x))

export function reviewGesture(available, vote) {
  const paper=document.querySelector('#paper'), end=document.querySelector('#end')
  const panel=document.querySelector('#decision'), card=document.querySelector('#card')
  const direction=document.querySelector('#direction'), hint=direction.textContent
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let progress=0, open=false, animation=0, geometry, origin, touch, pointer, wheelTimer
  const distance=()=>Math.min(220,Math.max(135,innerHeight*.24))
  const atEnd=()=>end.getBoundingClientRect().bottom<=innerHeight+4

  function prepare() {
    if(!panel.hidden)return
    origin={y:window.scrollY,focus:document.activeElement}
    panel.hidden=false
    const to=card.getBoundingClientRect(), from=paper.getBoundingClientRect()
    const top=Math.max(0,from.top), bottom=Math.min(innerHeight,from.bottom)
    geometry={y:(top+bottom)/2-to.top-to.height/2, x:(from.left+from.right)/2-to.left-to.width/2,
      sx:from.width/to.width, sy:Math.max(.4,(bottom-top)/to.height)}
  }
  function draw(value) {
    progress=clamp(value)
    const remaining=1-progress
    const bend=reduced.matches?0:Math.sin(progress*Math.PI)
    panel.style.setProperty('--amount',progress)
    panel.style.setProperty('--content',clamp((progress-.38)/.62))
    card.style.borderRadius=(6+38*bend)+'% '+(6+38*bend)+'% '+(5+72*bend)+'% '+(5+72*bend)+'% / '+(5+29*bend)+'% '+(5+29*bend)+'% '+(5+62*bend)+'% '+(5+62*bend)+'%'
    if(!reduced.matches){
      card.style.transform='translate('+geometry.x*remaining+'px,'+geometry.y*remaining+'px) scale('+((1+(geometry.sx-1)*remaining)*(1-.18*bend))+','+(1+(geometry.sy-1)*remaining)+')'
    }
    paper.style.opacity=String(1-progress)
  }
  function finish(target) {
    open=Boolean(target);panel.dataset.open=String(open)
    paper.inert=open
    if(open){card.focus({preventScroll:true});return}
    panel.hidden=true;panel.removeAttribute('data-open')
    paper.style.removeProperty('opacity');card.style.removeProperty('transform');card.style.removeProperty('border-radius')
    if(origin && document.activeElement && panel.contains(document.activeElement))origin.focus?.focus?.({preventScroll:true})
    if(origin && Math.abs(window.scrollY-origin.y)>1)window.scrollTo({top:origin.y,behavior:'instant'})
    origin=null
  }
  function settle(target) {
    cancelAnimationFrame(animation);clearTimeout(wheelTimer)
    if(target)prepare()
    if(panel.hidden)return
    panel.dataset.open='false'
    const from=progress, start=performance.now()
    const duration=reduced.matches?0:300*Math.abs(target-from)
    function step(now) {
      const t=duration?clamp((now-start)/duration):1
      draw(from+(target-from)*(1-(1-t)**3))
      if(t<1)animation=requestAnimationFrame(step)
      else finish(target)
    }
    step(start)
  }
  function interrupt() {cancelAnimationFrame(animation);clearTimeout(wheelTimer)}
  function clearHorizontal() {
    card.style.removeProperty('translate');card.style.removeProperty('rotate')
    direction.textContent=hint
  }
  function reset() {
    interrupt();touch=null;pointer=null;open=false;progress=0;origin=null;clearHorizontal()
    finish(0)
  }
  document.querySelector('#finish').onclick=()=>{if(available())settle(1)}
  document.querySelector('#back').onclick=()=>settle(0)

  // 阅读区继续使用原生滚动。只有从文末开始的下一次上拉才接管手势。
  window.addEventListener('touchstart',e=>{
    touch=null
    if(!available() || open || !panel.hidden || !atEnd() || e.touches.length!==1 || getSelection()?.toString())return
    if(e.target.closest('button,a,input,select,textarea,summary,iframe'))return
    touch={x:e.touches[0].clientX,y:e.touches[0].clientY,active:false}
  },{passive:true})
  window.addEventListener('touchmove',e=>{
    if(!touch)return
    if(e.touches.length!==1){if(touch.active)settle(0);touch=null;return}
    const dy=touch.y-e.touches[0].clientY, dx=touch.x-e.touches[0].clientX
    if(!touch.active){
      if(Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)){touch=null;return}
      if(dy<=6 || !atEnd())return
      interrupt();prepare();touch.active=true
    }
    if(e.cancelable)e.preventDefault()
    draw(dy/distance())
  },{passive:false})
  window.addEventListener('touchend',()=>{if(touch?.active)settle(progress>=.4?1:0);touch=null})
  window.addEventListener('touchcancel',()=>{if(touch?.active)settle(0);touch=null})

  // 在整张评价层上区分下拉与横滑，一次手势只执行一种操作。
  panel.addEventListener('pointerdown',e=>{
    if(!available() || !open || !e.isPrimary || e.button!==0 || e.target.closest('button,a'))return
    interrupt();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,axis:null}
    panel.setPointerCapture(e.pointerId)
  })
  function verdict(dx){return dx < -Math.min(132,card.clientWidth*.38)?'ai':dx < -42?'dislike':dx>42?'like':''}
  panel.addEventListener('pointermove',e=>{
    if(!pointer||pointer.id!==e.pointerId)return
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
    if(!pointer.axis){
      if(Math.max(Math.abs(dx),Math.abs(dy))<7)return
      pointer.axis=Math.abs(dy)>Math.abs(dx)?'vertical':'horizontal'
    }
    if(pointer.axis==='vertical')draw(1-Math.max(0,dy)/distance())
    else {
      card.style.translate=dx*.43+'px';card.style.rotate=dx*.035+'deg'
      direction.textContent=({like:'喜欢',dislike:'不喜欢',ai:'AI 味太重'})[verdict(dx)]||hint
    }
  })
  function endPointer(e,cancelled) {
    if(!pointer || pointer.id!==e.pointerId)return
    const action=pointer.axis;const choice=verdict(e.clientX-pointer.x)
    pointer=null;clearHorizontal()
    if(action==='vertical')settle(!cancelled&&progress<=.6?0:1)
    else if(action==='horizontal'&&!cancelled&&choice)void vote(choice)
  }
  panel.addEventListener('pointerup',e=>endPointer(e,false))
  panel.addEventListener('pointercancel',e=>endPointer(e,true))
  window.addEventListener('wheel',e=>{
    if(!available() || touch || pointer || e.ctrlKey || Math.abs(e.deltaX)>Math.abs(e.deltaY) || getSelection()?.toString())return
    if(panel.hidden && (!atEnd() || e.deltaY<=0))return
    if(!panel.hidden && open && progress===1 && e.deltaY>=0){e.preventDefault();return}
    if(e.cancelable)e.preventDefault()
    interrupt();prepare()
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)
    draw(progress+delta/distance())
    wheelTimer=setTimeout(()=>settle(progress>=.5?1:0),100)
  },{passive:false})
  document.addEventListener('keydown',e=>{
    if(panel.hidden)return
    if(e.key==='Escape'){e.preventDefault();settle(0)}
    if(e.key==='Tab' && open){
      const last=document.querySelector('#back')
      if(e.shiftKey&&document.activeElement===card){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();card.focus()}
    }
  })
  return {reset}
}
