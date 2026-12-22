import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { disposeObject, tau, type Gift } from './shared'

const foil = 0xffbf49
const highlight = 0xffe8a4
const papers = [0xb81730, 0x037a69, 0x2a528c, 0xd55639]

// The ribbon twists around a spline. A small camber across its width catches the light.
function ribbon(points: number[][], width: number) {
  const path = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new THREE.Vector3(x,y,z)))
  const vertices: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= 24; i++) {
    const f = i / 24, t = path.getTangent(f), p = path.getPoint(f)
    const side = new THREE.Vector3(0, 0, 1).applyAxisAngle(t, Math.sin(f * tau) * .64)
    const up = t.clone().cross(side).normalize()
    for (let j = -1; j <= 1; j++) {
      const v = p.clone().addScaledVector(side, j * width * .5).addScaledVector(up, j === 0 ? .015 : 0)
      vertices.push(v.x,v.y,v.z)
      if (j !== 1 && i < 24) {
        const k = i * 3 + j + 1
        indices.push(k,k+3,k+1,k+3,k+4,k+1)
      }
    }
  }
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

// Bake the trim, knot and bow loops into two independent rigid parts.
function model(lid: boolean, coarse: boolean) {
  const parts: THREE.BufferGeometry[] = []
  function add(shape: THREE.BufferGeometry, color: number, x=0, y=0, z=0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.deleteAttribute('uv')
    g.translate(x,y,z)
    const n = g.getAttribute('position').count
    const values = new Float32Array(n * 3)
    const c = new THREE.Color(color)
    for (let i=0;i<n;i++) c.toArray(values, i*3)
    g.setAttribute('color', new THREE.BufferAttribute(values,3))
    parts.push(g)
  }
  function box(w: number,h: number,d: number,color: number,x=0,y=0,z=0,r=.018) {
    add(coarse ? new THREE.BoxGeometry(w,h,d) : new RoundedBoxGeometry(w,h,d,1,r),color,x,y,z)
  }
  // White vertex colors identify the paper for per-instance tinting.
  const paper = 0xffffff
  if (coarse) {
    if (lid) {
      box(1.08,.21,1.08,paper,0,.33)
      box(.17,.23,1.09,foil,0,.33)
      box(1.09,.23,.17,foil,0,.33)
      for (const s of [-1,1]) add(new THREE.OctahedronGeometry(.14).scale(1.72,1,1),foil,s*.21,.55)
    } else {
      box(1,.695,1,paper,0,-.045)
      box(.17,.69,1.02,foil,0,-.052)
      box(1.02,.69,.17,foil,0,-.052)
      add(new THREE.CircleGeometry(.28,12),highlight,0,-.08,.535)
    }
    return mergeGeometries(parts)
  }
  if (lid) {
    box(1.08,.21,1.08,paper,0,.33,0,.035)
    box(1.082,.023,1.082,foil,0,.255)
    box(.17,.223,1.098,foil,0,.33)
    box(1.098,.224,.17,foil,0,.33)
    for (const s of [-1,1]) {
      add(ribbon([[0,.49,0],[.29,.72,0],[.46,.69,-.055],[.44,.56,-.10],[.19,.49,-.04],[0,.5,0]],.185)
        .rotateY(s===1?-.28:Math.PI-.28),foil)
      add(ribbon([[0,.48,0],[.24,.52,.03],[.44,.47,0],[.56,.452,-.02],[.61,.29,-.04]],.14)
        .rotateY((s===1?0:Math.PI)-.9),0xf49b2c)
    }
    box(.22,.16,.24,highlight,0,.523,0,.073)
  } else {
    // Open cavity remains visible when the lid lifts away.
    box(1,.08,1,paper,0,-.365)
    for (const s of [-1,1]) {
      box(1,.695,.06,paper,0,-.045,.47*s)
      box(.06,.695,.9,paper,.47*s,-.045,0)
      box(.17,.69,.019,foil,0,-.052,.5*s)
      box(.019,.69,.17,foil,.5*s,-.052,0)
      box(.91,.021,.02,foil,0,.285,.445*s)
    }
    box(.885,.012,.885,0xffc352,0,-.32)
    add(new THREE.CylinderGeometry(.275,.275,.04,40).rotateX(Math.PI/2),0xb67024,0,-.08,.523)
    add(new THREE.TorusGeometry(.254,.018,6,40),highlight,0,-.08,.548)
  }
  return mergeGeometries(parts)
}

function avatarSheet(gifts: Gift[], coarse: boolean) {
  const senders = Array.from(new Map(gifts.map(g => [g.sender.id,g.sender])).values())
  const side = Math.max(1, Math.ceil(Math.sqrt(senders.length)))
  const tile = Math.min(coarse?64:256,Math.floor(2048 / side))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side * tile
  const ctx = canvas.getContext('2d')!
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const pending: HTMLImageElement[]=[]
  senders.forEach((s,i) => {
    const x = i%side*tile, y = Math.floor(i/side)*tile
    ctx.fillStyle = '#fcdf94'
    ctx.fillRect(x,y,tile,tile)
    ctx.font = 'bold ' + Math.round(tile*.54) + 'px serif'
    ctx.fillStyle = '#782632'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(Array.from(s.nickname || s.id)[0] || '✧',x+tile*.5,y+tile*.54)
    if (!s.avatar) return
    const image = new Image()
    image.crossOrigin='anonymous'
    image.onload = () => {
      const w = image.naturalWidth, h = image.naturalHeight, d = Math.min(w,h)
      ctx.drawImage(image,(w-d)/2,(h-d)/2,d,d,x,y,tile,tile)
      map.needsUpdate = true
    }
    pending.push(image)
    image.src = s.avatar
  })
  const slots = new Map(senders.map((s,i) => [s.id,i]))
  const coords: number[] = []
  for (const gift of gifts) {
    const i = slots.get(gift.sender.id)!
    coords.push(i%side,side-1-Math.floor(i/side))
  }
  const face = new THREE.CircleGeometry(.24,coarse?12:40).translate(0,-.08,.55)
  face.setAttribute('tile',new THREE.InstancedBufferAttribute(new Float32Array(coords),2))
  const paint = new THREE.MeshBasicMaterial({map})
  paint.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 tile;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv=(tile+0.02+0.96*vMapUv)/'+side+'.0;',
    )
  }
  paint.customProgramCacheKey = () => 'avatar-'+side
  return {
    face,paint,
    dispose() {
      pending.forEach(image => image.onload=null)
      map.dispose()
    },
  }
}

export const detailLimit = 32

export function presents(gifts: Gift[]) {
  const count = Math.max(1,gifts.length)
  const coarse = count>detailLimit
  const root = new THREE.Group()
  const surface = new THREE.MeshPhongMaterial({
    vertexColors:true, side:THREE.DoubleSide, shininess:46, specular:0x69524a,
  })
  surface.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', [
      '#include <color_vertex>',
      'if (color.b < 0.98) vColor.rgb = color.rgb;',
    ].join('\n'))
  }
  const body = new THREE.InstancedMesh(model(false,coarse), surface, count)
  const lid = new THREE.InstancedMesh(model(true,coarse), surface, count)
  const avatars = avatarSheet(gifts,coarse)
  const face = new THREE.InstancedMesh(avatars.face,avatars.paint,count)
  for (const m of [body,lid,face]) {
    m.frustumCulled=false
    m.count=gifts.length
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    root.add(m)
  }
  gifts.forEach(({id},i) => {
    const seed = Array.from(id).reduce((n,s) => n + s.charCodeAt(0),0)
    const c = new THREE.Color(papers[seed % papers.length])
    body.setColorAt(i,c)
    lid.setColorAt(i,c)
  })
  const box = new THREE.Object3D()
  const top = new THREE.Object3D()
  box.add(top)
  return {
    root,box,top,
    place(i: number) {
      box.updateMatrixWorld()
      body.setMatrixAt(i,box.matrixWorld)
      face.setMatrixAt(i,box.matrixWorld)
      lid.setMatrixAt(i,top.matrixWorld)
    },
    commit() {
      body.instanceMatrix.needsUpdate=lid.instanceMatrix.needsUpdate=face.instanceMatrix.needsUpdate=true
    },
    dispose() {
      disposeObject(root)
      avatars.dispose()
    },
  }
}
