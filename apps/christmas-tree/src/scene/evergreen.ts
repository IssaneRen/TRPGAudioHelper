import * as THREE from 'three'
import { paletteFor, radiusAt, rng, smooth, srgb, tau } from './shared'

const growShader = `
  uniform float time, bloom, spread, shade;
  float sprout(float y) {
    return smoothstep(0.0,.32,bloom*1.32 - (y+3.56)/7.46);
  }
  vec3 unfold(vec3 p,float seed) {
    float a = sprout(p.y);
    float angle = (1.0-a)*(4.0+seed*.42);
    p.xz = mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz*a;
    p.y = mix(-3.57,p.y,a);
    float r = 1.2 + 3.1*fract(seed*13.75);
    float h = 6.36*seed + time*.084;
    vec3 field = vec3(cos(h)*r, 7.95*(fract(seed*31.346)-.5) + .23*sin(time*.7+seed), sin(h)*r);
    return mix(p,field,spread);
  }
`

const lampShader = `
  varying vec4 paint;
  varying float style;
  void main() {
    vec2 p = abs(gl_PointCoord*2.0-1.0);
    float d = length(p);
    if (d>1.) discard;
    float ray = pow(max(0.,1.0-min(p.x,p.y)*18.),4.)*pow(1.-d,2.);
    float hot = 1.-smoothstep(.016,.119,d);
    float glow = exp(-d*6.2)*.76 + exp(-d*2.8)*.23 - .015;
    float light = style < .5 ? pow(1.-d,1.3) : glow + hot*.71;
    if (style>1.5) light+=ray*.95;
    gl_FragColor = vec4(mix(paint.rgb,vec3(1.),hot*.73),paint.a*light);
  }
`

// Each branch carries smaller offshoots with tapered, double-sided needles.
// The glowing points share the same branch tips as the foliage.
function sampleTree() {
  const rand = rng(516)
  const vertices: number[] = [], colors: number[] = [], sparks: number[] = [], lamps: number[] = []
  const baubles: THREE.Vector3[] = []
  const bell = (p: THREE.Vector3,size: number,kind: number) => {
    sparks.push(p.x,p.y,p.z)
    lamps.push(size,kind,rand()*89.4,rand())
  }
  for (let layer=0;layer<=10;layer++) {
    const level = -3.1+layer*.565
    const radius = radiusAt(level)
    const count = Math.round(8+radius*6.3)
    for (let j=0;j<count;j++) {
      const a = tau*(j+rand()*.38)/count + layer*2.4
      const out = new THREE.Vector3(Math.sin(a),0,Math.cos(a))
      const tangent = new THREE.Vector3(-out.z,0,out.x)
      const y = level+(rand()-.5)*.24
      const length = radius*(.83+.22*rand())
      const width = length*tau/count*.84
      const offset = rand()-.5
      const height = .73+.29*length
      for (let k=0;k<19;k++) {
        const t = k/19
        const stem = out.clone().multiplyScalar(t*length).addScaledVector(tangent,offset*.3*t)
        stem.y = y + height*(1-t)**1.32 - Math.sin(t*Math.PI)*.13
        for (const dir of [-1,1]) {
          const tip = out.clone().multiplyScalar((.27 + .11*radius)*(1-t*.63))
          tip.addScaledVector(tangent,dir*width*(1-t**1.65)*(.65+rand()*.45))
          tip.y = -.05 + .13*rand() + .15*t
          const seed = rand()*40
          for (let n=0;n<12;n++) {
            const s = n/12
            const base = stem.clone().addScaledVector(tip,s)
            const end = base.clone().addScaledVector(out,.045+rand()*.13)
            end.addScaledVector(tangent,(rand()-.5)*.23+dir*.055)
            end.y += .185*rand()-.055
            const flare = .012+.024*rand()
            vertices.push(base.x,base.y,base.z,base.x+tangent.x*flare,base.y+flare,base.z+tangent.z*flare,end.x,end.y,end.z)
            const lum = .17*t + s*.12 + rand()*.21
            colors.push(lum*.28,seed,lum*.61,seed,lum+.3,seed)
            if (rand()<.15) bell(end,.019+rand()*.068,0)
            if (rand()<.012) bell(end,.085+rand()*.23,1)
          }
        }
      }
    }
    const balls = Math.floor(1+radius*4.4)
    for (let i=0;i<balls;i++) {
      const a = tau*(i+rand()*.56)/balls+layer*1.95
      const r = radius*.983+.07
      baubles.push(new THREE.Vector3(r*Math.sin(a),level+.03+rand()*.27,r*Math.cos(a)))
    }
  }
  // Each strand ascends independently of the tree's uneven branches.
  for (let j=0;j<1650;j++) {
    const t = j/1650
    const a = t*tau*5.7+.1
    const y = -3.06 + t*6.23 - .19*Math.cos(a+.64)
    const r = radiusAt(y)+.105
    const p = new THREE.Vector3(r*Math.sin(a),y,r*Math.cos(a))
    bell(p,.056,0)
    if(j%9===0) bell(p,.38+rand()*.29,j%27===0?2:1)
    if(j%4===0) {
      const rr = r+.04+rand()*.19
      p.set(rr*Math.sin(a),y+rand()*.28-.14,rr*Math.cos(a))
      bell(p,.035+rand()*.078,0)
    }
  }
  return {vertices,colors,sparks,lamps,baubles}
}

export function evergreen() {
  const {vertices,colors,sparks,lamps,baubles} = sampleTree()
  const group = new THREE.Group()
  const u = {
    time:{value:0}, bloom:{value:0}, spread:{value:0}, shade:{value:1}, px:{value:1},
    base:{value:new THREE.Color()}, needle:{value:new THREE.Color()}, tip:{value:new THREE.Color()},
    warm:{value:new THREE.Color()}, spark:{value:new THREE.Color()},
  }
  const solid = new THREE.BufferGeometry()
  solid.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  solid.setAttribute('leaf',new THREE.Float32BufferAttribute(colors,2))
  const mesh = new THREE.Mesh(solid,new THREE.ShaderMaterial({
    uniforms:u, side:THREE.DoubleSide,
    vertexShader:growShader+`
      attribute vec2 leaf;
      uniform vec3 base,needle,tip;
      varying vec3 tint;
      void main() {
        vec3 pos = unfold(position,leaf.y);
        float illumination = .67+.28*cos(position.y*2.7+position.z*1.2+position.x);
        float f = leaf.x;
        tint = mix(base,needle,pow(f,1.5))*illumination;
        tint += tip*.39*pow(f,4.)*(.55+.45*sin(leaf.y*4.));
        tint *= shade*(1.-spread*.6);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }
    `,
    fragmentShader:`
      varying vec3 tint;
      void main(){gl_FragColor=vec4(tint,1.);}
    `,
  }))
  mesh.frustumCulled=false
  group.add(mesh)

  const glow = new THREE.BufferGeometry()
  glow.setAttribute('position', new THREE.Float32BufferAttribute(sparks,3))
  glow.setAttribute('lamp', new THREE.Float32BufferAttribute(lamps,4))
  const glints = new THREE.Points(glow,new THREE.ShaderMaterial({
    uniforms:u, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:growShader+`
      uniform float px;
      uniform vec3 warm,spark;
      attribute vec4 lamp;
      varying vec4 paint;
      varying float style;
      void main() {
        vec3 pos = unfold(position,lamp.z);
        vec4 mvPosition = modelViewMatrix*vec4(pos,1.);
        float pulse = .8 + .2*sin(time*(1.7+lamp.w*1.8)+lamp.z);
        float a = sprout(position.y);
        float d = clamp(1.+(mvPosition.z+17.)*.17,.36,1.);
        float density=1.-.38*smoothstep(1.9,3.22,position.y)*(1.-spread);
        paint=vec4(mix(warm,spark,lamp.w),a*shade*pulse*d*(lamp.y<.5?.99:1.13)*density);
        style=lamp.y;
        gl_Position=projectionMatrix*mvPosition;
        gl_PointSize=max(1.,px*lamp.x*(pulse+.17));
      }
    `,
    fragmentShader:lampShader,
  }))
  glints.frustumCulled=false
  glints.renderOrder=2
  group.add(glints)

  const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(1,18,14),new THREE.MeshPhongMaterial({
    specular:0xffecd2, shininess:54,
  }),baubles.length)
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(.27,.33,.44,8),new THREE.MeshPhongMaterial({
    color:0xe6ac45, shininess:18, specular:0xffdfa8,
  }),baubles.length)
  spheres.frustumCulled=caps.frustumCulled=false
  group.add(spheres,caps)

  const rand = rng(4129)
  const orbs = baubles.map(origin => {
    const angle = rand()*tau, r = 1+rand()*3
    return {
      origin, scale:.067+rand()*.089,
      target:new THREE.Vector3(r*Math.cos(angle),rand()*6.5-3.25,r*Math.sin(angle)),
    }
  })
  const orb = new THREE.Object3D()
  function theme(name: string) {
    const palette = paletteFor(name)
    u.base.value.copy(srgb(palette.base))
    u.needle.value.copy(srgb(palette.needles))
    u.tip.value.copy(srgb(palette.tips))
    u.warm.value.copy(srgb(palette.light))
    u.spark.value.copy(srgb(palette.spark))
    orbs.forEach((_,i) => spheres.setColorAt(i,new THREE.Color(palette.ornaments[i%4])))
    spheres.instanceColor!.needsUpdate=true
  }
  return {
    group,theme,
    frame(time: number,bloom: number,spread: number,shade: number,px: number) {
      u.time.value=time
      u.bloom.value=bloom
      u.spread.value=spread
      u.shade.value=shade
      u.px.value=px
      mesh.visible=spread<.98
      spheres.material.color.setScalar(shade)
      orbs.forEach(({origin,target,scale},i) => {
        const s = scale*smooth((bloom*1.32-(origin.y+3.56)/7.46)/.32)
        orb.position.copy(origin).lerp(target,spread)
        orb.scale.setScalar(s)
        orb.updateMatrix()
        spheres.setMatrixAt(i,orb.matrix)
        orb.position.y+=s
        orb.updateMatrix()
        caps.setMatrixAt(i,orb.matrix)
      })
      spheres.instanceMatrix.needsUpdate=caps.instanceMatrix.needsUpdate=true
    },
  }
}
