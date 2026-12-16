import { draw, prepare } from './visual.js'
import { soundtrack } from './audio.js'
import { duration } from './timing.js'
import { frameSize } from './visual/format.js'
import { url, sha256, bytes } from './renderer/build/manifest.js'

const cacheName = 'issane-video-studio-encoder'
const cacheKey = new URL(url, location.href).href
let engine

async function checked(response) {
  if (!response?.ok) return null
  const data = await response.arrayBuffer()
  if (data.byteLength !== bytes) return null
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const hash = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('')
  return hash === sha256 ? data : null
}

async function load(data) {
  if (!engine) {
    const src = URL.createObjectURL(new Blob([data], { type: 'text/javascript' }))
    try {
      engine = await import(/* @vite-ignore */ src)
    } finally {
      URL.revokeObjectURL(src)
    }
  }
  return engine
}

async function localPackage() {
  return checked(await caches.match(cacheKey, { cacheName }))
}

export async function detect({silent=false}={}) {
  const unavailable = message => ({ supported: false, installed: false, message })
  if (!globalThis.isSecureContext) return unavailable('请通过 HTTPS 打开工作台')
  if (!globalThis.VideoEncoder || (!silent && (!globalThis.OfflineAudioContext || !globalThis.AudioBuffer)))
    return unavailable('浏览器缺少本机音视频编码支持，请使用新版 Chrome')
  let format
  for (const [codec, label] of [['avc1.42001f', 'H.264'], ['hvc1.1.6.L93.B0', 'HEVC'], ['vp09.00.31.08', 'VP9']]) {
    const options = { codec, width: 720, height: 720, bitrate: 3000000, framerate: 30 }
    if ((await VideoEncoder.isConfigSupported(options).catch(() => null))?.supported) {
      format = label
      break
    }
  }
  if (!format) return unavailable('未找到可用的视频编码器，请在 Chrome 中启用硬件加速后再试')
  try {
    const installed = Boolean(await localPackage())
    const message = installed ? '本机就绪 · ' + format + (silent ? '' : ' / AAC')
      : '可使用 ' + format + ' · 请安装本地编码包（' + (bytes / 1048576).toFixed(1) + ' MB）'
    return { installed, supported: true, message }
  } catch {
    return unavailable('无法访问本地缓存，请允许站点存储数据')
  }
}

function surface(width, height=width) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export async function install({silent=false}={}) {
  const state = await detect({silent})
  if (!state.supported) throw new Error(state.message)
  const data = await checked(await fetch(url, { cache: 'no-store', mode: 'same-origin' }))
  if (!data) throw new Error('编码包下载或版本校验失败，请刷新页面再试')
  const { encode } = await load(data)
  // Test the tracks needed by this workflow before caching the encoder.
  const canvas = surface(720)
  const sample = await encode({
    canvas, fps: 30, paint: () => canvas.getContext('2d').fillRect(0, 0, 720, 720),
    seconds: .1, audio: silent ? undefined : new AudioBuffer({ numberOfChannels: 2, sampleRate: 48000, length: 4800 }),
  })
  if (await sample.slice(4, 8).text() !== 'ftyp') throw new Error('本机试编码失败')
  const cache = await caches.open(cacheName)
  await cache.put(cacheKey, new Response(data))
  for (const key of await cache.keys()) if (key.url !== cacheKey) await cache.delete(key)
  return detect({silent})
}

export async function encodeLocal(options) {
  options.signal?.throwIfAborted()
  const data = await localPackage()
  if (!data) throw new Error('未安装当前版本的编码包，请先检测并安装')
  return (await load(data)).encode(options)
}

export async function render(config, script, { size = 1080, fps = 30, signal, onProgress } = {}) {
  signal?.throwIfAborted()
  const seconds = duration(config, script)
  if (!(seconds > 0 && Number.isFinite(seconds))) throw new Error('请先设置有效的段落和节拍')
  const data = await localPackage()
  if (!data) throw new Error('未安装当前版本的编码包，请先检测并安装')
  onProgress?.(0.01)
  const [{ encode }, audio] = await Promise.all([
    load(data), soundtrack(config, script), prepare(config, script), document.fonts.ready,
  ])
  signal?.throwIfAborted()
  onProgress?.(0.06)
  const { width, height } = config.format === 'map' ? { width: size, height: size } : frameSize(script,size)
  const canvas = surface(width,height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布，请降低分辨率再试')
  const blob = await encode({
    canvas, audio, fps, signal,
    paint: seconds => draw(ctx, config, script, seconds, fps),
    progress: fraction => onProgress?.(0.06 + 0.92 * fraction),
  })
  onProgress?.(1)
  return blob
}
