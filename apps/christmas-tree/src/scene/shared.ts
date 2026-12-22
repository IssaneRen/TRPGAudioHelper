import * as THREE from 'three'
import type { Gift } from '../api'

export type { Gift }

export interface SceneOptions {
  theme: string
  gifts: Gift[]
  reducedMotion: boolean
  onFocus?: (gift: Gift | null) => void
  onScatter?: (open: boolean) => void
  onTick?: () => void
  onOpen?: () => void
  onUnavailable?: () => void
}

export const tau = Math.PI * 2
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export function smooth(x: number) {
  const v = clamp(x)
  return v * v * (3 - 2 * v)
}
export function rng(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function radiusAt(y: number) {
  return Math.max(0.14, (3.17 - y) * 0.414)
}

export function disposeObject(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>()
  const geometries = new Set<THREE.BufferGeometry>()
  root.traverse(item => {
    if (item instanceof THREE.InstancedMesh) item.dispose()
    if (item instanceof THREE.Mesh || item instanceof THREE.Points || item instanceof THREE.Line) {
      geometries.add(item.geometry)
      for (const m of [item.material].flat()) materials.add(m)
    }
  })
  materials.forEach(m => m.dispose())
  geometries.forEach(g => g.dispose())
  root.removeFromParent()
}

// Use the same palette for branch tips, ornament metals and light trails.
export const themes = {
  gold: {
    base: 0x062721, needles: 0x398969, tips: 0xcaaa54, light: 0xffc84f,
    spark: 0xfff1ba, ornaments: [0xda1534, 0xffb726, 0x9a0620, 0xffe8a7],
  },
  pink: {
    base: 0x472034, needles: 0xb95373, tips: 0xff9eaa, light: 0xff97be,
    spark: 0xffefd8, ornaments: [0xff509d, 0xffc58d, 0xb91c54, 0xffedee],
  },
  ice: {
    base: 0x0b2843, needles: 0x388ea6, tips: 0x8bdafb, light: 0x7ed8ff,
    spark: 0xf0ffff, ornaments: [0x3a9ae8, 0xd3ffff, 0x095691, 0xcad0ff],
  },
  night: {
    base: 0x0c1425, needles: 0x35436b, tips: 0xd49d59, light: 0xffae54,
    spark: 0xfff6da, ornaments: [0x92592b, 0xebbd7c, 0x3e559e, 0xffedd0],
  },
}

export const paletteFor = (theme: string) => themes[theme as keyof typeof themes] || themes.gold
export const srgb = (color: number) => new THREE.Color(color).convertLinearToSRGB()
