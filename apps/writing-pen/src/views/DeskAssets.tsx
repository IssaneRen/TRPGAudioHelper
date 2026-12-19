import { useCallback, useEffect, useRef, useState } from 'react'
import { api, tables } from '../lib/fu-sync'

type Asset = { id: string; name: string; size: number; uploader: string }
type Library = { items: Asset[]; used: number; limit: number }
const mb = 1024 * 1024
const size = (n: number) => n >= mb ? (n / mb).toFixed(2) + ' MB' : Math.ceil(n / 1024) + ' KB'

function Thumbnail({ url, user, name }: { url: string; user: string; name: string }) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      fetch(url, { headers: { 'X-Fu-Account': user }, signal: controller.signal })
        .then(response => {
          if (!response.ok) throw new Error()
          return response.blob()
        })
        .then(blob => {
          if (controller.signal.aborted) return
          objectUrl = URL.createObjectURL(blob)
          setSrc(objectUrl)
        })
        .catch(() => { if (!controller.signal.aborted) setError(true) })
    })
    observer.observe(ref.current!)
    return () => {
      observer.disconnect()
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, user])
  return <span className="desk-thumb" ref={ref}>
    {error ? '预览失败' : src && <img src={src} alt={name} onError={() => setError(true)} />}
  </span>
}

export default function DeskAssets({ owner, user, visible }: { owner: string; user: string; visible: boolean }) {
  const path = tables + '/' + encodeURIComponent(owner) + '/assets'
  const [library, setLibrary] = useState<Library>()
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [removeError, setRemoveError] = useState('')
  const [preview, setPreview] = useState<Asset>()
  const [page, setPage] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const result = await api<Library>(path, user)
      if (current === sequence.current) {
        setLibrary(result)
        setError('')
      }
    } catch (e) {
      if (current === sequence.current) setError((e as Error).message)
    }
  }, [path, user])
  useEffect(() => {
    if (visible) void refresh()
  }, [visible, refresh])
  async function upload(files: File[]) {
    if (!files.length || busy || !library) return
    setBusy(true)
    let used = library.used
    let count = 0
    const failures: string[] = []
    for (const file of files) {
      setMessage('正在上传 ' + (count + failures.length + 1) + ' / ' + files.length)
      try {
        if (file.size > mb) throw new Error('超过 1 MB')
        if (used + file.size > library.limit) throw new Error('剩余额度不足')
        const bitmap = await createImageBitmap(file).catch(() => null)
        if (!bitmap) throw new Error('图片无法解码')
        bitmap.close()
        await api(path + '?name=' + encodeURIComponent(file.name), user, { method: 'POST', body: file })
        used += file.size
        count++
      } catch (e) {
        failures.push(file.name + ' · ' + (e as Error).message)
      }
    }
    if (count) setPage(0)
    setMessage(['已上传 ' + count + ' 张', ...failures].join('\n'))
    await refresh()
    setBusy(false)
  }
  async function remove(item: Asset) {
    if (!window.confirm('从本桌删除「' + item.name + '」？所有成员都将无法再查看。')) return
    setBusy(true)
    try {
      await api(path + '/' + item.id, user, { method: 'DELETE' })
      dialog.current?.close()
      setMessage('已删除「' + item.name + '」')
    } catch (e) { setRemoveError((e as Error).message) }
    await refresh()
    setBusy(false)
  }
  const items = library?.items || []
  const pages = Math.max(1, Math.ceil(items.length / 24))
  const current = Math.min(page, pages - 1)
  return <section className="desk-assets" hidden={!visible} aria-label="素材库">
    <div className="desk-current-head">
      <h2>素材库 · {items.length}</h2>
      <small>本桌共享，地图引用的图片受存档保护　{library && '我的用量 ' + size(library.used) + ' / 80 MB'}</small>
      <button className="btn small" disabled={busy} onClick={() => void refresh()}>刷新</button>
    </div>
    <input hidden ref={picker} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif"
      onChange={e => {
        void upload(Array.from(e.target.files || []))
        e.target.value = ''
      }} />
    <button className="desk-drop" data-drag={drag} aria-disabled={busy || !library}
      onClick={() => { if (!busy && library) picker.current?.click() }}
      onDragOver={e => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => {
        e.preventDefault()
        setDrag(false)
        void upload(Array.from(e.dataTransfer.files))
      }}>
      {busy ? '处理中…' : '拖入图片，或点击选择'}　<small>PNG / JPEG / WebP / GIF · 每张 ≤ 1 MB</small>
    </button>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {visible && <div className="desk-gallery">
      {items.slice(current * 24, current * 24 + 24).map(item =>
        <button key={item.id} title={item.name} onClick={() => {
          setRemoveError('')
          setPreview(item)
          dialog.current?.showModal()
        }}>
          <Thumbnail url={path + '/' + item.id} user={user} name={item.name} />
          <span>{item.name}</span>
        </button>
      )}
    </div>}
    {pages > 1 && <div className="episode-actions">
      <button className="btn small" disabled={!current} onClick={() => setPage(current - 1)}>上一页</button>
      {current + 1} / {pages}
      <button className="btn small" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>下一页</button>
    </div>}
    <dialog ref={dialog} aria-label="预览图片" onClose={() => setPreview(undefined)}>
      {preview && <>
        {removeError && <p role="alert">{removeError}</p>}
        <Thumbnail key={preview.id} url={path + '/' + preview.id} user={user} name={preview.name} />
        <div className="episode-actions">
          <span>{preview.name} · {size(preview.size)} · {preview.uploader}</span>
          {(user === owner || user === preview.uploader) &&
            <button disabled={busy} className="btn small" onClick={() => void remove(preview)}>删除</button>}
          <button className="btn small" onClick={() => dialog.current?.close()}>关闭</button>
        </div>
      </>}
    </dialog>
  </section>
}
