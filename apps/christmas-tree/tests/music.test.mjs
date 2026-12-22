import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMusic } from '../src/music.ts'

test('八音盒按需开启、循环乐句，音效跟随静音与页面可见性', async t => {
  const notes = []
  const connect = destination => destination
  let ctx
  t.after(() => { delete globalThis.AudioContext; delete globalThis.document })
  globalThis.document = new EventTarget()
  globalThis.AudioContext = class {
    constructor() { ctx = this }
    currentTime = 0
    sampleRate = 48000
    state = 'suspended'
    createOscillator() {
      const frequency = {}
      return { connect, frequency, start(at) { notes.push([at, frequency.value]) }, stop() {} }
    }
    createGain() {
      const gain = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }
      return { connect, gain, context: this }
    }
    createDelay() { return { connect, delayTime: {} } }
    async resume() { this.state = 'running' }
    async suspend() { this.state = 'suspended' }
    async close() { this.state = 'closed' }
  }
  t.mock.timers.enable({ apis: ['setInterval'] })
  const music = createMusic()
  music.tick()
  assert.equal(ctx, undefined)
  await music.play()
  for (let i = 0; i < 310; i++) {
    ctx.currentTime += .09
    t.mock.timers.tick(90)
  }
  assert.deepEqual(notes.slice(0, 8).map(([, hz]) => Math.round(hz)),
    [392, 789, 2328, 4822, 523, 1053, 3108, 6436])
  assert.ok(notes.some(([time, hz]) => time > 27 && Math.round(hz) === 392))
  const count = notes.length
  music.tick()
  music.open()
  music.hang()
  assert.equal(notes.length, count + 40)
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(ctx.state, 'suspended')
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(ctx.state, 'running')
  music.pause()
  music.open()
  assert.equal(notes.length, count + 40)
  music.dispose()
  assert.equal(ctx.state, 'closed')
})
