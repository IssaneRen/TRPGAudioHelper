const chatView = document.querySelector('#chat')
const usageView = document.querySelector('#usage')
const usageStatus = document.querySelector('#usage-status')
const stream = document.querySelector('#stream')
const composer = document.querySelector('#composer')
const textarea = document.querySelector('#message')
const send = document.querySelector('#send')
const providerList = document.querySelector('#providers')
const providerTemplate = document.querySelector('#provider-template')
const number = new Intl.NumberFormat('zh-CN')
const time = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' })
const history = []
const panels = new Map()
let refreshing = false

async function api(path, options = {}) {
  const res = await fetch('/agent/api/' + path, { ...options, headers: { 'content-type': 'application/json' } })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '暂时无法连接。')
  return data
}

function showView() {
  const usage = location.hash === '#usage'
  chatView.hidden = usage
  usageView.hidden = !usage
  for (const link of document.querySelectorAll('nav a')) {
    if (link.dataset.view === (usage ? 'usage' : 'chat')) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  if (usage) void refresh()
}

function appendTurn(role, text, cards = [], mode) {
  const turn = document.createElement('article')
  turn.className = 'turn ' + role
  const body = document.createElement('p')
  body.textContent = text
  turn.append(body)
  for (const card of cards) {
    const isBook = card.kind === 'book' && /^\/apps\/xinzhi-reader\/read\/server-[0-9a-f]{64}$/.test(card.href)
    if (!isBook && !['/weekly/', '/agent/#usage'].includes(card.href)) continue
    const link = document.createElement('a')
    link.className = 'card'
    link.href = card.href
    const title = document.createElement('strong')
    title.textContent = card.title
    const action = document.createElement('span')
    action.textContent = (isBook ? '打开阅读' : '打开') + ' ↗'
    link.append(title, action)
    turn.append(link)
  }
  if (mode === 'fallback') {
    const note = document.createElement('small')
    note.textContent = '模型暂不可用，已使用快捷查询。'
    turn.append(note)
  }
  stream.append(turn)
  stream.scrollTop = stream.scrollHeight
  return turn
}

composer.addEventListener('submit', async event => {
  event.preventDefault()
  const message = textarea.value.trim()
  if (!message || send.disabled) return
  textarea.value = ''
  send.disabled = true
  appendTurn('user', message)
  const pending = appendTurn('assistant', '处理中…')
  try {
    const result = await api('chat', { method: 'POST', body: JSON.stringify({ message, history: history.slice(-6) }) })
    pending.remove()
    appendTurn('assistant', result.text, result.cards, result.mode)
    history.push({ role: 'user', text: message }, { role: 'assistant', text: result.text })
    if (history.length > 6) history.splice(0, history.length - 6)
  } catch (error) {
    pending.remove()
    appendTurn('assistant', error.message)
  } finally {
    send.disabled = false
    if (!chatView.hidden) textarea.focus()
  }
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
  ctx.fillStyle = '#d4d8c9'
  for (const y of [24, 48, 72, 95]) ctx.fillRect(0, y, width, 1)
  days.forEach((day, index) => {
    const input = Math.round(day.input / peak * 87)
    const output = Math.round(day.output / peak * 87)
    const x = index * column + 5
    ctx.fillStyle = '#547654'
    ctx.fillRect(x, height - 1 - input, column - 10, input)
    ctx.fillStyle = '#a6bc8e'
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
window.addEventListener('hashchange', showView)
showView()
void refresh()
setInterval(() => { if (!usageView.hidden && !document.hidden) void refresh() }, 60_000)
