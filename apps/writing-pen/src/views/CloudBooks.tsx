import { useEffect, useRef, useState } from 'react'
import { cloud, remember, revisionKey, timestamp, type Version } from '../lib/cloud'
import { loadBook, saveBook } from '../store'
import type { Book } from '../types'
import './cloud.css'

type Entry = Version & { id: string; title: string }
type Stored = Version & { book: Book }

export function CloudBooks({ admin, onOpen }: { admin: string; onOpen: (id: string) => void }) {
  const [books, setBooks] = useState<Entry[]>()
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [opening, setOpening] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    setMessage('')
    cloud<Entry[]>(admin, '', ctl.signal).then(data => { if (!ctl.signal.aborted) setBooks(data) }).catch(e => {
      if (!ctl.signal.aborted) setMessage(e.message)
    })
    return () => { ctl.abort(); request.current?.abort() }
  }, [admin, refresh])

  async function open(entry: Entry) {
    setOpening(entry.id)
    setMessage('')
    const ctl = new AbortController()
    request.current = ctl
    try {
      const { book, revision } = await cloud<Stored>(admin, '/' + entry.id, ctl.signal)
      if (ctl.signal.aborted) return
      const local = loadBook(entry.id)
      if (local && JSON.stringify(local) !== JSON.stringify(book) &&
        !confirm('云端《' + book.title + '》与本机稿不同。打开后将替换本机稿，未上传的修改会丢失。需要保留时请先取消并导出本机稿。继续打开吗？')) return
      if (!saveBook(book)) throw Error('本机空间不足，请先导出其他作品并释放空间。云端原稿已保留。')
      remember(admin, book.id, revision)
      onOpen(book.id)
    } catch (e) {
      if (!ctl.signal.aborted) setMessage((e as Error).message)
    } finally { setOpening('') }
  }

  return <section className="cloud-shelf">
    <div className="cloud-bar"><h2>云端书架</h2>
      <button className="btn small" disabled={!!opening} onClick={() => setRefresh(v => v + 1)}>刷新</button>
    </div>
    {message && <p role="alert">{message}</p>}
    {!message && !books?.length && <p>{books ? '在作品中点击「保存到服务器」，即可在这里打开。' : '正在读取…'}</p>}
    {books?.map(entry => <button key={entry.id} className="cloud-entry" disabled={!!opening} onClick={() => open(entry)}>
      <span>{entry.title}</span><small>第 {entry.revision} 版 · {timestamp(entry.savedAt)}</small>
      <strong>{opening === entry.id ? '读取中…' : '打开云端稿'}</strong>
    </button>)}
  </section>
}

export function CloudSave({ admin, book }: { admin: string; book: Book }) {
  const [base, setBase] = useState(() => Number(localStorage.getItem(revisionKey(admin, book.id))) || 0)
  const [initial] = useState(book)
  const [saved, setSaved] = useState<Book>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const check = useRef<AbortController | null>(null)
  useEffect(() => {
    // An imported or archived manuscript may already match the server on first use.
    const ctl = new AbortController()
    check.current = ctl
    cloud<Entry[]>(admin, '', ctl.signal).then(async entries => {
      if (!entries.some(entry => entry.id === initial.id)) return
      const remote = await cloud<Stored>(admin, '/' + initial.id, ctl.signal)
      if (!ctl.signal.aborted && JSON.stringify(initial) === JSON.stringify(remote.book)) {
        setBase(remote.revision)
        setSaved(initial)
        remember(admin, initial.id, remote.revision)
      }
    }).catch(() => { /* Explicit save reports connectivity and permission errors. */ })
    return () => ctl.abort()
  }, [admin, initial])

  async function save() {
    check.current?.abort()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await cloud<Version & { changed: number; unchanged: boolean }>(admin, '', undefined, { book, revision: base })
      setBase(result.revision)
      setSaved(book)
      remember(admin, book.id, result.revision)
      setMessage(result.unchanged ? '与云端一致' : '已保存到服务器' + (result.changed ? ' · ' + result.changed + ' 章更新' : ''))
    } catch (e) {
      setError(e instanceof TypeError ? '网络连接失败，请稍后重试。' : (e as Error).message)
    } finally { setBusy(false) }
  }
  return <div className="cloud-save">
    <button className="btn small" disabled={busy} onClick={save}>
      {busy ? '保存中…' : '保存到服务器'}
    </button>
    {error ? <div className="cloud-error" role="alert">{error}<button className="btn small" onClick={() => setError('')}>知道了</button></div>
      : <small role="status">{saved === book ? (message || '已同步') + ' · 第 ' + base + ' 版' : base ? '本机有修改' : '仅本机'}</small>}
  </div>
}
