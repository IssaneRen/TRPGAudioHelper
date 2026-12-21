import { example, modes, tile } from './poster.js'

export function blank(mode) {
  const state = example(mode)
  state.title = ''
  state.items = mode === 1 ? state.rows.map((_,row) => tile('','',row))
    : state.items.map(() => tile(''))
  return state
}

const prefix = 'meme-maker.work.v1.'
const validId = id => /^(s\d+|\d{3}-\d{3})$/.test(id)
const strings = (values,n) => Array.isArray(values) && values.length === n &&
  values.every(v => typeof v === 'string')

// 不保存对象地址、本地文件名、图像数据或撤销记录。
export function serializeWork({id, name, updated, state}) {
  const {mode, title, columns, rows} = state
  const items = state.items.map(m => {
    const {caption,row,x,y,fit,zoom} = m
    if (!validId(m.id)) return { ...tile('',caption,row), missing:!!m.id || !!m.missing }
    return {id:m.id,caption,row,x,y,fit,zoom,line:m.line}
  })
  return JSON.stringify({id,name,updated,state:{mode,title,columns,rows,items}})
}

function parseWork(raw, key) {
  const work = JSON.parse(raw)
  const {mode,title,items,columns,rows} = work.state
  if (key !== prefix+work.id || !Number.isFinite(work.updated) || typeof work.name !== 'string' ||
      !Number.isInteger(mode) || !modes[mode] || typeof title !== 'string' ||
      !strings(columns,2) || !strings(rows,5) || !Array.isArray(items) ||
      (mode === 1 ? items.length < 1 || items.length > 24 : items.length !== example(mode).items.length)) return
  for (const m of items) {
    if ((m.id !== '' && !validId(m.id)) || typeof m.caption !== 'string' ||
        !Number.isInteger(m.row) || m.row < 0 || m.row >= 5 ||
        ![m.x,m.y,m.zoom].every(Number.isFinite) ||
        (m.line != null && typeof m.line !== 'string')) return
  }
  return work
}

// 每件作品独立写入。浏览器禁用存储或配额耗尽时，仍可在本页切换和导出。
export function workStore(getStorage) {
  const cache = new Map()
  try {
    const storage = getStorage()
    for (let i=0; i<storage.length; i++) {
      const key = storage.key(i)
      if (!key?.startsWith(prefix)) continue
      try {
        const work = parseWork(storage.getItem(key),key)
        if (work) cache.set(work.id,work)
      } catch { /* 损坏的单条草稿不影响其他作品 */ }
    }
  } catch { /* 保存时显示仅本页可用 */ }
  return {
    get: id => cache.get(id),
    list: () => [...cache.values()].sort((a,b) => b.updated-a.updated),
    save(work) {
      work.updated = Date.now()
      cache.set(work.id,work)
      try {
        getStorage().setItem(prefix+work.id,serializeWork(work))
        work.temporary = false
      } catch { work.temporary = true }
    },
    remove(id) {
      try { getStorage().removeItem(prefix+id) }
      catch { if (!cache.get(id)?.temporary) return false }
      return cache.delete(id)
    }
  }
}

export function newWork(state, name = '') {
  return { id:crypto.randomUUID(), name, state:structuredClone(state), updated:Date.now(), past:[], future:[] }
}

export function workName(work) {
  return work.name || work.state.title.trim() || '未命名' + modes[work.state.mode]
}
