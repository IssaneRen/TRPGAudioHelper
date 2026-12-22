import * as THREE from 'three'
import { evergreen } from './evergreen'
import { effects } from './effects'
import { detailLimit, presents } from './presents'
import { attachment, revealTime, spotlightPlan, steps } from './choreography'
import { clamp, disposeObject, radiusAt, smooth, tau, type Gift, type SceneOptions } from './shared'

export type { Gift, SceneOptions }

type Show = {
  start: number
  winner: Gift
  order: string[]
  cast: string[]
  index: number
  opened: boolean
  done: () => void
}

export function createScene(host: HTMLElement, options: SceneOptions) {
  const reduced = options.reducedMotion
  const scene = new THREE.Scene()
  const renderer = new THREE.WebGLRenderer({
    antialias:true, alpha:true, powerPreference:'high-performance',
  })
  const canvas = renderer.domElement
  Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',touchAction:'none',cursor:'grab'})
  canvas.setAttribute('aria-label','旋转圣诞树，点击礼盒查看送礼人')
  canvas.setAttribute('role','img')
  host.appendChild(canvas)
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,50)
  camera.position.set(0,2,17)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  let pixelRatio = Math.min(window.devicePixelRatio || 1,1.85)
  let px = 90, worldH = 8.6, worldW = 8.6
  function resize() {
    const w = Math.max(1,host.clientWidth), h = Math.max(1,host.clientHeight)
    worldH = Math.max(8.56,6.52*h/w)
    worldW = worldH*w/h
    px = pixelRatio*h/worldH
    camera.left=-worldW/2
    camera.right=worldW/2
    camera.top=worldH/2
    camera.bottom=-worldH/2
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(w,h,false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  const sky = new THREE.HemisphereLight(0xfff6e7,0xffb882,1.15)
  const key = new THREE.DirectionalLight(0xffeccb,2.22)
  const edge = new THREE.DirectionalLight(0x9de8ff,2.05)
  key.position.set(4.5,7,5)
  edge.position.set(-4,3,-4)
  const tree = evergreen()
  const lights = effects()
  scene.add(tree.group,lights.root,sky,key,edge)
  let theme = options.theme
  let gifts = options.gifts
  let batch = presents(gifts)
  let detail: ReturnType<typeof presents> | undefined
  let slots = gifts.map((_,i)=>attachment(i,gifts.length))
  scene.add(batch.root)
  tree.theme(theme)
  lights.theme(theme)
  let disposed=false, lost=false, frameId=0
  let open=false, spread=0, angle=0, speed=0, started=0, last=0, clock=0
  let focused: Gift | null=null, focusProgress=0, returning=''
  let show: Show | null=null
  let next: {theme:string;gifts:Gift[]} | undefined
  const arrivals = new Map<string,number>()
  const projected = new THREE.Vector3()
  const positions = new Map<string,THREE.Vector3>()
  const spotlight = new THREE.Vector3()
  const spotTarget = new THREE.Vector3()
  const center = new THREE.Vector3(0,.23,5)
  const orbit = new THREE.Vector3()
  const fingers = new Map<number,THREE.Vector2>()
  let pressed=0, distance=0, zoom=1
  let slowFrames=0
  function closeup(items: Gift[]) {
    detail?.dispose()
    detail=undefined
    if (items.length && gifts.length>detailLimit) {
      detail=presents(items)
      scene.add(detail.root)
    }
  }

  function pick(x: number,y: number,nearest: boolean) {
    let candidate: Gift|null=null
    let best=nearest ? Infinity : .54
    for (const gift of gifts) {
      const p = positions.get(gift.id)
      if (!p || (p.z<0 && spread<.6 && Math.abs(p.x)<radiusAt(p.y))) continue
      projected.copy(p).project(camera)
      const d = Math.hypot(((projected.x+1)/2-x)*worldW, ((1-projected.y)/2-y)*worldH)/zoom
      if (d<best) { candidate=gift; best=d }
    }
    return candidate
  }
  function release() {
    if (!focused) return
    returning=focused.id
    focused=null
    options.onFocus?.(null)
  }
  function focus(x: number,y: number,nearest=true) {
    if (show || focused) return
    focused=pick(x,y,nearest)
    if (focused) {
      if (focused.id!==returning) focusProgress=0
      returning=''
      closeup([focused])
      options.onFocus?.(focused)
    }
  }
  function scatter(value: boolean) {
    if (show) return
    release()
    if (value===open) return
    open=value
    options.onScatter?.(open)
  }
  function rotate(delta: number) {
    if (!show && !focused) angle+=delta
  }
  function down(e: PointerEvent) {
    if (show || e.button!==0) return
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,new THREE.Vector2(e.clientX,e.clientY))
    canvas.style.cursor='grabbing'
    pressed=e.timeStamp
    distance=fingers.size>1 ? 100 : 0
    speed=0
  }
  function move(e: PointerEvent) {
    const prev = fingers.get(e.pointerId)
    if (!prev || show) return
    const dx=e.clientX-prev.x, dy=e.clientY-prev.y
    distance+=Math.hypot(dx,dy)
    if (fingers.size===2) {
      const [a,b]=fingers.values()
      const d=a.distanceTo(b)
      prev.set(e.clientX,e.clientY)
      if (d>2) zoom=THREE.MathUtils.clamp(zoom*a.distanceTo(b)/d,.8,1.75)
    } else {
      prev.set(e.clientX,e.clientY)
      const delta=dx/Math.max(100,canvas.clientWidth)*4.4
      rotate(delta)
      if (!reduced) speed=THREE.MathUtils.clamp(delta*20,-2,2)
    }
  }
  function up(e: PointerEvent) {
    if (!fingers.delete(e.pointerId) || fingers.size>0) return
    canvas.style.cursor='grab'
    if (show || e.type!=='pointerup' || distance>8 || e.timeStamp-pressed>500) return
    if (focused) return release()
    const rect=canvas.getBoundingClientRect()
    const x=(e.clientX-rect.left)/rect.width, y=(e.clientY-rect.top)/rect.height
    focus(x,y,false)
    if (!focused) scatter(!open)
  }
  function wheel(e: WheelEvent) {
    if (show || focused || !e.ctrlKey) return
    e.preventDefault()
    zoom=THREE.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.008),.8,1.75)
  }
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointermove',move)
  canvas.addEventListener('pointerup',up)
  canvas.addEventListener('pointercancel',up)
  canvas.addEventListener('wheel',wheel,{passive:false})

  function update(newTheme: string, newGifts: Gift[]) {
    if (disposed) return
    if (show) {
      next={theme:newTheme,gifts:newGifts}
      return
    }
    if (newTheme!==theme) {
      theme=newTheme
      tree.theme(theme)
      lights.theme(theme)
    }
    if (gifts.length===newGifts.length && gifts.every((g,i) => {
      const n=newGifts[i]
      return g.id===n.id && g.sender.avatar===n.sender.avatar && g.sender.nickname===n.sender.nickname
    })) return
    if (focused && !newGifts.some(g => g.id===focused!.id)) release()
    const previous = new Set(gifts.map(g=>g.id))
    for (const g of newGifts) {
      if (!previous.has(g.id)) arrivals.set(g.id,clock)
    }
    batch.dispose()
    gifts=newGifts
    slots=gifts.map((_,i)=>attachment(i,gifts.length))
    batch=presents(gifts)
    closeup(focused?[focused]:[])
    scene.add(batch.root)
    positions.clear()
  }
  function draw(gift: Gift, eligibleIds: string[]) {
    if (show || disposed || lost) return Promise.resolve()
    release()
    returning=''
    focusProgress=0
    if (!gifts.some(g => g.id===gift.id)) update(theme,[...gifts,gift])
    scatter(false)
    arrivals.clear()
    zoom=1
    const byId = new Map(gifts.map(g => [g.id,g]))
    const plan=spotlightPlan(eligibleIds.filter(id=>byId.has(id)),gift.id)
    closeup(plan.cast.map(id=>byId.get(id)!))
    return new Promise<void>(done => {
      show={start:performance.now(),winner:gift,...plan,index:-1,opened:false,done}
    })
  }
  function finish() {
    if (!show) return
    const {winner,done}=show
    show=null
    const pending=next
    next=undefined
    if (!disposed && !lost) update(pending?.theme || theme,(pending?.gifts || gifts).filter(g => g.id!==winner.id))
    done()
  }

  function stagePresents(bloom: number,dt: number,elapsed: number) {
    const {box,top}=batch
    const fan=show ? smooth(elapsed/.47) : 0
    const flight=show ? smooth((elapsed-2.51)/.81) : 0
    const lift=show ? smooth((elapsed-3.4)/.66) : 0
    const n=gifts.length
    const scale=Math.min(.72,1.9/Math.sqrt(Math.max(1,n)))
    let selected: string | undefined
    if (show) {
      const index=Math.max(0,steps.filter(t => t<=elapsed).length-1)
      selected=show.order[index]
      if (show.index!==index) {
        show.index=index
        if (!reduced) options.onTick?.()
      }
      if (!show.opened && elapsed>3.4) {
        show.opened=true
        lights.launch(clock)
        options.onOpen?.()
      }
    }
    if (focused) focusProgress=reduced?1:clamp(focusProgress+dt*2.5)
    if (returning) {
      focusProgress=reduced?0:clamp(focusProgress-dt*2.8)
      if (!focusProgress) { returning='';closeup([]) }
    }
    for (let i=0;i<n;i++) {
      const gift=gifts[i]
      const [az,y]=slots[i]
      const a=az+angle
      const r=radiusAt(y)+.25
      const arrival=arrivals.get(gift.id)
      const entry=arrival===undefined || reduced ? 1 : smooth((clock-arrival)/.92)
      if (entry===1) arrivals.delete(gift.id)
      const grow=smooth((bloom*1.32-(y+3.56)/7.46)/.32)
      const picked=gift.id===selected
      const main=show?.winner.id===gift.id
      const featured=gift.id===focused?.id || gift.id===returning
      const f=main?flight:featured?smooth(focusProgress):0
      const slot=show ? show.cast.indexOf(gift.id) : featured ? 0 : -1
      const b=tau*i/n+.38*angle
      box.position.set(Math.sin(a)*r,y+.042*Math.sin(clock*1.81+i),Math.cos(a)*r)
      orbit.set(2.35*Math.sin(b),2.55*Math.cos(b),.68*Math.cos(b*3)+1.26)
      if (n===1) orbit.set(0,0,3.6)
      box.position.lerp(orbit,spread)
      if (show && slot>=0) {
        const phi=tau*slot/show.cast.length+.21*Math.sin(elapsed*.92)
        orbit.set(2.04*Math.sin(phi),2.05*Math.cos(phi),3.4)
        if (show.cast.length===1) orbit.set(.94*Math.sin(elapsed*2.56),.43*Math.cos(elapsed*2.56),3.4)
        box.position.lerp(orbit,fan)
      }
      if (entry<1) {
        box.position.lerp(center,1-entry)
        box.position.y+=Math.sin(entry*Math.PI)*.74
      }
      box.position.lerp(center,f)
      box.position.y+=Math.sin(f*Math.PI)*.54-lift*.88*(main?1:0)
      box.position.z+=picked ? .27 : 0
      if (picked) spotTarget.copy(box.position)
      const wiggle=reduced ? 0 : .075*Math.sin(clock*1.7+i)
      box.rotation.set(.08+f*.13,Math.sin(a)*.36*(1-f)+f*.31+wiggle,wiggle*.65)
      if (main && !reduced) box.rotation.y+=tau*flight
      const accent=show && slot>=0 ? Math.min(.79,2.02/Math.sqrt(show.cast.length)) : scale
      const bump=picked ? .16*(1-f) : 0
      const size=THREE.MathUtils.lerp(THREE.MathUtils.lerp(scale,accent,fan)+bump,2.48,f)
      box.scale.setScalar(Math.max(.0001,size*grow*(1+(1-entry)*1.35)))
      top.position.set(0,0,0)
      top.rotation.set(0,0,0)
      if (main) {
        top.position.set(.62*lift,lift*.98,-lift*.31)
        top.rotation.set(-lift*.81,0,-lift*.48)
      }
      if (detail && slot>=0) {
        detail.box.position.copy(box.position)
        detail.box.rotation.copy(box.rotation)
        detail.box.scale.copy(box.scale)
        detail.top.position.copy(top.position)
        detail.top.rotation.copy(top.rotation)
        detail.place(slot)
        box.scale.setScalar(.0001)
      }
      batch.place(i)
      let point=positions.get(gift.id)
      if (!point) { point=new THREE.Vector3(); positions.set(gift.id,point) }
      point.copy(box.position)
    }
    batch.commit()
    detail?.commit()
    if (show) spotlight.lerp(spotTarget,flight>0?1:1-Math.exp(-dt*29))
    lights.spotlight(spotlight,show ? fan*(1-flight*.82) : 0,lift)
  }

  function render(now: number) {
    if (disposed || lost || document.hidden) return
    if (!started) started=now
    const frame=last ? now-last : 16
    last=now
    const dt=Math.min(frame/1000,.064)
    if (frame>38 && frame<150 && !show) slowFrames++
    else slowFrames=Math.max(0,slowFrames-1)
    if (slowFrames>28 && pixelRatio>1) {
      pixelRatio=Math.max(1,pixelRatio-.3)
      resize()
      slowFrames=0
    }
    if (!reduced || show) clock+=dt
    if (!show && !focused && !fingers.size && !reduced) {
      angle+=dt*(.117+speed)
      speed*=Math.exp(-dt*4)
    }
    spread=THREE.MathUtils.damp(spread,open?1:0,reduced?1000:4.6,dt)
    const elapsed=show ? (reduced ? revealTime : Math.max(0,(now-show.start)/1000)) : 0
    const bloom=reduced || show ? 1 : clamp((now-started)/1840)
    const shade=show ? 1-.77*smooth(elapsed/.41) : focused ? 1-.59*smooth(focusProgress) : 1
    camera.zoom=zoom
    camera.updateProjectionMatrix()
    tree.group.rotation.y=angle
    tree.frame(clock,bloom,spread,shade,px*zoom)
    lights.frame(clock,bloom,spread,shade,px*zoom)
    stagePresents(bloom,dt,elapsed)
    renderer.render(scene,camera)
    if (show && elapsed>=revealTime) finish()
    frameId=requestAnimationFrame(render)
  }
  function resume() {
    cancelAnimationFrame(frameId)
    last=0
    if (!document.hidden && !lost && !disposed) frameId=requestAnimationFrame(render)
  }
  function contextLost(e: Event) {
    e.preventDefault()
    lost=true
    finish()
    resume()
    options.onUnavailable?.()
  }
  function restored() { lost=false; resume() }
  canvas.addEventListener('webglcontextlost',contextLost)
  canvas.addEventListener('webglcontextrestored',restored)
  document.addEventListener('visibilitychange',resume)
  resume()
  function dispose() {
    if (disposed) return
    disposed=true
    finish()
    cancelAnimationFrame(frameId)
    observer.disconnect()
    document.removeEventListener('visibilitychange',resume)
    canvas.removeEventListener('webglcontextlost',contextLost)
    canvas.removeEventListener('webglcontextrestored',restored)
    canvas.removeEventListener('pointerdown',down)
    canvas.removeEventListener('pointermove',move)
    canvas.removeEventListener('pointerup',up)
    canvas.removeEventListener('pointercancel',up)
    canvas.removeEventListener('wheel',wheel)
    detail?.dispose()
    batch.dispose()
    disposeObject(scene)
    renderer.dispose()
    canvas.remove()
  }
  return {update,draw,dispose,scatter,rotate,focus,release,celebrate:() => lights.launch(clock)}
}
