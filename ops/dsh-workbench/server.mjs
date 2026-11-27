import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { env } from 'node:process'
import { localIntent, matchBooks, providers, runAgent } from './agent.mjs'
import { conversationIdPattern, openConversations } from './conversations.mjs'

const gateway = env.ISSANE_GATEWAY_ORIGIN || 'http://127.0.0.1:3001'
const stateDir = env.STATE_DIRECTORY || env.ISSANE_STATE_DIR
const basePath = '/agent/'
const allowedOrigins = new Set((env.ISSANE_WEB_ORIGINS || 'https://issane.cn,https://www.issane.cn').split(','))
const dayInShanghai = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
const secretPattern = /^[\x21-\x7e]{8,768}$/
const modelPattern = /^[A-Za-z0-9._:/-]{1,100}$/
const stateFile = join(stateDir, 'accounts.v1.json')
const emptyState = { settings: {}, usage: {}, selected: 'deepseek' }
const balanceCache = new Map()
const activeTurns = new Map()
let busy = false
let writeQueue = Promise.resolve()

await mkdir(stateDir, { recursive: true, mode: 0o700 })
let state
try {
  state = JSON.parse(await readFile(stateFile, 'utf8'))
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  state = {}
}

const conversations = openConversations(join(stateDir, 'conversations.sqlite'))

const publicFiles = new Map()
for (const [path, mime] of [['', 'text/html'], ['styles.css', 'text/css'], ['app.js', 'text/javascript']]) {
  const file = path || 'index.html'
  publicFiles.set(basePath + path, { mime: mime + '; charset=utf-8', body: await readFile(new URL('./public/' + file, import.meta.url)) })
}

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function readAccount(account) {
  return state[account] ?? emptyState
}

function save(account, update) {
  const task = writeQueue.then(async () => {
    const next = structuredClone(state)
    update(next[account] ??= structuredClone(emptyState))
    const staged = stateFile + '.tmp'
    await writeFile(staged, JSON.stringify(next), { mode: 0o600, flush: true })
    await rename(staged, stateFile)
    state = next
  })
  writeQueue = task.catch(() => undefined)
  return task
}

function streamJSON(res) {
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'x-accel-buffering': 'no' })
  res.flushHeaders()
  return frame => { if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(frame) + '\n') }
}

function json(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

async function body(req) {
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > 16_384) throw new RequestError(413, '请求内容太长。')
    chunks.push(chunk)
  }
  try {
    const result = JSON.parse(Buffer.concat(chunks))
    if (result && typeof result === 'object' && !Array.isArray(result)) return result
  } catch {}
  throw new RequestError(400, '请求格式有误。')
}

function gatewayGet(req, path) {
  return fetch(gateway + path, {
    headers: { cookie: req.headers.cookie ?? '' },
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  })
}

async function officialBalance(account) {
  const key = readAccount(account).settings.deepseek?.key
  if (!key) return { status: 'missing' }
  const previous = balanceCache.get(account)
  if (previous?.key === key && Date.now() - previous.result.checkedAt < 60_000) return previous.result
  const checkedAt = Date.now()
  let result = { status: 'unavailable', checkedAt }
  try {
    const remote = await fetch('https://api.deepseek.com/user/balance', {
      headers: { authorization: 'Bearer ' + key },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (remote.ok) {
      const data = await remote.json()
      const balances = Array.isArray(data.balance_infos)
        ? data.balance_infos.filter(row => ['CNY', 'USD'].includes(row?.currency) && /^-?\d+(?:\.\d+)?$/.test(row.total_balance))
          .map(row => ({ currency: row.currency, amount: row.total_balance }))
        : []
      if (balances.length) result = { status: 'ready', checkedAt, balances }
    } else if (remote.status === 401) {
      result.status = 'invalid'
    }
  } catch {}
  if (readAccount(account).settings.deepseek?.key === key) balanceCache.set(account, { key, result })
  return result
}

function calendarDay(offset = 0) {
  return dayInShanghai.format(new Date(Date.now() + offset * 86_400_000))
}

async function overview(account) {
  const balance = await officialBalance(account)
  const data = readAccount(account)
  const month = calendarDay().slice(0, 7)
  const days = Array.from({ length: 14 }, (_, i) => calendarDay(i - 13))
  return {
    selected: data.selected,
    providers: Object.entries(providers).map(([id, provider]) => {
      const settings = data.settings[id]
      const series = data.usage[id] ?? {}
      const monthUsed = Object.entries(series).filter(([day]) => day.startsWith(month))
        .reduce((total, [, row]) => total + row.input + row.output, 0)
      return {
        id, label: provider.label, configured: Boolean(settings?.key),
        model: settings?.model ?? provider.model,
        tokenBudget: settings?.tokenBudget ?? null,
        monthUsed,
        remaining: settings?.tokenBudget ? Math.max(0, settings.tokenBudget - monthUsed) : null,
        monthlyPeriod: month,
        days: days.map(day => ({ day, ...(series[day] ?? { input: 0, output: 0 }) })),
        balance: id === 'deepseek' ? balance : { status: 'unsupported' },
      }
    }),
  }
}

async function configure(req, account) {
  const input = await body(req)
  const { provider, model, key, tokenBudget, removeKey, selected } = input
  if (typeof provider !== 'string' || !Object.hasOwn(providers, provider)) throw new RequestError(400, '请选择供应商。')
  if (typeof model !== 'string' || !modelPattern.test(model)) throw new RequestError(400, '请输入有效的模型 ID。')
  if (key !== '' && (typeof key !== 'string' || !secretPattern.test(key))) throw new RequestError(400, '请输入有效的 API Key。')
  if (tokenBudget !== null && (!Number.isSafeInteger(tokenBudget) || tokenBudget < 1 || tokenBudget > 10_000_000_000)) {
    throw new RequestError(400, '月度 Token 预算应为 1 到 100 亿之间的整数。')
  }
  await save(account, next => {
    next.settings[provider] = {
      model,
      key: removeKey === true ? '' : key || next.settings[provider]?.key || '',
      tokenBudget,
    }
    if (selected === true) next.selected = provider
  })
  if (provider === 'deepseek' && (key || removeKey === true)) balanceCache.delete(account)
  return overview(account)
}

async function dispatch(req, intent) {
  switch (intent.action) {
    case 'reply': return { text: intent.text, cards: [] }
    case 'weekly': return { text: '可以去周报查看。', cards: [{ kind: 'weekly', title: '私人周报', href: '/weekly/' }] }
    case 'usage': return { text: '打开工作台查看余额和用量。', cards: [{ kind: 'usage', title: 'AI 用量', href: '/agent/#usage' }] }
    case 'books': {
      if (!intent.query.trim()) return { text: '你想读哪一本书？', cards: [] }
      const remote = await gatewayGet(req, '/api/admin/reader-books')
      if (!remote.ok) throw new RequestError(remote.status === 401 || remote.status === 403 ? remote.status : 502, '暂时无法读取私人书库。')
      const records = await remote.json()
      if (!Array.isArray(records)) throw new RequestError(502, '私人书库返回了无效数据。')
      const cards = matchBooks(records, intent.query)
      return {
        text: cards.length > 1 ? '找到 ' + cards.length + ' 个结果，请选择一本。'
          : cards.length === 1 ? '在私人书库里找到了。' : '私人书库里没有找到「' + intent.query + '」。',
        cards,
      }
    }
    default: throw new Error('Unknown action')
  }
}

function requireMessage(value) {
  const message = typeof value === 'string' ? value.trim() : ''
  if (!message || message.length > 2000) throw new RequestError(400, '请输入 1 至 2000 个字符。')
  return message
}

async function legacyChat(req, account) {
  const input = await body(req)
  const message = requireMessage(input.message)
  const history = Array.isArray(input.history)
    ? input.history.slice(-6).filter(row => ['user', 'assistant'].includes(row?.role) && typeof row?.text === 'string')
      .map(row => ({ role: row.role, text: row.text.slice(0, 650) }))
    : []
  return answer(req, account, message, history)
}

async function answer(req, account, message, history, notify = () => {}) {
  const data = readAccount(account)
  const provider = data.selected
  const settings = data.settings[provider]
  let intent
  let mode = 'local'
  let reasoning = ''
  if (settings?.key && !busy) {
    busy = true
    notify({ type: 'stage', stage: 'connecting' })
    let result
    try {
      result = await runAgent(provider, settings, message, history, notify)
      reasoning = result.reasoning || ''
      if (result.usage.input || result.usage.output) {
        const day = calendarDay()
        const oldest = calendarDay(-90)
        await save(account, next => {
          const series = next.usage[provider] ??= {}
          const point = series[day] ??= { input: 0, output: 0 }
          point.input += result.usage.input
          point.output += result.usage.output
          for (const date of Object.keys(series)) if (date < oldest) delete series[date]
        })
      }
      intent = result.intent
      if (intent) mode = 'dsh'
    } catch (error) {
      console.warn('DSH turn failed', error?.name || 'Error')
    } finally {
      busy = false
    }
    if (!intent) mode = 'fallback'
  }
  intent ??= localIntent(message)
  if (!intent) {
    if (busy) throw new RequestError(429, '模型正在处理另一条消息，稍后可以重试这条。')
    throw new RequestError(settings?.key ? 502 : 400, settings?.key
      ? '模型暂时未能回答，请检查模型、凭据与供应商连通性。'
      : '当前可以查找书库、打开周报。先到「AI 用量」配置模型，就能进行自由对话。')
  }
  if (intent.action === 'books' && intent.query) notify({ type: 'stage', stage: 'searching' })
  return { ...(await dispatch(req, intent)), mode, reasoning, ...(mode === 'dsh' ? { model: settings.model } : {}) }
}

async function postMessage(req, res, account, chat) {
  const input = await body(req)
  const message = requireMessage(input.message)
  const requestId = input.requestId
  if (typeof requestId !== 'string' || !conversationIdPattern.test(requestId)) throw new RequestError(400, '消息 ID 无效。')
  const key = account + ':' + chat
  if (activeTurns.has(key)) throw new RequestError(409, '这段对话还有一条消息正在处理。')
  const started = conversations.start(account, chat, requestId, message, input.retry === true)
  if (started.conflict) throw new RequestError(409, '消息已变化，请重新打开这段对话。')
  if (started.replay) {
    streamJSON(res)({ type: 'done', message: started.replay })
    return res.end()
  }
  activeTurns.set(key, requestId)
  const send = streamJSON(res)
  send({ type: 'accepted', head: started.head })
  const heartbeat = setInterval(() => send({ type: 'heartbeat' }), 9000)
  let result
  let reasoning = ''
  try {
    result = await answer(req, account, message, started.history, event => {
      if (event.type === 'reset') reasoning = ''
      if (event.type === 'reasoning') reasoning += event.text
      send(event)
    })
  } catch (error) {
    if (!(error instanceof RequestError)) console.warn('Chat turn failed', error?.name || 'Error')
    result = { text: error instanceof RequestError ? error.message : '这条消息暂时无法完成，请重试。', error: true, reasoning }
  }
  try {
    send({ type: 'done', ...conversations.complete(account, chat, requestId, { ...result, reasoning: result.reasoning || reasoning }) })
  } catch (error) {
    console.warn('Chat write failed', error?.name || 'Error')
    send({ type: 'error', message: '答复保存失败，请重试。' })
  } finally {
    activeTurns.delete(key)
    clearInterval(heartbeat)
    res.end()
  }
}

const server = createServer(async (req, res) => {
  res.setHeader('cache-control', 'private, no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('x-frame-options', 'DENY')
  res.setHeader('referrer-policy', 'same-origin')
  res.setHeader('content-security-policy', "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const path = (req.url || '').split('?')[0]
  if (path === '/health' && req.method === 'GET') return json(res, 200, { ok: true })
  try {
    const staticFile = publicFiles.get(path)
    if (!staticFile && !path.startsWith(basePath + 'api/')) return json(res, 404, { error: '页面不存在。' })
    if (req.method !== 'GET') {
      if (!allowedOrigins.has(req.headers.origin) || !req.headers['content-type']?.startsWith('application/json')) {
        return json(res, 403, { error: '请求来源不受信任。' })
      }
    }
    const auth = await gatewayGet(req, '/api/account/me')
    if (!auth.ok) {
      await auth.body?.cancel()
      if (auth.status === 401 && path === basePath && req.method === 'GET') {
        res.writeHead(302, { location: '/account?next=%2Fagent%2F' })
        return res.end()
      }
      const status = auth.status === 401 || auth.status === 403 ? auth.status : 502
      return json(res, status, { error: status === 502 ? '账号服务暂时不可用。' : '请使用本站管理员账号登录。' })
    }
    const profile = await auth.json()
    if (profile?.role !== 'admin' || typeof profile.id !== 'string' || !profile.id) {
      return json(res, 403, { error: '请使用本站管理员账号登录。' })
    }
    const account = createHash('sha256').update(profile.id).digest('hex')
    if (req.method === 'GET' && staticFile) {
      res.writeHead(200, { 'content-type': staticFile.mime })
      return res.end(staticFile.body)
    }
    if (path === basePath + 'api/overview' && req.method === 'GET') return json(res, 200, await overview(account))
    if (path === basePath + 'api/providers' && req.method === 'PUT') return json(res, 200, await configure(req, account))
    if (path === basePath + 'api/chat' && req.method === 'POST') return json(res, 200, await legacyChat(req, account))
    const prefix = basePath + 'api/conversations'
    if (path === prefix && req.method === 'GET') return json(res, 200, { conversations: conversations.list(account) })
    if (path.startsWith(prefix + '/')) {
      const [id, section, extra] = path.slice(prefix.length + 1).split('/')
      if (!conversationIdPattern.test(id) || extra !== undefined) return json(res, 404, { error: '对话不存在。' })
      if (!section && req.method === 'GET') {
        const data = conversations.read(account, id)
        return data
          ? json(res, 200, { ...data, pending: activeTurns.get(account + ':' + id) ?? null })
          : json(res, 404, { error: '对话不存在。' })
      }
      if (section === 'messages' && req.method === 'POST') return await postMessage(req, res, account, id)
    }
    return json(res, 404, { error: '请求不存在。' })
  } catch (error) {
    if (res.headersSent) return res.end()
    if (error instanceof RequestError) return json(res, error.status, { error: error.message })
    console.warn('Workbench request failed', error?.name || 'Error')
    return json(res, 502, { error: '服务暂时不可用，请稍后重试。' })
  }
})
server.requestTimeout = 60_000
server.listen(Number(env.ISSANE_PORT || 3081), '127.0.0.1')
