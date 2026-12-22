import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { FilesetResolver } from '@mediapipe/tasks-vision'
import { gestureControls, startGestures } from '../src/gestures.ts'

function sample(pose, x = .5) {
  const hand = Array.from({ length: 21 }, () => ({ x, y: .5 }))
  hand[0].y = .8
  hand[4].x = x - .2
  for (const i of [8, 12, 16, 20]) {
    hand[i - 2].y = .4
    hand[i].y = pose === 'fist' ? .54 : .24
  }
  if (pose === 'pinch') hand[4] = { x, y: .25 }
  return hand
}

function inputs() {
  const calls = []
  const controls = gestureControls({
    scatter: open => calls.push(['scatter', open]),
    rotate: delta => calls.push(['rotate', delta]),
    focus: (x, y) => calls.push(['focus', x, y]),
    release: () => calls.push(['release']),
    celebrate: () => calls.push(['celebrate']),
    status() {},
  })
  return { calls, at: (time, ...hands) => controls.update(hands, time, 4/3) }
}

test('单帧误判不触发，张掌与握拳各触发一次，镜像旋转忽略微小抖动', () => {
  const { at, calls } = inputs()
  at(0, sample('open'))
  at(75, sample('fist'))
  at(135, sample('open'))
  assert.equal(calls.length, 0)
  at(260, sample('open'))
  at(360, sample('open', .502))
  at(460, sample('open', .35))
  at(560, sample('fist'))
  at(700, sample('fist'))
  at(900, sample('fist'))
  assert.deepEqual(calls, [['scatter', true], ['rotate', .3], ['scatter', false]])
})

test('捏合时只拾取一次，短暂丢失手部不松开，松手后释放', () => {
  const { at, calls } = inputs()
  at(0, sample('pinch', .25))
  at(130, sample('pinch', .25))
  at(280)
  at(420, sample('pinch', .28))
  at(510, sample('open'))
  assert.deepEqual(calls, [['focus', .75, .245]])
  at(700, sample('open'))
  assert.deepEqual(calls.slice(1), [['release'], ['scatter', true]])
})

test('双手烟花要求持续张掌，需复位后才能再次触发', () => {
  const { at, calls } = inputs()
  const pair = [sample('open', .25), sample('open', .75)]
  at(0, ...pair)
  at(300, ...pair)
  assert.equal(calls.length, 0)
  at(400, ...pair)
  at(900, ...pair)
  at(950)
  at(1500)
  at(1600, ...pair)
  at(2000, ...pair)
  assert.deepEqual(calls, [['celebrate'], ['celebrate']])
})

test('在等待权限期间退出，授权后也会立刻关闭摄像头', async t => {
  const { promise, resolve } = Promise.withResolvers()
  let stops = 0
  t.after(() => { delete navigator.mediaDevices; delete globalThis.cancelAnimationFrame })
  navigator.mediaDevices = { getUserMedia: () => promise }
  globalThis.cancelAnimationFrame = () => {}
  const controller = new AbortController()
  const starting = startGestures({}, { status() {} }, controller.signal)
  controller.abort()
  resolve({ getTracks: () => [{ stop: () => ++stops }] })
  const close = await starting
  close()
  assert.equal(stops, 1)
})

test('摄像头拒绝授权时保留手动操作提示', async t => {
  t.after(() => { delete navigator.mediaDevices; delete globalThis.cancelAnimationFrame })
  globalThis.cancelAnimationFrame = () => {}
  navigator.mediaDevices = { getUserMedia: async () => { throw new DOMException('', 'NotAllowedError') } }
  await assert.rejects(startGestures({}, { status() {} }, new AbortController().signal), /检查权限或使用触屏/)
})

test('识别运行时从同域子路径加载，安装包提供对应的 WASM 和加载器', async () => {
  const base = '/apps/christmas-tree/wasm/'
  const paths = await FilesetResolver.forVisionTasks(base.slice(0, -1))
  for (const path of [paths.wasmLoaderPath, paths.wasmBinaryPath]) {
    assert.ok(path.startsWith(base))
    const asset = new URL('../node_modules/@mediapipe/tasks-vision/wasm/' + path.slice(base.length), import.meta.url)
    assert.ok(readFileSync(asset).length > 1000)
  }
})

test('本地手势模型与官方发布的 float16 第 1 版一致', () => {
  const bytes = readFileSync(new URL('../public/hand_landmarker.task', import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')
})
