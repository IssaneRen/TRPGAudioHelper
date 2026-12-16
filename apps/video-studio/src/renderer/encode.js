import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH,
  canEncodeAudio, canEncodeVideo } from 'mediabunny'
import { registerAacEncoder } from '@mediabunny/aac-encoder'

let registered = false

export async function encode({ canvas, fps, audio, seconds, paint, signal, progress }) {
  const options = { width: canvas.width, height: canvas.height, frameRate: fps, quality: QUALITY_HIGH }
  let codec
  for (const name of ['avc', 'hevc', 'vp9']) {
    if (await canEncodeVideo(name, options)) {
      codec = name
      break
    }
  }
  if (!codec) throw new Error('此电脑无法按所选尺寸编码，请降低分辨率或帧率')
  if (audio && !registered && !await canEncodeAudio('aac', {
    numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate,
  })) {
    registerAacEncoder()
    registered = true
  }

  signal?.throwIfAborted()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new BufferTarget() })
  const video = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH })
  const music = audio && new AudioBufferSource({ codec: 'aac', quality: QUALITY_HIGH })
  output.addVideoTrack(video, { frameRate: fps })
  if (music) output.addAudioTrack(music)

  const duration = audio?.duration ?? seconds
  if (!(Number.isFinite(duration) && duration > 0)) throw new Error('视频时长无效')
  // Drive both tracks from the same clock. Encoder backpressure must never drop a frame.
  const count = Math.max(1, Math.round(duration * fps))
  let last = performance.now()
  async function frames() {
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted()
      await paint(i / fps)
      signal?.throwIfAborted()
      await video.add(i / fps, 1 / fps)
      if (performance.now() - last >= 100) {
        progress?.((i + 1) / count)
        await new Promise(resolve => setTimeout(resolve, 0))
        last = performance.now()
      }
    }
    video.close()
  }
  try {
    await output.start()
    if (music) await Promise.all([music.add(audio).then(() => music.close()), frames()])
    else await frames()
    signal?.throwIfAborted()
    await output.finalize()
    signal?.throwIfAborted()
    return new Blob([output.target.buffer], { type: 'video/mp4' })
  } catch (error) {
    if (output.state === 'started') await output.cancel().catch(() => {})
    throw error
  }
}
