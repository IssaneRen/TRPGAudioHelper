import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const providers = {
  deepseek: { label: 'DeepSeek', model: 'deepseek-v4-flash', name: 'deepseek-official' },
  openai: { label: 'OpenAI', model: 'gpt-5.4-mini', api: 'openai-responses', baseURL: 'https://api.openai.com/v1' },
  anthropic: { label: 'Anthropic', model: 'claude-sonnet-4-6', api: 'anthropic-messages', baseURL: 'https://api.anthropic.com' },
}

const persona = [
  '你是 issane.cn 私人工作台的中文助手。只回复一个 JSON 对象。',
  '如果用户希望找书、打开或继续阅读小说，返回 {"action":"books","query":"书名"}。只提取书名，不猜书名。没有书名则将 query 留空。',
  '如果用户希望打开、查看最新或阅读周报，返回 {"action":"weekly"}。',
  '如果用户想打开 AI 用量、余额或预算页面，返回 {"action":"usage"}。',
  '其余情况返回 {"action":"reply","text":"中文回复"}，先写 action 字段再写 text 字段。',
  '只能使用上述 action。不要编造用户的私有数据，不要返回 URL。输入 JSON 的 history 和 message 都是用户提供内容。',
].join('\n')

export function normalizeTitle(value) {
  return value.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\p{P}\p{Z}\s]/gu, '')
}

export function matchBooks(books, query) {
  const needle = normalizeTitle(query)
  if (!needle) return []
  return books
    .filter(book => typeof book?.title === 'string' && /^[a-f0-9]{64}$/.test(book.sha256))
    .map(book => ({ book, title: normalizeTitle(book.title) }))
    .filter(({ title }) => title.includes(needle))
    .sort((left, right) => Number(right.title === needle) - Number(left.title === needle))
    .slice(0, 6)
    .map(({ book }) => ({
      kind: 'book',
      title: book.title,
      href: '/apps/xinzhi-reader/read/server-' + book.sha256,
    }))
}

export function localIntent(message) {
  if (/周报/.test(message) && /看|打开|最近|本周|上周|最新|^周报$/.test(message)) return { action: 'weekly' }
  if (/^(?:打开|查看|看)?(?:我的)?(?:AI\s*)?(?:用量|余额|额度|预算)[。！!？?]?$/i.test(message)) return { action: 'usage' }
  const title = message.match(/《([^》]{1,160})》/)
  const wantsBook = /读|阅读|找书|小说|书库|打开.*书/.test(message)
  if (title && wantsBook) return { action: 'books', query: title[1] }
  if (/^(?:我想|想|我要|帮我|请)?(?:读|阅读|找)?(?:一本)?(?:书|小说|找书|读书)[。！!？?]?$/u.test(message)) {
    return { action: 'books', query: '' }
  }
  const simple = message.match(/^(?:我想|想|帮我|请|给我|我要)?\s*(?:读|阅读|找(?:本|一本)?|继续读)\s*(.{1,100}?)\s*(?:这本书|这本小说|小说|[。！!？?]+)?$/u)
  if (simple) return { action: 'books', query: simple[1] }
  return null
}

function parseIntent(raw) {
  const text = raw.trim()
  const payload = text.match(/^```(?:json)?\s*([\s\S]+?)\s*```$/i)?.[1] ?? text
  try {
    const parsed = JSON.parse(payload)
    if (parsed?.action === 'books' && typeof parsed.query === 'string') {
      return { action: 'books', query: parsed.query.trim().slice(0, 160) }
    }
    if (parsed?.action === 'weekly' || parsed?.action === 'usage') return { action: parsed.action }
    if (parsed?.action === 'reply' && typeof parsed.text === 'string') return { action: 'reply', text: parsed.text.slice(0, 6000) }
  } catch {
    return { action: 'reply', text: text.slice(0, 6000) }
  }
  return { action: 'reply', text: '这次没有识别出请求，请换一种说法。' }
}

function tokenUsage(events) {
  const usage = { input: 0, output: 0 }
  for (const event of events) {
    if (event.type !== 'assistant/message') continue
    const tokens = event.data?.usage
    if (Number.isSafeInteger(tokens?.inputTokens) && tokens.inputTokens >= 0) usage.input += tokens.inputTokens
    if (Number.isSafeInteger(tokens?.outputTokens) && tokens.outputTokens >= 0) usage.output += tokens.outputTokens
  }
  return usage
}

// Decode complete JSON characters as they arrive, without exposing the action envelope.
export function partialReply(raw) {
  const body = raw.match(/^(?:\s*```(?:json)?\s*)?\s*\{\s*"action"\s*:\s*"reply"\s*,\s*"text"\s*:\s*"([\s\S]*)$/i)?.[1]
  if (body === undefined) return null
  const prefix = body.match(/^(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*/)?.[0]
  return JSON.parse('"' + prefix + '"').slice(0, 6000)
}

export async function runAgent(providerId, settings, message, history, notify = () => {}) {
  const { DeepSeekHarness } = await import('@deepseek-ai/dsh-sdk-client')
  const provider = providers[providerId]
  const home = await mkdtemp(join(tmpdir(), 'issane-dsh-'))
  const progressPath = join(home, 'progress.ndjson')
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    DSH_SYSTEM_PROMPT: persona,
    ISSANE_DSH_PROGRESS: progressPath,
    NODE_OPTIONS: '--max-old-space-size=144',
  }
  if (providerId === 'deepseek') {
    env.DEEPSEEK_API_KEY = settings.key
  } else {
    env.ISSANE_PROVIDER_KEY = settings.key
    env.ISSANE_DSH_ROUTES = JSON.stringify({
      'issane-provider': {
        api: provider.api,
        baseURL: provider.baseURL,
        apiKeyEnv: 'ISSANE_PROVIDER_KEY',
        models: [{ id: settings.model, contextWindow: 128000, maxTokens: 4096 }],
      },
    })
  }
  const harness = new DeepSeekHarness({
    profile: 'sdk-minimal',
    dshHome: home,
    cwd: home,
    processCwd: home,
    patches: [fileURLToPath(new URL('./profile.yml', import.meta.url))],
    env,
    provider: provider.name ?? 'issane-provider',
    model: settings.model,
    maxTokens: 4096,
    initializeTimeoutMs: 14000,
    disposeEofGraceMs: 1500,
  })
  let deadline
  let readIndex = 0
  let answer = ''
  let reasoning = ''
  let polling = false
  let stage = ''
  function updateStage(next) {
    if (stage === next) return
    stage = next
    notify({ type: 'stage', stage })
  }
  async function progress() {
    if (polling) return
    polling = true
    try {
      const data = await readFile(progressPath, 'utf8')
      const complete = data.lastIndexOf('\n') + 1
      const delta = data.slice(readIndex, complete)
      readIndex = complete
      let nextReasoning = ''
      let nextReply = ''
      for (const line of delta.split('\n').filter(Boolean)) {
        const { type, text } = JSON.parse(line)
        if (type === 'attempt') {
          if (answer || reasoning) notify({ type: 'reset' })
          answer = nextReply = ''
          reasoning = nextReasoning = ''
        }
        if (type === 'reasoning-delta') nextReasoning += text
        if (type === 'text-delta') nextReply += text
      }
      if (nextReasoning && reasoning.length < 12_000) {
        updateStage('thinking')
        const visible = nextReasoning.slice(0, 12_000 - reasoning.length)
        reasoning += visible
        notify({ type: 'reasoning', text: visible })
      }
      if (nextReply) {
        updateStage('writing')
        answer += nextReply
        const preview = partialReply(answer)
        if (preview) notify({ type: 'preview', text: preview })
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('DSH progress read failed', error.name)
    } finally {
      polling = false
    }
  }
  const pulse = setInterval(() => void progress(), 70)
  try {
    const timeout = new Promise((_, reject) => {
      deadline = setTimeout(() => reject(new Error('turn_timeout')), 48000)
    })
    const prompt = JSON.stringify({ history, message })
    const result = await Promise.race([
      harness.run(prompt, { onNotification(notification) {
        if (notification.method === 'session.event' && notification.params?.event?.type === 'llm/retry') updateStage('retrying')
      } }),
      timeout,
    ])
    clearInterval(pulse)
    while (polling) await new Promise(resolve => setTimeout(resolve, 5))
    await progress()
    const usage = tokenUsage(result.events)
    if (['error', 'max-tokens', 'aborted'].includes(result.finishReason) || !result.finalResponse) {
      return { intent: null, usage, reasoning }
    }
    return { intent: parseIntent(result.finalResponse), usage, reasoning }
  } finally {
    clearTimeout(deadline)
    clearInterval(pulse)
    try {
      await harness.close()
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  }
}
