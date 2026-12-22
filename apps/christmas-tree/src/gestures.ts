import type { HandLandmarker } from '@mediapipe/tasks-vision'

type Point = { x: number; y: number }
type Pose = 'open' | 'fist' | 'pinch' | 'both' | 'neutral' | 'away'
type Actions = {
  scatter(open: boolean): void
  rotate(delta: number): void
  focus(x: number, y: number): void
  release(): void
  celebrate(): void
  status(text: string): void
  ended?(text: string): void
}

const hints: Record<Pose, string> = {
  away: '请将手放入画面',
  open: '张掌散开 · 左右移动旋转',
  fist: '握拳收拢',
  pinch: '捏合查看 · 松开归位',
  both: '双手烟花',
  neutral: '张掌散开 · 握拳收拢',
}
const clamp = (n: number) => Math.max(0, Math.min(1, n))

// Compare finger lengths in camera pixels, relative to the palm. Normalized
// coordinates alone bias horizontal distances in portrait and landscape video.
function handPose(hand: Point[], aspect: number, pinching: boolean): Pose {
  const distance = (a: number, b: number) =>
    Math.hypot(aspect * (hand[a].x - hand[b].x), hand[a].y - hand[b].y)
  const palm = Math.max(distance(0, 9), distance(5, 17))
  const extended = (tip: number) => distance(0, tip) > distance(0, tip - 2) + .16 * palm
  const count = [12, 16, 20].filter(extended).length
  // Separate engage and release thresholds so fingertip jitter won't reopen a gift.
  if ((count || distance(8, 0) > palm) && distance(4, 8) < palm * (pinching ? .46 : .28)) return 'pinch'
  if (extended(8) && count >= 2) return 'open'
  if (!extended(8) && count === 0) return 'fist'
  return 'neutral'
}

// Gesture edges, not individual detection frames, change the scene.
export function gestureControls(actions: Actions) {
  let active: Pose = 'away', pending: Pose = 'away'
  let since = 0, lastX: number | undefined
  function update(hands: Point[][], now: number, aspect: number) {
    const [hand, other] = hands
    let pose: Pose = hand ? handPose(hand, aspect, active === 'pinch') : 'away'
    if (other) pose = pose === 'open' && handPose(other, aspect, false) === 'open' ? 'both' : 'neutral'
    if (pending !== pose) {
      pending = pose
      since = now
    }
    const hold = pose === 'both' ? 340 : pose === 'away' ? 450 : 120
    if (active !== pose && now - since >= hold) {
      if (active === 'pinch') actions.release()
      active = pose
      actions.status(hints[pose])
      if (pose === 'open' || pose === 'fist') actions.scatter(pose === 'open')
      if (pose === 'both') actions.celebrate()
      if (pose === 'pinch') {
        const [a, b] = [hand[4], hand[8]]
        actions.focus(clamp(1 - (a.x + b.x) * .5), clamp((a.y + b.y) * .5))
      }
    }
    if (pose === 'open' && active === 'open') {
      const x = 1 - (hand[0].x + hand[9].x) * .5
      if (lastX === undefined) lastX = x
      const dx = x - lastX
      if (Math.abs(dx) >= .009) {
        actions.rotate(Math.max(-.3, Math.min(.3, dx * 4)))
        lastX = x
      }
    } else lastX = undefined
  }
  return {
    update,
    release() {
      if (active === 'pinch') actions.release()
      active = pending = 'away'
      lastX = undefined
    },
  }
}

export async function startGestures(video: HTMLVideoElement, actions: Actions, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('请在支持摄像头的 HTTPS 页面使用手势')
  let stream: MediaStream | undefined, model: HandLandmarker | undefined
  let stopped = false, frame = 0
  const controls = gestureControls(actions)
  const lifetime = new AbortController()
  function stop() {
    if (stopped) return
    stopped = true
    signal.removeEventListener('abort', stop)
    lifetime.abort()
    cancelAnimationFrame(frame)
    stream?.getTracks().forEach(track => track.stop())
    if (video.srcObject === stream) video.srcObject = null
    model?.close()
    controls.release()
  }
  function ended() {
    if (stopped) return
    stop()
    actions.ended?.('手势识别已停止，可用触屏或鼠标操作')
  }
  signal.addEventListener('abort', stop, { once: true })
  let message = '无法使用摄像头，请检查权限或使用触屏操作'
  try {
    actions.status('等待摄像头权限')
    const camera = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    })
    // A permission prompt can outlive the page's gesture switch.
    if (stopped) {
      camera.getTracks().forEach(track => track.stop())
      return stop
    }
    stream = camera
    stream.getVideoTracks()[0].addEventListener('ended', ended, { signal: lifetime.signal })
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    await video.play()
    if (stopped) return stop
    message = '手势模型加载失败，仍可用触屏或鼠标操作'
    actions.status('正在准备手势识别')
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    if (stopped) return stop
    const base = import.meta.env.BASE_URL
    const [fileset, bytes] = await Promise.all([
      FilesetResolver.forVisionTasks(base + 'wasm'),
      fetch(base + 'hand_landmarker.task', { signal: lifetime.signal }).then(r => {
        if (!r.ok) throw new Error(message)
        return r.arrayBuffer()
      }),
    ])
    if (stopped) return stop
    const detector = await HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: new Uint8Array(bytes), delegate: 'CPU' },
      numHands: 2, runningMode: 'VIDEO',
    })
    if (stopped) {
      detector.close()
      return stop
    }
    model = detector
    actions.status(hints.away)
    let next = 0, last = -1
    function track(now: number) {
      if (stopped) return
      if (video.readyState >= 2 && video.currentTime !== last && now >= next) {
        last = video.currentTime
        const start = performance.now()
        try {
          const result = detector.detectForVideo(video, start)
          controls.update(result.landmarks, start, video.videoWidth / video.videoHeight)
        } catch {
          ended()
          return
        }
        // MediaPipe runs synchronously. Reserve most of the frame budget for Three.js.
        next = start + Math.max(65, (performance.now() - start) * 4)
      }
      frame = requestAnimationFrame(track)
    }
    frame = requestAnimationFrame(track)
    return stop
  } catch (error) {
    if (stopped) return stop
    stop()
    throw new Error(message, { cause: error })
  }
}
