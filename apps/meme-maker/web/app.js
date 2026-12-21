import { blank, newWork, workName, workStore } from './works.js'
import { validateCatalog, slotFor, localImage } from './materials.js'
import { formFragment, readForm, modes, templateIds, example, templatePage, tile, layout, findTarget, move, draw } from './poster.js'

const $ = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const canvas = $('canvas'), ctx = canvas.getContext('2d')
const paper = $('#paper'), workspace = $('.workspace')
const images = new Map(), pending = new Map(), local = new Map()
const works = workStore(() => window.localStorage)
let active
let past, future, localSerial = 0
const selected = modes.map((_,i) => i === 0 ? 4 : 0)
let assets = new Map()
let mode = 0, state = blank(0), plan, catalog = [], group = '精选'
let timer, frame, lastField
const current = () => state.items[selected[mode]]
const src = id => local.get(id)?.url || './library/' + id + '.jpg'
function notify(message) {
  const box = $('#notice')
  box.textContent = message
  box.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => box.hidden = true, 3000)
}
function button(parent, text, onClick, active = false) {
  const b = document.createElement('button')
  b.textContent = text
  b.classList.toggle('active', active)
  b.onclick = onClick
  parent.append(b)
  return b
}
function activate(selector, index) {
  all(selector).forEach((b, i) => {
    b.classList.toggle('active', i === index)
    b.setAttribute('aria-pressed', i === index)
  })
}

function load(id) {
  if (!id) return Promise.resolve()
  if (images.has(id)) return Promise.resolve(images.get(id))
  if (pending.has(id)) return pending.get(id)
  const img = new Image()
  img.src = src(id)
  const task = img.decode().then(() => {
    images.set(id, img)
    return img
  }).finally(() => pending.delete(id))
  pending.set(id, task)
  return task
}
function redraw() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => draw(ctx, state, plan, images, assets))
}
function outline(element, box) {
  element.hidden = !box
  if (!box) return
  Object.assign(element.style, {
    left: box.x / plan.width * 100 + '%', top: box.y / plan.height * 100 + '%',
    width: box.w / plan.width * 100 + '%', height: box.h / plan.height * 100 + '%'
  })
}
function fitPaper() {
  if (!plan || workspace.closest("main").hidden) return
  const scale = Math.min(workspace.clientWidth / plan.width, workspace.clientHeight / plan.height)
  paper.style.width = plan.width * scale + 'px'
  paper.style.height = plan.height * scale + 'px'
}
function paint() {
  releaseUnused()
  plan = layout(state,true)
  if (canvas.width !== plan.width || canvas.height !== plan.height) {
    canvas.width = plan.width
    canvas.height = plan.height
  }
  fitPaper()
  outline($('#selection'), mode === 2 ? null : plan.boxes.find(b => b.index === selected[mode]))
  $('#dimensions').textContent = plan.width + ' × ' + layout(state).height
  redraw()
  for (const {id} of state.items) {
    if (id && !images.has(id)) load(id).then(redraw).catch(() => notify('有图片加载失败，请换一张或重试'))
  }
}
function controls() {
  const m = current()
  $('#title').value = state.title
  $('#caption').value = m.caption
  $('#forms').hidden = mode !== 3
  $('#columns').hidden = mode !== 4
  $('#left').value = state.columns[0]
  $('#right').value = state.columns[1]
  const slot = slotFor(assets,m.id)
  $('#lettering').hidden = !slot
  $('#line').disabled = !slot
  $('#lineLabel').textContent = slot?.original ? '替换图内文字' : '图内加字'
  $('#line').value = slot ? m.line ?? slot.original : ''
  $('#caption').rows = mode === 1 ? 1 : 2
  $('#position').textContent = mode === 2 ? '图片设置' : '第 ' + (selected[mode]+1) + ' 张 / ' + state.items.length
  $('.step').hidden = mode === 2
  $('#ranking').hidden = $('#tiers').hidden = mode !== 1
  $('#repeat').hidden = mode !== 0
  $('#remove').disabled = state.items.length < 2
  $('#add').disabled = state.items.length >= 24
  if (mode === 1) {
    $('#tier').replaceChildren(...state.rows.map((name,i) => new Option(name, i)))
    $('#tier').value = m.row
    all('#rowNames input').forEach((input,i) => input.value = state.rows[i])
  }
  activate('#fit button', Number(m.fit))
  for (const key of ['zoom','x','y']) {
    const range = $('#' + key)
    range.value = Math.round(m[key] * 100)
    range.nextElementSibling.value = range.value + '%'
  }
}
function refresh() {
  $('#mode').textContent = modes[mode]
  status()
  $('#hint').textContent = mode === 1 ? '拖动调整档位或顺序 · 点档名改字' : '拖入素材换图 · 点文字编辑'
  controls()
  paint()
}
new ResizeObserver(fitPaper).observe(workspace)

function snapshot() {
  return structuredClone({state, index:selected[mode]})
}
// 仅保留当前画布和撤销/重做实际引用的临时图片。
function releaseUnused() {
  if (!local.size) return
  const keep = new Set()
  const collect = s => s.items.forEach(m => keep.add(m.id))
  collect(state)
  for (const work of works.list()) {
    collect(work.state)
    for (const entry of [...(work.past || []),...(work.future || [])]) collect(entry.state)
  }
  for (const [id, file] of local) {
    if (keep.has(id) || pending.has(id)) continue
    URL.revokeObjectURL(file.url)
    images.delete(id)
    local.delete(id)
  }
}
function historyButtons() {
  $('#undo').disabled = !past.length
  $('#redo').disabled = !future.length
}
function record(field) {
  // 所有操作先记撤销快照，等本次同步修改完成后再落盘，包括连续打字。
  const owner = active
  queueMicrotask(() => { if (active === owner) save() })
  if (field && lastField === field) return
  lastField = field
  past.push(snapshot())
  if (past.length > 50) past.shift()
  future.length = 0
  historyButtons()
}
function restore(from, to) {
  if (!from.length) return
  lastField = null
  const entry = from.pop()
  mode = entry.state.mode
  to.push(snapshot())
  state = entry.state
  selected[mode] = entry.index
  save()
  historyButtons()
  refresh()
}
$('#undo').onclick = () => restore(past, future)
$('#redo').onclick = () => restore(future, past)
document.addEventListener('keydown', e => {
  if ($('main').hidden || e.target.matches('input,textarea') || $('dialog[open]')) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    $(e.shiftKey ? '#redo' : '#undo').click()
  }
})
document.addEventListener('focusout', () => lastField = null)
function select(index) {
  lastField = null
  selected[mode] = (index + state.items.length) % state.items.length
  controls()
  paint()
}
function foldPanel(folded) {
  $('main').classList.toggle('folded',folded)
  $('#fold span').textContent = folded ? '展开' : '收起'
  $('#fold').setAttribute('aria-expanded',!folded)
}
function panel(editing) {
  foldPanel(false)
  $('main').classList.toggle('editing', editing)
  activate('#mobile [data-panel]', Number(editing))
}
all('#mobile [data-panel]').forEach(b => b.onclick = () => panel(b.dataset.panel === 'text'))
$('#fold').onclick = () => foldPanel(!$('main').classList.contains('folded'))
function displayEditor(show) {
  $('#chooser').hidden = show
  for (const el of all('main,nav,.actions')) el.hidden = !show
  window.scrollTo(0,0)
}
const picker = $('#picker')
$('#dismiss').onclick = () => picker.close()
function updateTotal() {
  const list = works.list()
  $('#total').textContent = list.length || ''
  $('#resume').hidden = !list.length
  if (list.length) {
    $('#resume').textContent = '继续编辑 · ' + workName(list[0]) + '  →'
    $('#resume').onclick = () => openWork(list[0])
  }
}

function address(push = false) {
  const url = new URL(location.href)
  url.hash = ''
  url.searchParams.delete('template')
  url.searchParams.delete('blank')
  if (!works.get(active.id)) url.searchParams.set('blank',mode)
  history[push ? 'pushState' : 'replaceState']({workId:active.id},'',url)
}
function save() {
  const first = !works.get(active.id)
  active.state = state
  works.save(active)
  if (first) address()
  status()
  if (first) {
    updateTotal()
    notify(active.temporary ? '浏览器无法保存，请及时导出' : '已在「我的作品」中创建草稿')
  }
}
function status() {
  const stored = works.get(active.id)
  const localPhoto = state.items.some(m => m.id.startsWith('local-'))
  const missing = state.items.some(m => m.missing)
  const hint = !stored ? '编辑后自动保存' : active.temporary ? '未保存 · 仅本页有效'
    : localPhoto ? '本地图刷新后需重选' : missing ? '请重新选择本地图' : '已保存到本机'
  $('#saved').textContent = hint
  $('#saved').title = workName(active) + ' · ' + hint
  $('#saved').classList.toggle('warning',!!active.temporary || localPhoto || missing)
}
function openWork(work, {push=true,create=false} = {}) {
  if (picker.open) picker.close()
  $('#notice').hidden = true
  active = work
  state = active.state
  mode = state.mode
  past = active.past ??= []
  future = active.future ??= []
  selected[mode] = state.items.findIndex(m => !m.id)
  if (selected[mode] < 0) selected[mode] = mode === 0 ? 4 : 0
  lastField = null
  if (push) address(true)
  if (create) save()
  $('#advanced').open = false
  historyButtons()
  displayEditor(true)
  panel(false)
  refresh()
  if (create && !active.temporary) notify('已新建「'+workName(active)+'」')
}
function createWork(source, name = '') {
  const work = newWork(source,name)
  const base = workName(work), names = new Set(works.list().map(workName))
  for (let i=2; names.has(workName(work)); i++) work.name = base+' ('+i+')'
  openWork(work,{create:true})
}
function preview(parent, poster) {
  const pic = document.createElement('canvas')
  parent.append(pic)
  const size = layout(poster)
  pic.width = size.width/3
  pic.height = Math.ceil(size.height/3)
  const pen = pic.getContext('2d')
  pen.scale(1/3,1/3)
  const render = () => draw(pen,poster,size,images,assets)
  render()
  Promise.allSettled(poster.items.map(m => load(m.id))).then(render)
}
let pickerPage = 0
$('#prevPage').onclick = () => showPicker(true,pickerPage-1)
$('#nextPage').onclick = () => showPicker(true,pickerPage+1)
function showPicker(templates, page = 0) {
  const grid = $('#choices')
  grid.replaceChildren()
  grid.classList.toggle('templates',templates)
  $('#pagination').hidden = true
  $('#pickerTitle').textContent = templates ? modes[mode]+' · 从模板新建' : '我的作品'
  $('#description').textContent = templates ? '选一个模板创建新作品，当前作品会保留。'
    : '草稿只保存在此浏览器。本地图片刷新后需要重新选择。'
  if (templates) {
    const {current,total,cards} = templatePage(mode,page)
    pickerPage = current
    $('#pagination').hidden = total <= 1
    $('#prevPage').disabled = current === 0
    $('#nextPage').disabled = current === total - 1
    $('#pageLabel').textContent = (current+1)+' / '+total
    cards.forEach(({name,index}) => {
      const poster = example(mode,index)
      const card = button(grid,'',() => createWork(poster))
      preview(card,poster)
      const title = document.createElement('strong')
      title.textContent = name
      card.append(title)
    })
  } else {
    const list = works.list()
    if (!list.length) {
      const empty = button(grid,'还没有作品，去选版式 →',() => { picker.close(); home() })
      empty.className = 'noWorks'
    }
    for (const work of list) {
      const entry = document.createElement('div')
      const card = button(entry,'',() => {
        if (active === work && !$('main').hidden) picker.close()
        else openWork(work)
      })
      preview(card,work.state)
      const name = document.createElement('strong')
      name.textContent = workName(work)
      const info = document.createElement('small')
      const date = new Date(work.updated).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
      info.textContent = modes[work.state.mode]+' · '+(work.temporary ? '仅本页' : date)
      card.append(name,info)
      const tools = document.createElement('div')
      tools.className = 'workActions'
      button(tools,'重命名',() => {
        const value = window.prompt('作品名称（不会改动画布标题）',workName(work))?.trim()
        if (!value) return
        work.name = value.slice(0,60)
        works.save(work)
        if (work === active) status()
        updateTotal()
        showPicker(false)
      })
      button(tools,'删除',() => {
        if (!window.confirm('删除「'+workName(work)+'」？删除后无法恢复。')) return
        if (!works.remove(work.id)) return window.alert('浏览器无法删除这份草稿')
        if (active === work) {
          active = null
          home(false)
        }
        updateTotal()
        releaseUnused()
        showPicker(false)
      })
      entry.append(tools)
      grid.append(entry)
    }
  }
  if (!picker.open) picker.showModal()
}
$('#works').onclick = () => showPicker(false)
$('#templates').onclick = () => showPicker(true)
$('#blank').onclick = () => createWork(blank(mode))
$('#copyWork').onclick = () => createWork(state,workName(active)+' 副本')
function home(push = true) {
  const url = new URL(location.href)
  url.searchParams.delete('template')
  url.searchParams.delete('blank')
  url.hash = ''
  history[push ? 'pushState' : 'replaceState'](null,'',url)
  showTypes()
}
$('#switch').onclick = () => home()
function navigate() {
  if (picker.open) picker.close()
  if (dialog.open) dialog.close()
  const work = works.get(history.state?.workId)
  if (work) return openWork(work,{push:false})
  if (history.state?.workId && !location.search) return home(false)
  const params = new URLSearchParams(location.search)
  const preset = params.get('template')
  const i = templateIds.findIndex(list => list.includes(preset))
  if (i >= 0) {
    const form = i === 3 && readForm(location.hash)
    return openWork(newWork(form || example(i,templateIds[i].indexOf(preset))),{push:false})
  }
  const raw = params.get('blank')
  if (raw !== null && /^\d+$/.test(raw) && modes[Number(raw)]) return openWork(newWork(blank(Number(raw))),{push:false})
  showTypes()
}
window.addEventListener('popstate',navigate)
function showTypes() {
  $('#notice').hidden = true
  updateTotal()
  displayEditor(false)
  if ($('#cards').children.length) return
  const colors = ['#dcf8ab','#ffddbe','#f8d5e4','#cdecff','#ded6ff','#ffed9b']
  for (const i of [0,1,3,4,5,2]) {
    const item = button($('#cards'),'',() => openWork(newWork(blank(i))))
    const stage = document.createElement('span')
    stage.className = 'sample'
    stage.style.setProperty('--paper',colors[i])
    const preview = document.createElement('canvas')
    const title = document.createElement('strong')
    title.textContent = modes[i]
    item.append(stage,title)
    stage.append(preview)
    const demo = example(i), size = layout(demo)
    preview.width = size.width/2
    preview.height = size.height/2
    const pen = preview.getContext('2d')
    pen.scale(.5,.5)
    const tasks = demo.items.map(m => load(m.id))
    if (demo.items.some(m => m.line)) tasks.push(libraryReady)
    Promise.allSettled(tasks).then(() => draw(pen,demo,size,images,assets))
  }
}
$('#shareForm').onclick = async () => {
  const url = new URL(location.pathname,location.origin)
  url.searchParams.set('template',templateIds[3][0])
  url.hash = formFragment(state)
  try {
    await navigator.clipboard.writeText(url.href)
    notify('空表链接已复制，只含标题和题目')
  } catch { window.prompt('复制链接给朋友，只含标题和题目',url.href) }
}
$('#empty').onclick = () => {
  record()
  state.items = state.items.map(m => tile('',m.caption))
  select(0)
  panel(false)
}
for (const [i,id] of ['left','right'].entries()) {
  $('#'+id).oninput = e => {
    record(e.target)
    state.columns[i] = e.target.value
    paint()
  }
}
$('#line').oninput = e => {
  if (!slotFor(assets,current().id)) return
  record(e.target)
  const value = e.target.value.split('\n').slice(0,2).join('\n')
  if (value !== e.target.value) e.target.value = value
  current().line = value
  redraw()
}
$('#prev').onclick = () => select(selected[mode]-1)
$('#next').onclick = () => select(selected[mode]+1)
$('#title').oninput = e => {
  record(e.target)
  state.title = e.target.value
  paint()
}
$('#caption').oninput = e => {
  record(e.target)
  const value = e.target.value.split('\n').slice(0,mode === 1 ? 1 : 2).join('\n')
  if (value !== e.target.value) e.target.value = value
  current().caption = value
  paint()
}
state.rows.forEach((_,i) => {
  const input = document.createElement('input')
  input.maxLength = 6
  input.setAttribute('aria-label','第' + (i+1) + '档')
  input.oninput = () => {
    record(input)
    state.rows[i] = input.value
    $('#tier').options[i].text = input.value
    paint()
  }
  $('#rowNames').append(input)
})
$('#tier').onchange = e => {
  record()
  current().row = Number(e.target.value)
  paint()
}
$('#add').onclick = () => {
  record()
  state.items.push(tile(current().id, '', current().row))
  select(state.items.length-1)
  panel(false)
}
$('#remove').onclick = () => {
  record()
  state.items.splice(selected[mode],1)
  select(Math.min(selected[mode], state.items.length-1))
}
all('#fit button').forEach((b,i) => b.onclick = () => {
  record()
  Object.assign(current(), { fit: Boolean(i), zoom: 1, x: 0, y: 0 })
  controls()
  paint()
})
all('input[type=range]').forEach(input => {
  input.oninput = () => {
    record(input)
    current()[input.id] = input.value / 100
    input.nextElementSibling.value = input.value + '%'
    redraw()
  }
  input.onchange = () => lastField = null
})
$('#repeat').onclick = () => {
  record()
  state.items = state.items.map((m,i) => i === 4 ? m : {...current(), caption:m.caption})
  controls()
  paint()
}

const filters = $('#filters'), results = $('#results')
const groups = ['精选','诡秘之主','新图','可改字','全部','抽象','奶蛙','毛绒','猫猫','负鼠','熊猫头','狗狗','打工','无语','发疯','可爱','吃瓜','拒绝','开心','难过','求求了']
const moods = { 打工:/工作|上班|老板|下班|工资|方案|周一|领导|压力|需求|打工|加班|代码|职业|程序员|收到|办不到/,
  无语:/无语|问号|愣|震惊|呆|什么|生无可恋|惊讶|不懂|疑问/,发疯:/疯|啊|爆炸|崩溃|闹|气死|焦头|不行|生气|愤怒|暴躁/,
  可爱:/可爱|爱心|爱你|害羞|乖|喜欢|亲亲|撒娇|开心|比心/,吃瓜:/吃瓜|看戏|围观|热闹|看看|暗中|观察|八卦/,
  拒绝:/不行|拒绝|不要|办不到|不想|不去|再见|告辞|先走|打扰|不听|躲|溜了/,开心:/开心|笑|哈哈|耶|快乐|好耶|高兴|鼓掌/,
  难过:/哭|悲伤|流泪|委屈|难受|伤心|难过|累了|落泪|眼泪|崩溃/,求求了:/求|拜托|可怜|给我|给点|救命/ }
let matches = [], shown = 0
function batch() {
  for (const {id,group:g,name:title,type} of matches.slice(shown,shown+42)) {
    const b = button(results,'',() => replace(id))
    const img = new Image()
    b.title = g + ' · ' + title
    img.alt = title
    img.loading = 'lazy'
    img.draggable = false
    img.src = src(id)
    b.dataset.id = id
    b.append(img)
    if (type === 'editable') {
      const badge = document.createElement('span')
      badge.className = 'badge'
      badge.textContent = slotFor(assets,id).original ? '换字' : '加字'
      b.append(badge)
    }
    const handle = document.createElement('span')
    handle.className = 'handle'
    handle.textContent = '✥'
    handle.setAttribute('aria-hidden','true')
    b.append(handle)
    shown++
  }
}
function filter() {
  const q = $('#query').value.trim().toLowerCase()
  matches = catalog.filter(({id,group:g,name,type}) => {
    const text = (name + g + (type === 'editable' ? '可改字' + (slotFor(assets,id).original ? '换字' : '加字') : '')).toLowerCase()
    if (q) return text.includes(q) || Object.hasOwn(moods,q) && moods[q].test(text)
    if (group === '新图') return id.startsWith('s')
    if (group === '可改字') return type === 'editable'
    return group === '全部' || group === '精选' || (moods[group] ? moods[group].test(text) : g === group)
  })
  if (!q && group === '精选') matches = matches.slice(0,66 + catalog.filter(item => item.group === '诡秘之主').length)
  $('#count').textContent = group === '精选' && !q ? catalog.length : matches.length + '/' + catalog.length
  results.replaceChildren()
  results.scrollTop = 0
  shown = 0
  batch()
  if (!shown) {
    const msg = document.createElement('p')
    msg.textContent = '没搜到，试试「猫」或「无语」'
    results.append(msg)
  }
  for (const b of filters.children) b.classList.toggle('active',!q && b.textContent === group)
}
function categories() {
  filters.replaceChildren()
  const tabs = [...new Set([...groups,...catalog.map(m => m.group)])]
  for (const name of tabs) button(filters, name, () => {
    group = name
    $('#query').value = ''
    filter()
  })
  filter()
}
results.onscroll = () => {
  if (shown < matches.length && results.scrollTop + results.clientHeight >= results.scrollHeight-300) batch()
}
$('#query').oninput = filter
function replace(id, index = selected[mode]) {
  record()
  const m = state.items[index]
  state.items[index] = tile(id,m.caption,m.row)
  if (mode !== 1 && !m.id && state.items.some(m => !m.id)) select(state.items.findIndex(m => !m.id))
  else select(index)
}
$('#shuffle').onclick = () => {
  if (!matches.length) return notify('请先选一个有图片的分类')
  record()
  let pool = []
  state.items.forEach((m,i) => {
    if (!pool.length) pool = [...matches]
    const [{id}] = pool.splice(Math.floor(Math.random()*pool.length),1)
    state.items[i] = tile(id,m.caption,m.row)
  })
  controls()
  paint()
}
$('#upload').onclick = () => $('#files').click()
async function importFiles(files, index) {
  const added = []
  const original = state
  for (const file of [...files].slice(0,original.items.length)) {
    if (!file.type.startsWith('image/')) continue
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const size = Math.min(1,1600 / Math.max(img.width,img.height))
      const preview = document.createElement('canvas')
      preview.width = Math.max(1,Math.round(img.width * size))
      preview.height = Math.max(1,Math.round(img.height * size))
      preview.getContext('2d').drawImage(img,0,0,preview.width,preview.height)
      const blob = await new Promise(resolve => preview.toBlob(resolve,'image/png'))
      const id = 'local-' + localSerial++
      if (blob) added.push([id,localImage(URL.createObjectURL(blob))])
    } catch { notify('未能读取 ' + file.name) }
    finally { URL.revokeObjectURL(url) }
  }
  if (!added.length) return notify('请选择可读取的图片')
  if (state !== original || $('main').hidden) {
    for (const [,file] of added) URL.revokeObjectURL(file.url)
    return
  }
  record()
  added.forEach(([id,file],i) => {
    local.set(id,file)
    const n = (index+i) % state.items.length, m = state.items[n]
    state.items[n] = tile(id,m.caption,m.row)
  })
  select(index)
}
$('#files').onchange = e => {
  importFiles([...e.target.files], selected[mode])
  e.target.value = ''
}
function hit(e) {
  const r = paper.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return {}
  return findTarget(plan, (e.clientX-r.left)*plan.width/r.width, (e.clientY-r.top)*plan.height/r.height)
}
paper.ondragover = e => e.preventDefault()
paper.ondrop = e => {
  e.preventDefault()
  importFiles(e.dataTransfer.files, hit(e).index ?? selected[mode])
}
function edit(field) {
  panel(true)
  field.focus()
  field.select()
  field.scrollIntoView({block:'nearest'})
}
paper.ondblclick = e => {
  if (!hit(e).field) edit($('#line').disabled ? $('#caption') : $('#line'))
}
let drag, dragFrame
function begin(e, from, id, owner) {
  if (drag || e.button !== 0 || !e.isPrimary) return
  owner.setPointerCapture(e.pointerId)
  drag = { owner, pointer:e.pointerId, x:e.clientX, y:e.clientY, id, from }
}
paper.onpointerdown = e => {
  const {index,field,row} = hit(e)
  if (index != null) select(index)
  if (field) return edit(field === 'row' ? all('#rowNames input')[row] : $('#'+field))
  if (index == null) return
  if (mode !== 2 && current().id) begin(e,index,current().id,paper)
}
results.onpointerdown = e => {
  const b = e.target.closest('button')
  if (b) begin(e,null,b.dataset.id,b)
}
document.addEventListener('pointermove', e => {
  if (!drag || drag.pointer !== e.pointerId) return
  if (!drag.ghost) {
    if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y) < 7) return
    const ghost = drag.ghost = new Image()
    ghost.id = 'ghost'
    ghost.src = src(drag.id)
    document.body.append(ghost)
  }
  cancelAnimationFrame(dragFrame)
  dragFrame = requestAnimationFrame(() => {
    drag.ghost.style.transform = 'translate3d(' + (e.clientX-48) + 'px,' + (e.clientY-54) + 'px,0) rotate(-5deg)'
    const target = hit(e), band = plan.bands[target.row]
    const box = plan.boxes.find(b => b.index === target.index)
    outline($('#target'), box || (band ? {x:32,y:band.y,w:1136,h:band.h} : null))
  })
})
function finish(e) {
  if (!drag || drag.pointer !== e.pointerId) return
  const d = drag
  drag = null
  cancelAnimationFrame(dragFrame)
  if (!d.ghost) return
  d.ghost.remove()
  $('#target').hidden = true
  // Pointer capture also sends the subsequent click to the source button.
  const prevent = event => { event.preventDefault(); event.stopImmediatePropagation() }
  d.owner.addEventListener('click', prevent, {once:true,capture:true})
  setTimeout(() => d.owner.removeEventListener('click',prevent,true), 0)
  if (e.type !== 'pointerup') return
  const target = hit(e)
  if (d.from == null) {
    if (target.index != null) replace(d.id,target.index)
    else if (target.row != null) {
      const empty = state.items.findIndex(m => m.row === target.row && !m.id)
      if (empty >= 0) return replace(d.id,empty)
      if (state.items.length >= 24) return notify('最多放 24 张图')
      record()
      state.items.push(tile(d.id,'',target.row))
      select(state.items.length-1)
    }
  } else if (target.index !== d.from && (target.index != null || target.row != null)) {
    record()
    const moving = current()
    move(state,d.from,target)
    select(mode === 1 ? state.items.indexOf(moving) : target.index)
  }
}
for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type, finish)

const dialog = $('#output')
let outputURL, outputBlob
$('#export').onclick = async () => {
  $('#export').disabled = true
  try {
    const poster = structuredClone(state), size = layout(poster)
    if (poster.items.some(m => m.line) && !await libraryReady) return notify('图库未加载，暂时无法导出图内文字')
    await Promise.all(poster.items.map(m => load(m.id)))
    const output = document.createElement('canvas')
    output.width = size.width
    output.height = size.height
    draw(output.getContext('2d'),poster,size,images,assets)
    outputBlob = await new Promise(resolve => output.toBlob(resolve,'image/png'))
    outputURL = URL.createObjectURL(outputBlob)
    $('#finished').src = $('#download').href = outputURL
    $('#download').download = (poster.title || '梗图') + '.png'
    $('#copy').hidden = !navigator.clipboard?.write || !window.ClipboardItem
    $('#copy').textContent = '复制图片'
    dialog.showModal()
  } catch { notify('有图片加载失败，请换图或重试') }
  finally { $('#export').disabled = false }
}
$('#close').onclick = () => dialog.close()
dialog.onclose = () => URL.revokeObjectURL(outputURL)
$('#copy').onclick = async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({'image/png':outputBlob})])
    $('#copy').textContent = '已复制'
  } catch { $('#copy').textContent = '请下载图片' }
}
panel(false)
updateTotal()
const libraryReady = fetch('./library/index.json').then(r => r.json()).then(list => {
  assets = validateCatalog(list)
  catalog = list
  categories()
  if (!$('main').hidden) { controls(); redraw() }
  if (picker.open) showPicker($('#choices').classList.contains('templates'),pickerPage)
  return true
}).catch(() => {
  notify('图库加载失败，仍可用本地图片制作')
  return false
})
navigate()
