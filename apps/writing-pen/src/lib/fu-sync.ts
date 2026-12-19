import * as Y from 'yjs'

export const tables = '/site-api/api/writing/tables'

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, user?: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (user) headers.set('X-Fu-Account', user)
  const response = await fetch(path, { ...options, headers, cache: 'no-store', credentials: 'same-origin' })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new RequestError(
      response.status,
      typeof body.error === 'string' ? body.error : '请求失败（' + response.status + '）',
    )
  }
  return response.json()
}

function encode(data: Uint8Array) {
  let raw = ''
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(raw)
}
const decode = (raw: string) => Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))

export function connectDesk(
  user: string,
  owner: string,
  ready: (doc: Y.Doc) => void,
  status: (value: string) => void,
  denied: (message: string) => void,
  syncedRevision: (rev: number | null) => void,
) {
  const doc = new Y.Doc()
  const path = tables + '/' + encodeURIComponent(owner)
  const key = 'writing-pen:fu-pending:' + user + ':' + owner
  // Each open editor owns its journal. Replaying another tab's entry is safe for Yjs.
  const prefix = key + ':'
  let journal: string | null = null
  const recovered = new Set<string>()
  const abort = new AbortController()
  const options = { signal: abort.signal }
  let pending: Uint8Array[] = []
  let rev = -1
  let initialized = false
  let stopped = false
  let timer = 0
  let busy = false

  function persist() {
    const next = pending.length ? prefix + crypto.randomUUID() : null
    if (next) localStorage.setItem(next, encode(Y.mergeUpdates(pending)))
    if (journal) localStorage.removeItem(journal)
    journal = next
  }

  function schedule(delay: number) {
    window.clearTimeout(timer)
    if (!stopped) timer = window.setTimeout(sync, delay)
  }

  function onEdit(delta: Uint8Array, origin: unknown) {
    if (origin === 'server') return
    syncedRevision(null)
    pending.push(delta)
    status('正在保存…')
    try {
      persist()
    } catch {
      status('本机暂存空间已满，请保持页面打开')
    }
    if (!busy && pending.length === 1) schedule(200)
  }

  async function sync() {
    if (busy || stopped) return
    busy = true
    let delay = 1200
    try {
      const vector = initialized ? encode(Y.encodeStateVector(doc)) : ''
      const query = new URLSearchParams({ rev: String(rev) })
      if (vector && vector.length <= 4096) query.set('vector', vector)
      const remote = await api<{ rev: number; snapshot?: string }>(path + '?' + query, user, options)
      if (stopped) return
      if (remote.snapshot) Y.applyUpdate(doc, decode(remote.snapshot), 'server')
      rev = remote.rev
      if (!initialized) {
        for (const storedKey of Object.keys(localStorage)) {
          if (!storedKey.startsWith(prefix)) continue
          const raw = localStorage.getItem(storedKey)
          if (!raw) continue
          const update = decode(raw)
          Y.applyUpdate(doc, update, 'server')
          pending.push(update)
          recovered.add(storedKey)
        }
        const saved = sessionStorage.getItem(key)
        if (saved) {
          const update = decode(saved)
          Y.applyUpdate(doc, update, 'server')
          pending.push(update)
        }
        initialized = true
        doc.on('update', onEdit)
        ready(doc)
      }
      const count = pending.length
      if (count) {
        await api(path, user, {
          ...options,
          method: 'POST',
          body: new Blob([new Uint8Array(Y.mergeUpdates(pending))]),
        })
        if (stopped) return
        pending.splice(0, count)
        persist()
        for (const storedKey of recovered) localStorage.removeItem(storedKey)
        recovered.clear()
        sessionStorage.removeItem(key)
      }
      syncedRevision(count ? null : rev)
      status(pending.length ? '正在保存…' : '已同步')
      if (count || pending.length) delay = 100
    } catch (error) {
      if (stopped) return
      syncedRevision(null)
      if (error instanceof RequestError && [401, 403, 404].includes(error.status)) {
        stopped = true
        denied(error.status === 401 ? '登录已过期，请重新登录。' : '账号或共写权限已改变，请返回桌列表。')
      } else if (error instanceof RequestError && error.status === 409) {
        status(error.message)
        delay = 5000
      } else if (error instanceof RequestError && error.status === 413) {
        status('容量已满，待传修改保存在本机')
        delay = 15000
      } else {
        status('连接中断，等待重连…')
        delay = 2500
      }
    } finally {
      busy = false
      schedule(delay)
    }
  }

  const unload = (event: BeforeUnloadEvent) => {
    if (pending.length) event.preventDefault()
  }
  window.addEventListener('beforeunload', unload)
  void sync()
  return () => {
    stopped = true
    abort.abort()
    window.clearTimeout(timer)
    window.removeEventListener('beforeunload', unload)
    doc.destroy()
  }
}
