import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { listBooks, useApp, uid, saveImportedBook, deleteBook, loadBook } from './store'
import { makeSampleBook } from './sample'
import type { Book } from './types'
import { exportBookJSON, exportBookMarkdown, parseImportFile } from './lib/io'
import WriteView from './views/WriteView'
import { useAdmin } from './lib/cloud'
import { CloudBooks, CloudSave } from './views/CloudBooks'
import OutlineView from './views/OutlineView'
import GraphView from './views/GraphView'
import CodexView from './views/CodexView'
import IdeasView from './views/IdeasView'
import StatsView from './views/StatsView'

import StudioGuide from './views/StudioGuide'
import ClueFlow from './views/ClueFlow'

const FuDesk = lazy(() => import('./views/FuDesk'))

const VIEWS = [
  { id:'guide', label:'开书向导' },
  { id: 'write', label: '写作' },
  { id: 'outline', label: '大纲' },
  { id: 'clues', label: '线索图' },
  { id: 'codex', label: '设定' },
] as const
const MORE_VIEWS = [
  { id: 'graph', label: '关系图' },
  { id: 'ideas', label: '灵感' },
  { id: 'stats', label: '统计' },
] as const

export default function App() {
  const book = useApp((s) => s.book)
  const view = useApp((s) => s.view)
  const openBook = useApp((s) => s.openBook)
  const closeBook = useApp((s) => s.closeBook)
  const setView = useApp((s) => s.setView)
  const dirty = useApp((s) => s.dirty)
  const [theme, setTheme] = useState<'night' | 'day'>(
    () => (localStorage.getItem('writing-pen:theme') as 'night' | 'day') || 'day',
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('writing-pen:theme', theme)
  }, [theme])

  // 全书字数（顶栏展示）
  const totalWords = book
    ? book.volumes.reduce((sum, v) => sum + v.chapters.reduce((s, c) => s + c.content.length, 0), 0)
    : 0

  const params = new URLSearchParams(location.search)
  const desk = params.get('desk') ?? params.get('fu')
  const admin = useAdmin(desk === null)
  if (desk !== null) return <Suspense fallback={<p>正在打开共写桌…</p>}><FuDesk owner={desk} /></Suspense>

  if (!book) return <Bookshelf onOpen={openBook} admin={admin} />

  return (
    <div className="app">
      <header className="topbar">
        <button className="btn small" onClick={() => {
          if (dirty) useApp.getState().markSaved()
          if (!useApp.getState().storageWarning || confirm('本机空间不足，离开会丢失未保存的内容。确认回到书架？')) closeBook()
        }} title="回到书架">← 书架</button>
        <div className="brand">
          <span className="mark">笔</span>
          <span>{book.title}</span>
          <span className="tag">{totalWords.toLocaleString()} 字{dirty ? ' · 未保存' : ''}</span>
        </div>
        <div className="spacer" />
        <nav className="viewtabs" aria-label="视图切换">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </nav>
        {admin && <CloudSave key={admin + ':' + book.id} admin={admin} book={book} />}
        <details className="tools-menu"><summary className="btn small">{MORE_VIEWS.find(v=>v.id===view)?.label??'更多'}</summary><div>
        {MORE_VIEWS.map(v=><button className="btn small" key={v.id} onClick={e=>{setView(v.id);e.currentTarget.closest('details')!.open=false}}>{v.label}</button>)}
        <ImportExportButtons />
        <button className="btn small" onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}>
          {theme === 'night' ? '日间' : '夜间'}
        </button></div></details>
      </header>
      <main className="workspace">
        {view === 'guide' && <StudioGuide key={book.id} />}
        {view === 'clues' && <ClueFlow />}
        {view === 'write' && <WriteView key={book.id} admin={admin} />}
        {view === 'outline' && <OutlineView />}
        {view === 'graph' && <GraphView />}
        {view === 'codex' && <CodexView />}
        {view === 'ideas' && <IdeasView />}
        {view === 'stats' && <StatsView />}
      </main>
    </div>
  )
}

function ImportExportButtons() {
  const fileRef = useRef<HTMLInputElement>(null)
  const book = useApp((s) => s.book)
  const setBook = useApp((s) => s.setBook)

  if (!book) return null

  const doExportJSON = () => exportBookJSON(book)
  const doExportMD = () => exportBookMarkdown(book)
  const doImport = async (file: File) => {
    const { book: imported } = await parseImportFile(file)
    if (!window.confirm(`导入《${imported.title}》将覆盖当前作品，继续？`)) return
    saveImportedBook(imported)
    setBook(imported)
  }

  return (
    <>
      <button className="btn small" onClick={doExportJSON} title="导出整书 JSON（含图谱与设定）">导出</button>
      <button className="btn small" onClick={doExportMD} title="导出正文 Markdown">正文MD</button>
      <button className="btn small" onClick={() => fileRef.current?.click()} title="导入整书 JSON">导入</button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) doImport(f).catch((err) => window.alert('导入失败：' + err.message))
          e.target.value = ''
        }}
      />
    </>
  )
}

function Bookshelf({ onOpen, admin }: { onOpen: (id: string) => void; admin: string }) {
  const [items, setItems] = useState(listBooks)
  const refresh = () => setItems(listBooks())

  const createBook = () => {
    const title = window.prompt('新书名称：', '未命名作品')
    if (!title) return
    const book: Book = {
      id: uid('bk'),
      title,
      volumes: [{ id: uid('v'), title: '第一卷', chapters: [{ id: uid('c'), title: '第一章', content: '' }] }],
      outline: { stages: [], threads: [], events: [] },
      entities: [],
      entityLinks: [],
      ideas: [],
      stats: { history: {} },
      dailyGoal: 1500,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    saveImportedBook(book)
    refresh()
    onOpen(book.id)
    useApp.getState().setView('guide')
  }

  const restoreSample = () => {
    const sample = makeSampleBook()
    if (loadBook(sample.id)) {
      if (!window.confirm('示例书已存在，重置其内容？')) return
    }
    saveImportedBook(makeSampleBook())
    refresh()
  }

  const removeBook = (id: string, title: string) => {
    if (!window.confirm(`删除《${title}》？该操作不可恢复，建议先导出备份。`)) return
    deleteBook(id)
    refresh()
  }

  return (
    <div className="shelf">
      <div className="shelf-inner">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <h1>写作·笔</h1>
          <span style={{ color: 'var(--text-dim)', letterSpacing: 2 }}>PEN STUDIO</span>
        </div>
        <p className="sub">{admin ? '编辑时自动保存到本机。点击「保存到服务器」后，可跨设备打开作品、回看章节修改。' : '章节、大纲、关系图谱与设定档案都在这里，数据保存在本机浏览器。'}</p>
        <p><a className="btn" href="?desk">TRPG 设定共写桌 ↗</a></p>
        {admin && <><CloudBooks key={admin} admin={admin} onOpen={onOpen} /><h2>本机书架</h2></>}
        <div className="shelf-grid">
          {items.map((b) => (
            <div key={b.id} className="book-card" onClick={() => onOpen(b.id)}>
              <div className="btitle">{b.title}</div>
              <div className="bmeta">
                {b.author ? b.author + ' · ' : ''}更新于 {new Date(b.updatedAt).toLocaleDateString()}
              </div>
              <button
                className="del"
                title="删除作品"
                onClick={(e) => {
                  e.stopPropagation()
                  removeBook(b.id, b.title)
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <button className="book-card" onClick={createBook} style={{ display: 'grid', placeItems: 'center', minHeight: 96, color: 'var(--text-dim)' }}>
            ＋ 新建作品 · 开始向导
          </button>
          {items.length === 0 && (
            <div className="book-card" onClick={restoreSample} style={{ display: 'grid', placeItems: 'center', minHeight: 96, color: 'var(--text-dim)' }}>
              载入示例书《山海遗事》
            </div>
          )}
        </div>
        {items.length > 0 && (
          <p style={{ marginTop: 18 }}>
            <button className="btn small" onClick={restoreSample}>重置示例书</button>
          </p>
        )}
      </div>
    </div>
  )
}
