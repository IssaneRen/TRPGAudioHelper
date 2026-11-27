const chatView = document.querySelector('#chat')
const usageView = document.querySelector('#usage')
const usageStatus = document.querySelector('#usage-status')
const stream = document.querySelector('#stream')
const transcript = document.querySelector('#transcript')
const welcome = document.querySelector('#welcome')
const chatStatus = document.querySelector('#chat-status')
const chatList = document.querySelector('#conversation-list')
const composer = document.querySelector('#composer')
const textarea = document.querySelector('#message')
const send = document.querySelector('#send')
const sidebar = document.querySelector('#sidebar')
const backdrop = document.querySelector('#backdrop')
const menuToggle = document.querySelector('#menu-toggle')
const providerList = document.querySelector('#providers')
const providerTemplate = document.querySelector('#provider-template')
const number = new Intl.NumberFormat('zh-CN')
const time = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' })
const panels = new Map()
const stages = {
  connecting: '正在连接模型…', thinking: '正在思考…', writing: '正在生成答复…',
  retrying: '正在重新连接模型…', searching: '正在检索私人书库…', pending: '正在处理…',
}
let refreshing = false
let heads = []
let chat = null
let messages = []
let active = null
let remotePending = false
let revision = 0
let poll
let loading = false

async function api(path, options = {}) {
  const res = await fetch('/agent/api/' + path, { ...options, headers: { 'content-type': 'application/json' } })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error || '暂时无法连接。'), { status: res.status })
  return data
}

function setStatus(text = '') {
  chatStatus.textContent = text
  chatStatus.hidden = !text
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function linkFor(id) {
  const url = new URL('/agent/', location.origin)
  if (id) url.searchParams.set('chat', id)
  return url.pathname + url.search
}

function setSidebar(open) {
  sidebar.classList.toggle('is-open', open)
  backdrop.hidden = !open
  menuToggle.setAttribute('aria-expanded', String(open))
  menuToggle.setAttribute('aria-label', open ? '关闭对话导航' : '打开对话导航')
  if (open) sidebar.querySelector('#new-chat').focus()
}

function showView() {
  const usage = location.hash === '#usage'
  chatView.hidden = usage
  usageView.hidden = !usage
  for (const link of document.querySelectorAll('nav a')) {
    if (link.dataset.view === (usage ? 'usage' : 'chat')) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  document.querySelector('#view-title').textContent = usage ? 'AI 用量' : heads.find(item => item.id === chat)?.title || '新对话'
  if (usage) void refresh()
}

function renderList() {
  chatList.replaceChildren()
  if (!heads.length) chatList.append(element('p', '', '暂无对话'))
  for (const item of heads) {
    const link = element('a', 'history-link', item.title)
    link.href = linkFor(item.id)
    link.title = item.title
    if (item.id === chat) link.setAttribute('aria-current', 'page')
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      void selectChat(item.id)
    })
    chatList.append(link)
  }
  showView()
}

function remember(head) {
  if (!head) return
  heads = [head, ...heads.filter(row => row.id !== head.id)].sort((a, b) => b.updated - a.updated)
  renderList()
}

function renderCard(item) {
  const book = item.kind === 'book' && /^\/apps\/xinzhi-reader\/read\/server-[0-9a-f]{64}$/.test(item.href)
  const weekly = item.kind === 'weekly' && item.href === '/weekly/'
  const usage = item.kind === 'usage' && item.href === '/agent/#usage'
  if (!book && !weekly && !usage) return null
  const href = usage ? linkFor(chat) + '#usage' : item.href
  const anchor = element('a', 'card ' + item.kind)
  anchor.href = href
  const mark = book ? [...item.title.trim()][0] || '书' : weekly ? '周' : '量'
  const art = element('div', 'card-art', mark)
  art.setAttribute('aria-hidden', 'true')
  const copy = element('div', 'card-copy')
  const label = book ? '阅读·书' : weekly ? '每周回顾' : 'AI 工作台'
  const action = book ? '打开阅读' : weekly ? '查看归档' : '查看用量'
  copy.append(element('small', '', label), element('strong', '', item.title), element('span', '', action))
  const arrow = element('span', 'card-go', '↗')
  arrow.setAttribute('aria-hidden', 'true')
  anchor.append(art, copy, arrow)
  return anchor
}

function messageNode(message, retry) {
  const root = element('article', 'turn ' + message.role)
  if (message.role === 'user') {
    root.append(element('p', '', message.text))
    return root
  }
  const mark = element('span', 'turn-mark', 'i')
  mark.setAttribute('aria-hidden', 'true')
  const content = element('div', 'turn-body')
  if (message.reasoning) {
    const details = element('details', 'thought')
    details.append(element('summary', '', '思考过程'), element('p', '', message.reasoning))
    content.append(details)
  }
  if (message.text) content.append(element('p', '', message.text))
  const cards = (message.cards || []).map(renderCard).filter(Boolean)
  if (cards.length) {
    const group = element('div', 'cards')
    group.append(...cards)
    content.append(group)
  }
  if (message.mode === 'fallback') content.append(element('p', 'note', '模型暂不可用，本次由快捷查询处理。'))
  if (message.error && retry) {
    const button = element('button', 'retry', '重试')
    button.type = 'button'
    button.addEventListener('click', () => retry())
    content.append(button)
  }
  root.append(mark, content)
  return root
}

function pendingNode(turn) {
  const root = messageNode({ role: 'assistant' })
  const content = root.querySelector('.turn-body')
  const state = element('div', 'in-flight', stages[turn.stage] || stages.pending)
  state.setAttribute('role', 'status')
  const details = element('details', 'thought')
  details.hidden = !turn.reasoning
  details.open = Boolean(turn.reasoning)
  const thought = element('p', '', turn.reasoning)
  details.append(element('summary', '', '思考过程'), thought)
  const preview = element('p', '', turn.preview)
  preview.hidden = !turn.preview
  content.append(state, details, preview)
  turn.view = { state, details, thought, preview }
  return root
}

function scrollLatest() {
  stream.scrollTop = stream.scrollHeight
}

function renderMessages() {
  const nodes = []
  const lastUser = messages.findLastIndex(message => message.role === 'user')
  const turn = active?.chat === chat ? active : null
  for (const [index, message] of messages.entries()) {
    const canRetry = message.error && index === lastUser + 1 && !turn && !remotePending
    nodes.push(messageNode(message, canRetry ? () => void sendTurn(messages[lastUser].text, message.requestId) : null))
  }
  if (turn) {
    nodes.push(pendingNode(turn))
  } else if (remotePending) {
    nodes.push(pendingNode({ stage: 'pending', reasoning: '', preview: '' }))
  } else if (lastUser >= 0 && lastUser === messages.length - 1) {
    const message = messages[lastUser]
    nodes.push(messageNode({ role: 'assistant', text: '上一条消息还没有完成。', error: true },
      () => void sendTurn(message.text, message.requestId)))
  }
  welcome.hidden = nodes.length > 0 || loading
  transcript.replaceChildren(...nodes)
  send.disabled = loading || Boolean(active) || remotePending
  scrollLatest()
}

async function loadChat(id, sequence) {
  try {
    const data = await api('conversations/' + id)
    if (sequence !== revision) return
    messages = data.messages
    remotePending = Boolean(data.pending)
    if (remotePending && active?.chat !== id) {
      poll = setTimeout(() => void loadChat(id, sequence), 1150)
    }
  } catch (error) {
    if (sequence !== revision) return
    if (error.status === 404 && !active) {
      chat = null
      history.replaceState(null, '', linkFor(null) + location.hash)
    } else {
      setStatus(error.message)
    }
  } finally {
    if (sequence === revision) {
      loading = false
      renderList()
      renderMessages()
    }
  }
}

async function selectChat(id, { navigate = true, keepView = false } = {}) {
  const sequence = ++revision
  clearTimeout(poll)
  chat = id
  remotePending = false
  messages = []
  setStatus()
  if (navigate) history.pushState(null, '', linkFor(id) + (keepView ? location.hash : ''))
  setSidebar(false)
  if (active?.chat === id) {
    messages = active.messages
    loading = false
    renderList()
    renderMessages()
    return
  }
  loading = Boolean(id)
  renderList()
  renderMessages()
  if (id) await loadChat(id, sequence)
  if (!id && navigate && !chatView.hidden) textarea.focus()
}

async function readFrames(res, callback) {
  if (!res.ok) {
    const payload = await res.json().catch(() => null)
    throw new Error(payload?.error || '发送失败，请重试。')
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) if (line.trim()) callback(JSON.parse(line))
    if (done) break
  }
}

async function sendTurn(text, retryId) {
  if (active || loading || remotePending || !text) return
  const id = chat ?? crypto.randomUUID()
  const requestId = retryId ?? crypto.randomUUID()
  const optimistic = messages.filter(row => row.role !== 'assistant' || row.requestId !== requestId)
  if (!retryId) optimistic.push({ role: 'user', text, requestId })
  const turn = { chat: id, requestId, messages: optimistic, stage: 'pending', reasoning: '', preview: '', done: false }
  active = turn
  if (!chat) history.replaceState(null, '', linkFor(id))
  chat = id
  messages = optimistic
  textarea.value = ''
  setStatus()
  renderMessages()
  try {
    const res = await fetch('/agent/api/conversations/' + id + '/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestId, message: text, retry: Boolean(retryId) }),
    })
    await readFrames(res, frame => {
      if (frame.type === 'accepted') remember(frame.head)
      if (frame.type === 'error') throw new Error(frame.message)
      if (frame.type === 'done') {
        turn.done = true
        turn.messages.push(frame.message)
        remember(frame.head)
        return
      }
      const isVisible = chat === id && turn.view?.state.isConnected
      const nearEnd = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 140
      if (frame.type === 'stage') {
        turn.stage = frame.stage
        if (isVisible) turn.view.state.textContent = stages[turn.stage] || stages.pending
      }
      if (frame.type === 'reset') {
        turn.reasoning = ''
        turn.preview = ''
        if (isVisible) {
          turn.view.details.hidden = true
          turn.view.preview.hidden = true
        }
      }
      if (frame.type === 'reasoning') {
        const first = !turn.reasoning
        turn.reasoning += frame.text
        if (isVisible) {
          turn.view.details.hidden = false
          if (first) turn.view.details.open = true
          turn.view.thought.textContent = turn.reasoning
          turn.view.thought.scrollTop = turn.view.thought.scrollHeight
        }
      }
      if (frame.type === 'preview') {
        turn.preview = frame.text
        if (isVisible) {
          turn.view.preview.hidden = false
          turn.view.preview.textContent = turn.preview
        }
      }
      if (isVisible && nearEnd) scrollLatest()
    })
    if (!turn.done) throw new Error('连接断开，正在重新读取已保存的对话。')
  } catch (error) {
    if (chat === id) {
      try {
        const data = await api('conversations/' + id)
        if (chat === id) {
          turn.messages = data.messages
          remotePending = Boolean(data.pending)
          if (remotePending) poll = setTimeout(() => void loadChat(id, revision), 1150)
        }
      } catch {
        if (chat === id) {
          turn.messages = optimistic.filter(row => row.requestId !== requestId)
          if (!textarea.value) textarea.value = text
        }
      }
      if (chat === id) setStatus(error.message)
    }
  } finally {
    active = null
    if (chat === id) messages = turn.messages
    renderMessages()
  }
}

composer.addEventListener('submit', event => {
  event.preventDefault()
  void sendTurn(textarea.value.trim())
})
textarea.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return
  if (event.shiftKey && !event.metaKey && !event.ctrlKey) return
  event.preventDefault()
  if (!send.disabled && textarea.value.trim()) composer.requestSubmit()
})
for (const button of document.querySelectorAll('[data-prompt]')) {
  button.addEventListener('click', () => {
    textarea.value = button.dataset.prompt
    if (textarea.value.endsWith('《》')) {
      textarea.focus()
      textarea.setSelectionRange(textarea.value.length - 1, textarea.value.length - 1)
    } else {
      composer.requestSubmit()
    }
  })
}

function draw(canvas, days) {
  const ctx = canvas.getContext('2d')
  const width = canvas.width
  const height = canvas.height
  const peak = Math.max(1, ...days.map(day => day.input + day.output))
  const column = width / days.length
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#dedbd1'
  for (const y of [24, 48, 72, 95]) ctx.fillRect(0, y, width, 1)
  days.forEach((day, index) => {
    const input = Math.round(day.input / peak * 87)
    const output = Math.round(day.output / peak * 87)
    const x = index * column + 5
    ctx.fillStyle = '#596b68'
    ctx.fillRect(x, height - 1 - input, column - 10, input)
    ctx.fillStyle = '#be8977'
    ctx.fillRect(x, height - 1 - input - output, column - 10, output)
  })
  canvas.setAttribute('aria-label', '近 14 天的 Token 用量。' + days.filter(day => day.input || day.output)
    .map(day => day.day + '，输入 ' + day.input + '，输出 ' + day.output).join('。'))
}

function buildPanel(provider) {
  const panel = providerTemplate.content.firstElementChild.cloneNode(true)
  panel.querySelector('h2').textContent = provider.label
  const form = panel.querySelector('form')
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const button = form.querySelector('button')
    const status = form.querySelector('[role="status"]')
    button.disabled = true
    status.textContent = '正在保存…'
    try {
      const data = await api('providers', {
        method: 'PUT',
        body: JSON.stringify({
          provider: provider.id,
          model: form.elements.model.value.trim(),
          key: form.elements.key.value.trim(),
          tokenBudget: form.elements.budget.value ? Number(form.elements.budget.value) : null,
          selected: form.elements.selected.checked,
          removeKey: form.elements.removeKey.checked,
        }),
      })
      form.reset()
      renderOverview(data, provider.id)
      status.textContent = '已保存'
    } catch (error) {
      status.textContent = error.message
    } finally {
      button.disabled = false
    }
  })
  providerList.append(panel)
  panels.set(provider.id, panel)
  return panel
}

function renderOverview(data, saved) {
  const selected = data.providers.find(provider => provider.id === data.selected)
  document.querySelector('#active-model').textContent = selected?.configured ? selected.label + ' · ' + selected.model : '配置模型'
  for (const provider of data.providers) {
    const existing = panels.get(provider.id)
    const panel = existing || buildPanel(provider)
    const form = panel.querySelector('form')
    panel.querySelector('.provider-state').textContent = provider.configured
      ? (provider.id === data.selected ? '当前模型' : '已配置') : '待配置'
    panel.querySelector('.used').textContent = number.format(provider.monthUsed)
    panel.querySelector('.remaining').textContent = provider.remaining === null ? '未设预算' : number.format(provider.remaining)
    const balance = provider.balance
    const balanceRow = panel.querySelector('.balance-row')
    balanceRow.hidden = balance.status === 'unsupported'
    const messages = { missing: '配置 DeepSeek Key 后显示', invalid: 'API Key 无效', unavailable: '暂时无法更新' }
    balanceRow.querySelector('.balance').textContent = balance.status === 'ready'
      ? balance.balances.map(row => row.currency + ' ' + row.amount).join(' / ') : messages[balance.status] || ''
    balanceRow.querySelector('time').textContent = balance.checkedAt ? '更新于 ' + time.format(balance.checkedAt) : ''
    draw(panel.querySelector('canvas'), provider.days)
    panel.querySelector('.chart-axis span:first-child').textContent = provider.days[0].day.slice(5)
    panel.querySelector('.chart-axis span:last-child').textContent = provider.days.at(-1).day.slice(5)
    if (!existing || !panel.querySelector('details').open || saved === provider.id) {
      form.elements.model.value = provider.model
      form.elements.budget.value = provider.tokenBudget ?? ''
      form.elements.selected.checked = provider.id === data.selected
      form.elements.key.placeholder = provider.configured ? '已保存，留空保留' : '输入 API Key'
      form.querySelector('.remove').hidden = !provider.configured
    }
  }
}

async function refresh() {
  if (refreshing) return
  refreshing = true
  try {
    renderOverview(await api('overview'))
    usageStatus.textContent = ''
  } catch (error) {
    usageStatus.textContent = error.message
  } finally {
    refreshing = false
  }
}

document.querySelector('#refresh').addEventListener('click', refresh)
document.querySelector('#new-chat').addEventListener('click', () => void selectChat(null))
menuToggle.addEventListener('click', () => setSidebar(!sidebar.classList.contains('is-open')))
backdrop.addEventListener('click', () => {
  setSidebar(false)
  menuToggle.focus()
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && sidebar.classList.contains('is-open')) {
    setSidebar(false)
    menuToggle.focus()
  }
})
for (const nav of document.querySelectorAll('.nav-link')) {
  nav.addEventListener('click', () => setSidebar(false))
}
window.addEventListener('hashchange', showView)
window.addEventListener('popstate', () => {
  const id = new URL(location.href).searchParams.get('chat')
  if (id !== chat) void selectChat(id, { navigate: false })
  else showView()
})

async function initialize() {
  const initialChat = new URL(location.href).searchParams.get('chat')
  const startedAt = revision
  try {
    heads = (await api('conversations')).conversations
  } catch (error) {
    setStatus(error.message)
  }
  if (revision === startedAt && !active) {
    const id = initialChat ?? heads[0]?.id ?? null
    if (id && id !== initialChat) history.replaceState(null, '', linkFor(id) + location.hash)
    if (id) await selectChat(id, { navigate: false })
    else renderList()
  } else {
    renderList()
  }
}

showView()
void initialize()
void refresh()
setInterval(() => { if (!usageView.hidden && !document.hidden) void refresh() }, 60_000)
