// Traditional "We Wish You a Merry Christmas". Original music-box setting in C,
// 3/4 time. Each row has six eighth-note slots, with a pickup before bar one.
const [G, A, B, C, D, E, F] = [67, 69, 71, 72, 74, 76, 77]
const verse = [
  [C, 0, C, D, C, B], [A, 0, A, 0, A, 0],
  [D, 0, D, E, D, C], [B, 0, G, 0, G, 0],
  [E, 0, E, F, E, D], [C, 0, A, 0, G, G],
  [A, 0, D, 0, B, 0], [C, 0, 0, 0, G, 0],
]
const chorus = [
  [C, 0, C, 0, C, 0], [B, 0, 0, 0, B, 0],
  [C, 0, B, 0, A, 0], [G, 0, 0, 0, G, 0],
  ...verse.slice(4, 7), [C, 0, 0, 0, 0, 0],
]
const melody = [...verse, ...chorus]
const chords = [
  [48, 55, 64], [53, 60, 69], [50, 57, 66], [43, 55, 62],
  [52, 59, 68], [45, 57, 64], [50, 57, 65], [48, 55, 64],
  [48, 55, 64], [43, 55, 62], [53, 60, 69], [43, 55, 62],
  [52, 59, 68], [45, 57, 64], [50, 57, 65], [48, 55, 64],
]
const eighth = 30 / 111

// A plucked steel tine: the upper, slightly inharmonic partials die away
// quickly, leaving the quiet fundamental ringing across note boundaries.
const partials = [[1, 1, 1.8], [2.012, .17, .54], [5.94, .086, .24], [12.3, .025, .06]]
function chime(bus: GainNode, note: number, at: number, volume: number, length = 1) {
  const ctx = bus.context
  const pitch = 440 * 2 ** ((note - 69) / 12)
  for (const [ratio, level, decay] of partials) {
    if (pitch * ratio > ctx.sampleRate * .43) continue
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    const end = at + decay * length
    osc.frequency.value = pitch * ratio
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(level * volume, at + .006)
    amp.gain.exponentialRampToValueAtTime(.00001, end)
    osc.connect(amp).connect(bus)
    osc.start(at)
    osc.stop(end + .01)
  }
}

function phrase(bus: GainNode, step: number, at: number) {
  if (step === -2) chime(bus, G, at, .079)
  if (step < 0 || step >= melody.length * 6) return
  const bar = Math.floor(step / 6)
  const index = step % 6
  const note = melody[bar][index]
  const [root, fifth, third] = chords[bar]
  if (note) chime(bus, note, at, index ? .084 : .096)
  if (index === 0) chime(bus, root, at, .043, 1.26)
  if (index === 2 || index === 4) {
    const dominant = bar % 8 === 6 && index === 4
    chime(bus, dominant ? 55 : fifth, at, .024, .82)
    chime(bus, dominant ? 65 : third, at + .023, .023, .82)
  }
  if (bar === 15 && index === 3) chime(bus, 79, at, .04, 1.42)
}

export function createMusic() {
  let ctx: AudioContext | undefined
  let bus: GainNode | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let step = -2, next = 0, tick = 0
  let playing = false, disposed = false

  function schedule() {
    if (!ctx || !bus || !playing) return
    // Do not replay missed notes in a burst after a stalled frame.
    if (next < ctx.currentTime) next = ctx.currentTime + .025
    while (next < ctx.currentTime + .32) {
      phrase(bus, step, next)
      const closing = step >= melody.length * 6 - 6
      next += eighth * (closing ? 1.14 : 1)
      if (++step === melody.length * 6 + 2) step = -2
    }
  }

  function stopClock() {
    clearInterval(timer)
    timer = undefined
    // Suspend even if a resume is still pending on the audio thread.
    if (ctx && ctx.state !== 'closed') void ctx.suspend().catch(() => {})
  }

  async function run() {
    if (!ctx || !playing || document.hidden) return
    await ctx.resume()
    if (!playing || document.hidden || !ctx || timer !== undefined) return
    schedule()
    timer = setInterval(schedule, 90)
  }

  function visibility() {
    if (document.hidden) stopClock()
    else if (playing) void run().catch(() => {})
  }

  function effect(notes: number[], spacing: number, volume: number, length: number) {
    if (!bus || !ctx || !playing || ctx.state !== 'running') return
    const now = ctx.currentTime
    for (const [i, note] of notes.entries()) chime(bus, note, now + i * spacing, volume, length)
  }

  return {
    async play() {
      if (disposed) return
      if (!ctx) {
        ctx = new AudioContext()
        bus = ctx.createGain()
        bus.connect(ctx.destination)
        // A quiet first reflection gives the short plucks a resonant wooden body.
        const room = ctx.createDelay(.25)
        const wet = ctx.createGain()
        room.delayTime.value = .143
        wet.gain.value = .125
        bus.connect(room).connect(wet).connect(ctx.destination)
        document.addEventListener('visibilitychange', visibility)
      }
      playing = true
      try {
        await run()
      } catch (error) {
        playing = false
        stopClock()
        throw error
      }
    },
    pause() {
      playing = false
      stopClock()
    },
    dispose() {
      disposed = true
      playing = false
      document.removeEventListener('visibilitychange', visibility)
      clearInterval(timer)
      if (ctx) void ctx.close().catch(() => {})
      ctx = undefined
      bus = undefined
    },
    // The visual selector's actual cadence drives the ticks, including deceleration.
    tick() { effect([[79, 81, 84, 86][tick++ % 4]], 0, .048, .2) },
    hang() { effect([72, 76, 79], .094, .067, .7) },
    open() {
      tick = 0
      effect([60, 67, 72, 76, 79, 84], .079, .072, 1.26)
    },
  }
}
