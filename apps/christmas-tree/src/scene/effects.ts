import * as THREE from 'three'
import { clamp, paletteFor, rng, srgb, tau } from './shared'

function glow(size: number, rays=false) {
  const paint = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{tint:{value:srgb(0xffbc48)}, power:{value:1}},
    vertexShader:`
      varying vec2 v;
      void main(){
        v=2.*uv-1.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 v;
      uniform float power;
      uniform vec3 tint;
      void main() {
        float r = length(v);
        float core = exp(-r*5.)*.62 + exp(-r*r*13.)*.18;
        float beam = pow(1.-clamp(min(abs(v.x),abs(v.y))*30.,0.,1.),3.);
        float flare = ${rays ? 'beam' : '0.'}*max(0.,1.-r);
        gl_FragColor = vec4(mix(tint,vec3(1.),flare),power*(core+flare)*(1.-smoothstep(.7,1.,r)));
      }
    `,
  })
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size,size),paint)
  plane.renderOrder=3
  return plane
}

function star() {
  const points: number[] = [], colors: number[]=[]
  const border = (i: number) => {
    const a = Math.PI*.2*i
    const r = i%2===0?.49:.205
    return [r*Math.sin(a),r*Math.cos(a),0]
  }
  for (let i=0;i<10;i++) {
    points.push(0,0,.21,...border(i),...border(i+1))
    const bright = i%2===0
    colors.push(1,1,.96,1,bright?.85:.38,bright?.36:.05,1,bright?.68:.33,bright?.19:.03)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  return new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide, vertexColors:true}))
}

function fireworks() {
  const rand = rng(2617)
  const n = 738
  const particles = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(n*3),3)
  const colors=new Float32Array(n*3)
  const directions = Array.from({length:n},(_,i) => {
    const az = tau*rand(), h=2*rand()-1, r=Math.sqrt(1-h*h)
    srgb([0xffe785,0xff7d46,0xfffff3,0xffbfb5,0x8efadb][i%5]).toArray(colors,i*3)
    return new THREE.Vector3(r*Math.cos(az),h,r*Math.sin(az)).multiplyScalar(rand()*2.75+.66)
  })
  particles.setAttribute('position',pos)
  particles.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const material = new THREE.PointsMaterial({
    vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
  })
  const points = new THREE.Points(particles,material)
  points.frustumCulled=false
  points.renderOrder=5
  let start=-100
  return {
    points,
    launch(time: number) { start=time },
    frame(time: number,px: number) {
      const t = time-start
      points.visible=t>=0 && t<2.25
      if (!points.visible) return
      material.opacity=.95*(1-clamp((t-.42)/1.8))
      material.size=Math.max(1,.046*px*(1-t*.33))
      directions.forEach((v,i) => {
        const group = i%3
        const b = Math.max(0,t-.26*group)
        const f = (1-Math.exp(-b*3.3))*(group===0?1:.57)
        pos.setXYZ(i,(group===0?0:group===1?1.76:-1.7)+f*v.x,b>0?.58+group*.72+f*v.y-1.1*b*b:-20,6+f*v.z)
      })
      pos.needsUpdate=true
    },
  }
}

export function effects() {
  const root = new THREE.Group()
  const crown = new THREE.Group()
  const topper = star(), starGlow = glow(2.6,true)
  crown.position.set(0,3.62,1.15)
  crown.add(topper,starGlow)
  root.add(crown)
  const rings = new THREE.Group()
  rings.position.y=-3.48
  rings.rotation.x=-Math.PI*.5
  const baseLight = glow(6.42)
  baseLight.material.uniforms.power.value=.25
  rings.add(baseLight)
  const ringPaint = new THREE.MeshBasicMaterial({
    color:0xffdf8e, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
  })
  for (const r of [2.35,2.55,2.62]) {
    rings.add(new THREE.Mesh(new THREE.RingGeometry(r,r+(r===2.55?.017:.007),160),ringPaint))
  }
  const rand = rng(280)
  const dust = new Float32Array(950*3)
  for (let i=0;i<dust.length;i+=3) {
    const a = tau*rand(), r = 1.5+rand()*1.48
    dust[i]=r*Math.cos(a)
    dust[i+1]=r*Math.sin(a)
    dust[i+2]=rand()*.3
  }
  const ground = new THREE.BufferGeometry()
  ground.setAttribute('position',new THREE.BufferAttribute(dust,3))
  const glitter = new THREE.Points(ground,new THREE.PointsMaterial({
    color:0xffd992,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  }))
  rings.add(glitter)
  root.add(rings)

  const flakes = new THREE.BufferGeometry()
  const snowPos = new Float32Array(600*3)
  for (let i=0;i<snowPos.length;i++) snowPos[i]=rand()
  flakes.setAttribute('position',new THREE.BufferAttribute(snowPos,3))
  const snow = new THREE.Points(flakes,new THREE.ShaderMaterial({
    depthWrite:false, transparent:true, blending:THREE.AdditiveBlending,
    uniforms:{ t:{value:0},px:{value:1},shade:{value:1} },
    vertexShader:`
      uniform float t,px,shade;
      varying float light;
      void main(){
        vec3 a=position;
        a.x=(a.x-.5)*13.+.29*sin(t*.64+position.y*30.);
        a.y=11.*(fract(position.y-t*(.021+.047*position.z))-.5);
        a.z=(a.z-.5)*10.;
        light=shade*(.36+.44*pow(position.z,5.))*(.77+.22*sin(t*.8+position.x*30.));
        gl_PointSize=max(1.3,px*(.024+.072*pow(position.z,5.)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(a,1.);
      }
    `,
    fragmentShader:`
      varying float light;
      void main(){
        float r=length(gl_PointCoord*2.-1.);
        gl_FragColor=vec4(.9,.972,1.,light*(1.-smoothstep(0.,1.,r)));
      }
    `,
  }))
  snow.frustumCulled=false
  root.add(snow)

  // A real spot light on the box plus a softly feathered shaft visible in the air.
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
    uniforms:{power:{value:0}},
    transparent:true, blending:THREE.AdditiveBlending, depthWrite:false,
    vertexShader:`
      varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 v;
      uniform float power;
      void main(){
        float x=abs(v.x-.5)*2./(1.-v.y*.86);
        float a=(1.-smoothstep(.1,1.,x))*smoothstep(0.,.11,v.y)*(.47+v.y*.34);
        gl_FragColor=vec4(1.,.83,.45,a*power);
      }
    `,
  }))
  beam.renderOrder=4
  const spot = new THREE.SpotLight(0xffefd2,0,20,.17,.8,1.4)
  const flash = glow(2.4,true)
  flash.renderOrder=6
  const burst = fireworks()
  root.add(beam,spot,spot.target,flash,burst.points)
  return {
    root,
    theme(theme: string) {
      const {light,spark} = paletteFor(theme)
      starGlow.material.uniforms.tint.value.copy(srgb(light))
      baseLight.material.uniforms.tint.value.copy(srgb(light))
      ringPaint.color.set(light)
      glitter.material.color.set(spark)
      topper.material.color.set(0xffbf54)
    },
    launch:burst.launch,
    spotlight(point: THREE.Vector3, power: number, opening: number) {
      const reach = 5.45-point.y
      const dx = -.71*point.x
      beam.position.set(point.x+dx*.5,point.y+reach*.5-.24,point.z+.5)
      beam.scale.set(1.9,Math.hypot(reach,dx)+.69,1)
      beam.rotation.z=-Math.atan2(dx,reach)
      beam.material.uniforms.power.value=power*.85
      spot.position.set(point.x+dx,5.45,point.z+3.5)
      spot.target.position.copy(point)
      spot.intensity=power*34
      flash.position.copy(point)
      flash.position.z+=opening>0?1.85:-.26
      flash.position.y+=opening*.74
      flash.scale.setScalar(.97+opening*1.7)
      flash.material.uniforms.power.value=power+opening*1.4
      beam.visible=flash.visible=power>0 || opening>0
    },
    frame(time: number,bloom: number,spread: number,shade: number,px: number) {
      const c = clamp((bloom-.8)*5)*(1-spread)
      crown.scale.setScalar(c)
      topper.rotation.y=Math.sin(time*1.41)*.48
      topper.rotation.z=Math.sin(time*.7)*.047
      starGlow.material.uniforms.power.value=shade*(.48+Math.sin(time*1.8)*.11)
      rings.rotation.z=time*.16
      ringPaint.opacity=bloom*.42*shade
      glitter.material.opacity=bloom*.48*shade
      glitter.material.size=Math.max(1,px*.015)
      snow.material.uniforms.px.value=px
      snow.material.uniforms.t.value=time
      snow.material.uniforms.shade.value=shade
      burst.frame(time,px)
    },
  }
}
