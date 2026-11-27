import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import test from 'node:test'
import { localIntent, matchBooks, partialReply } from './agent.mjs'

import { openConversations } from './conversations.mjs'

const id = 'a'.repeat(64)
const otherId = 'b'.repeat(64)
const cards = [
  { title: '三体 · 试读版', sha256: otherId },
  { title: '三体', sha256: id },
  { title: '三体', sha256: '//example.com' },
]

test('normalizes book names and puts the exact match first', () => {
  assert.deepEqual(localIntent('我想读《三体》'), { action: 'books', query: '三体' })
  assert.deepEqual(localIntent('我想读小说'), { action: 'books', query: '' })
  assert.deepEqual(localIntent('我想读三体小说'), { action: 'books', query: '三体' })
  assert.deepEqual(matchBooks(cards, '《三体》'), [
    { kind: 'book', title: '三体', href: '/apps/xinzhi-reader/read/server-' + id },
    { kind: 'book', title: '三体 · 试读版', href: '/apps/xinzhi-reader/read/server-' + otherId },
  ])
})

test('decodes streamed JSON reply text without showing incomplete escapes', () => {
  assert.equal(partialReply('{"action":"reply","text":"hello\\nwor'), 'hello\nwor')
  assert.equal(partialReply('{"action":"reply","text":"hello\\u4e'), 'hello')
  assert.equal(partialReply('{"action":"books","query":"三体"}'), null)
})

test('requires a KP session for the page, cards and quota settings', async t => {
  const data = await mkdtemp(join(tmpdir(), 'issane-workbench-test-'))
  t.after(() => rm(data, { recursive: true, force: true }))
  const gateway = createServer((req, res) => {
    const session = req.headers.cookie?.split('=')[1]
    if (!session) {
      res.writeHead(401).end()
    } else if (req.url === '/api/account/me') {
      res.writeHead(200).end(JSON.stringify({ id: session, role: session === 'player' ? 'registered' : 'admin' }))
    } else if (req.url === '/api/admin/reader-books') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(cards))
    } else res.writeHead(404).end()
  })
  await new Promise(resolve => gateway.listen(0, '127.0.0.1', resolve))
  t.after(() => gateway.close())
  const portProbe = createServer()
  await new Promise(resolve => portProbe.listen(0, '127.0.0.1', resolve))
  const port = portProbe.address().port
  await new Promise(resolve => portProbe.close(resolve))
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('.', import.meta.url),
    env: { ...process.env, ISSANE_STATE_DIR: data, STATE_DIRECTORY: '', ISSANE_PORT: String(port),
      ISSANE_GATEWAY_ORIGIN: 'http://127.0.0.1:' + gateway.address().port },
    stdio: 'ignore',
  })
  t.after(() => child.kill())
  const origin = 'http://127.0.0.1:' + port
  for (let i = 0; i < 60; i++) {
    const res = await fetch(origin + '/health').catch(() => null)
    if (res?.ok) break
    if (i === 59) assert.fail('server did not start')
    await setTimeout(30)
  }
  const request = (path, options) => fetch(origin + '/agent/' + path, { redirect: 'manual', ...options })
  const headers = { cookie: 'session=keeper', origin: 'https://www.issane.cn', 'content-type': 'application/json' }

  const anonymous = await request('')
  assert.equal(anonymous.status, 302)
  assert.equal(anonymous.headers.get('location'), '/account?next=%2Fagent%2F')
  assert.equal((await request('api/overview')).status, 401)
  assert.equal((await request('', { headers: { cookie: 'session=player' } })).status, 403)
  assert.match(await (await request('', { headers })).text(), /AI 工作台/)

  const sameOrigin = await request('api/chat', {
    method: 'POST', headers, body: JSON.stringify({ message: '我想读《三体》' }),
  })
  const result = await sameOrigin.json()
  assert.equal(result.mode, 'local')
  assert.equal(result.cards[0].href, '/apps/xinzhi-reader/read/server-' + id)

  const chat = randomUUID()
  const requestId = randomUUID()
  const input = { requestId, message: '我想读《三体》' }
  const send = () => request('api/conversations/' + chat + '/messages', { method: 'POST', headers, body: JSON.stringify(input) })
  const stream = await send()
  assert.equal(stream.headers.get('x-accel-buffering'), 'no')
  const frames = (await stream.text()).trim().split('\n').map(JSON.parse)
  assert.deepEqual(frames.map(frame => frame.type), ['accepted', 'stage', 'done'])
  assert.equal(frames[1].stage, 'searching')
  assert.equal(frames.at(-1).message.cards[0].href, '/apps/xinzhi-reader/read/server-' + id)
  assert.equal((await send()).status, 200)
  const history = await (await request('api/conversations/' + chat, { headers })).json()
  assert.equal(history.messages.length, 2)
  assert.deepEqual(history.messages[1].cards, frames.at(-1).message.cards)
  assert.equal((await request('api/conversations/' + chat, { headers: { cookie: 'session=other-keeper' } })).status, 404)
  assert.deepEqual(await (await request('api/conversations', { headers: { cookie: 'session=other-keeper' } })).json(), { conversations: [] })
  const store = openConversations(join(data, 'conversations.sqlite'))
  const owner = createHash('sha256').update('keeper').digest('hex')
  assert.equal(store.list(owner)[0].id, chat)
  assert.deepEqual(store.read(owner, chat).messages, history.messages)
  assert.equal((await stat(join(data, 'conversations.sqlite'))).mode & 0o777, 0o600)

  const change = { provider: 'openai', model: 'custom-model', key: 'test-only-fake-key', selected: true, tokenBudget: 1000 }
  const settings = await request('api/providers', { method: 'PUT', headers, body: JSON.stringify(change) })
  assert.equal(settings.status, 200)
  const dashboard = await settings.text()
  assert(!dashboard.includes(change.key))
  const parsed = JSON.parse(dashboard)
  assert.equal(parsed.selected, 'openai')
  assert.equal(parsed.providers.find(item => item.id === 'openai').remaining, 1000)
  const stateFile = join(data, 'accounts.v1.json')
  assert.equal((await stat(stateFile)).mode & 0o777, 0o600)
  const state = Object.values(JSON.parse(await readFile(stateFile, 'utf8')))[0]
  assert.equal(state.settings.openai.key, change.key)
  const other = await request('api/overview', { headers: { cookie: 'session=other-keeper' } })
  const otherData = await other.json()
  assert.equal(otherData.providers.find(item => item.id === 'openai').configured, false)
  assert.equal((await request('api/providers', { method: 'PUT', headers: { ...headers, origin: 'https://other.invalid' }, body: '{}' })).status, 403)
})
