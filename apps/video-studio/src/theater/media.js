import { encodeLocal } from '../renderer.js'
import { fileData } from '../library.js'
import { paint, fps } from './timeline.js'

function wait(video, event, signal) {
  signal?.throwIfAborted()
  return new Promise((resolve,reject) => {
    const timeout = setTimeout(() => fail(), 30000)
    function cleanup() {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', fail)
      video.removeEventListener(event, done)
      video.removeEventListener('error', fail)
    }
    function done() { cleanup(); resolve() }
    function fail() {
      cleanup()
      reject(signal?.reason || Error('本机解码失败，请确认视频能在浏览器播放，或转成 H.264 MP4 后再选'))
    }
    signal?.addEventListener('abort', fail)
    video.addEventListener(event, done)
    video.addEventListener('error', fail)
  })
}

export function release(video) {
  video.pause()
  URL.revokeObjectURL(video.src)
  video.removeAttribute('src')
  video.load()
}

export async function openVideo(file, signal) {
  const video = document.createElement('video')
  video.muted = video.playsInline = true
  video.preload = 'auto'
  try {
    const ready = wait(video, 'loadeddata', signal)
    video.src = URL.createObjectURL(file)
    await ready
    if (!video.videoWidth || !video.videoHeight || !(video.duration > 0) || !Number.isFinite(video.duration))
      throw Error('没有找到可定位的画面，请换一个视频')
    return video
  } catch (error) {
    release(video)
    throw error
  }
}

export async function decode(src) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export async function avatar(file) {
  const input = await decode(await fileData(file, 'image'))
  const scale = Math.min(1, 1024 / Math.max(input.width, input.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(input.width * scale))
  canvas.height = Math.max(1, Math.round(input.height * scale))
  canvas.getContext('2d').drawImage(input,0,0,canvas.width,canvas.height)
  const src = canvas.toDataURL()
  return {name:file.name.replace(/\.[^.]+$/, '').slice(0,100), src, image:await decode(src), keys:[]}
}

export async function exportMovie(file, tracks, signal, progress) {
  // A separate decoder keeps seeking during export out of the user's preview.
  const video = await openVideo(file, signal)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(video.videoWidth / 2) * 2
    canvas.height = Math.ceil(video.videoHeight / 2) * 2
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('本机无法创建原片尺寸的画布，请降低原片分辨率')
    return await encodeLocal({canvas, fps, seconds:video.duration, signal, progress,
      async paint(seconds) {
        if (seconds !== 0) {
          const ready = wait(video,'seeked',signal)
          video.currentTime = seconds
          await ready
        }
        signal.throwIfAborted()
        paint(ctx, video, tracks, Math.round(seconds * fps))
      },
    })
  } finally {
    release(video)
  }
}
