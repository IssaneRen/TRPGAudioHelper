import { useEffect, useRef, useState } from 'react'
import Quill from 'quill'
import { QuillBinding } from 'y-quill'
import 'quill/dist/quill.core.css'
import * as Y from 'yjs'
import TurndownService from 'turndown'
import { downloadMarkdown } from '../lib/io'
import { countWords } from '../lib/words'
import { api, connectDesk, RequestError, tables } from '../lib/fu-sync'
import FuMap from './FuMap'
import './fu.css'

const loginLink = () => '/account?next=' + encodeURIComponent(location.pathname + location.search + location.hash)
const roomLink = (id: string) => '?desk=' + encodeURIComponent(id)

export default function FuDesk({ owner }: { owner: string }) {
  const [user, setUser] = useState('')
  const [rooms, setRooms] = useState<{ owner: string; nickname: string; title?: string }[]>([])
  const [error, setError] = useState('')
  const [loginNeeded, setLoginNeeded] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    async function load() {
      const me = await api<{ id: string }>('/site-api/api/account/me', undefined, options)
      const list = await api<typeof rooms>(tables, me.id, options)
      setUser(me.id)
      setRooms(list)
    }
    load().catch((e) => {
      if (controller.signal.aborted) return
      if (e instanceof RequestError && e.status === 401) setLoginNeeded(true)
      else setError('读取共写桌失败，请刷新重试。')
    })
    return () => controller.abort()
  }, [])
  const current = rooms.find((room) => room.owner === owner)
  return (
    <main className="fu-page">
      <nav>
        <a href={owner ? '?desk' : location.pathname}>← {owner ? '共写桌列表' : '写作书架'}</a>
      </nav>
      <header>
        <h1>{current ? current.title || current.nickname + '的共写桌' : 'TRPG 设定共写桌'}</h1>
      </header>
      {error && <p role="alert">{error}</p>}
      {loginNeeded ? (
        <a className="btn" href={loginLink()}>
          登录账号进入共写桌
        </a>
      ) : !user ? (
        !error && <p>正在读取…</p>
      ) : owner ? (
        <Room user={user} owner={owner} title={current?.title || (current?.nickname || owner) + '的共写桌'} />
      ) : (
        <>
          <p>和团友一起讨论世界设定、记录团内约定、绘制地图。</p>
          <div className="fu-list">
            {rooms.map((r) => (
              <a key={r.owner} href={roomLink(r.owner)}>
                {r.title || (r.owner === user ? '我的共写桌' : r.nickname + '的共写桌')} <span>进入 →</span>
              </a>
            ))}
          </div>
          {!rooms.some((r) => r.owner === user) && (
            <button
              className="btn"
              onClick={async () => {
                try {
                  await api(tables, user, { method: 'POST' })
                  location.assign(roomLink(user))
                } catch (e) {
                  setError((e as Error).message)
                }
              }}
            >
              创建我的共写桌
            </button>
          )}
        </>
      )}
    </main>
  )
}

type Panel = 'map' | 'notes'
function focusedPanel(): Panel | null {
  return location.hash === '#map' ? 'map' : location.hash === '#notes' ? 'notes' : null
}

function Room({ user, owner, title }: { user: string; owner: string; title: string }) {
  const [focus, setFocus] = useState(focusedPanel)
  const returnY = useRef(0)
  function closePanel() {
    if (history.state?.deskPanel) history.back()
    else {
      history.replaceState(history.state, '', location.pathname + location.search)
      setFocus(null)
    }
  }
  function togglePanel(panel: Panel) {
    if (focus === panel) { closePanel(); return }
    returnY.current = window.scrollY
    history.pushState({...history.state, deskPanel: true}, '', '#' + panel)
    setFocus(panel)
  }
  useEffect(() => {
    function sync() { setFocus(focusedPanel()) }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing && focusedPanel()) { event.preventDefault(); closePanel() }
    }
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const prevFocus = useRef(focus)
  useEffect(() => {
    if (!focus && prevFocus.current) {
      document.querySelector<HTMLButtonElement>('[data-toggle="' + prevFocus.current + '"]')?.focus({preventScroll:true})
      window.scrollTo(0, returnY.current)
    }
    prevFocus.current = focus
  }, [focus])
  const [doc, setDoc] = useState<Y.Doc>()
  const [status, setStatus] = useState('正在连接…')
  const [error, setError] = useState('')
  useEffect(() => connectDesk(user, owner, setDoc, setStatus, setError), [user, owner])
  if (error)
    return (
      <p role="alert">
        {error} <a href={loginLink()}>登录账号</a>
      </p>
    )
  return (
    <>
      <div className="fu-room-bar">
        <span role="status">{status}</span>
        {doc && user === owner && <Members user={user} />}
      </div>
      {doc && (
        <div className="fu-work" data-focus={focus ?? undefined}>
          <section hidden={focus === 'map'} className="fu-notes-panel">
            <div className="fu-panel-head">
              <h2>{focus === 'notes' ? title : '设定正文'}</h2>
              {focus === 'notes' && <small role="status">{status}</small>}
              <button className="btn small" data-toggle="notes" aria-expanded={focus === 'notes'} onClick={()=>togglePanel('notes')}>
                {focus === 'notes' ? '返回共写桌' : '全屏写作'}
              </button>
            </div>
            <Notes doc={doc} title={title} />
          </section>
          <section hidden={focus === 'notes'} className="fu-map-panel">
            <div className="fu-panel-head">
              <h2>抽象地图</h2>
              {focus === 'map' && <small role="status">{status}</small>}
              <button className="btn small" data-toggle="map" aria-expanded={focus === 'map'} onClick={()=>togglePanel('map')}>
                {focus === 'map' ? '返回共写桌' : '全屏编辑地图'}
              </button>
            </div>
            <FuMap doc={doc} expanded={focus === 'map'} />
          </section>
        </div>
      )}
    </>
  )
}

function Members({ user }: { user: string }) {
  const [ids, setIds] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [message, setMessage] = useState('')
  const path = tables + '/' + encodeURIComponent(user) + '/members'
  return (
    <details
      className="fu-members"
      onToggle={(e) => {
        if (!e.currentTarget.open) return
        setLoaded(false)
        setMessage('')
        api<string[]>(path, user)
          .then((list) => {
            setIds(list.join(' '))
            setLoaded(true)
          })
          .catch((e) => setMessage(e.message))
      }}
    >
      <summary>管理成员</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            await api(path, user, {
              method: 'PUT',
              body: JSON.stringify(
                ids
                  .trim()
                  .split(/[，,\s]+/)
                  .filter(Boolean),
              ),
              headers: { 'Content-Type': 'application/json' },
            })
            setMessage('成员已保存')
          } catch (e) {
            setMessage((e as Error).message)
          }
        }}
      >
        <label>
          团友账号 ID（空格分隔）
          <input value={ids} disabled={!loaded} onChange={(e) => setIds(e.target.value)} />
        </label>
        <button className="btn" disabled={!loaded}>
          保存成员
        </button>
        <span role="status">{message}</span>
      </form>
    </details>
  )
}

function Notes({ doc, title }: { doc: Y.Doc; title: string }) {
  const editorRef = useRef<Quill | null>(null)
  const [words, setWords] = useState(() => countWords(doc.getText('notes').toString()))
  function exportNotes() {
    const editor = editorRef.current
    if (!editor) return
    const markdown = new TurndownService({headingStyle:'atx', bulletListMarker:'-'})
    downloadMarkdown(title, '# ' + title + '\n\n' + markdown.turndown(editor.getSemanticHTML()) + '\n')
  }
  const el = useRef<HTMLDivElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = el.current!
    const editor = document.createElement('div')
    host.append(editor)
    const quill = new Quill(editor, {
      placeholder: '记下一条设定…',
      formats: ['header', 'bold', 'italic', 'list', 'blockquote'],
      modules: { toolbar: false, history: { userOnly: true } },
    })
    quill.root.setAttribute('aria-label', '设定便笺')
    quill.root.setAttribute('role', 'textbox')
    quill.root.setAttribute('aria-multiline', 'true')
    const binding = new QuillBinding(doc.getText('notes'), quill)
    editorRef.current = quill
    const updateCount = () => setWords(countWords(quill.getText()))
    quill.on('text-change', updateCount)
    updateCount()
    const bar = toolbar.current!
    const buttons = Array.from(bar.querySelectorAll('button'))
    function active(button: HTMLButtonElement, formats: Record<string, unknown>) {
      return formats[button.dataset.format!] === (button.dataset.value === '2' ? 2 : button.dataset.value || true)
    }
    function refresh() {
      const range = quill.getSelection()
      if (!range) return
      const formats = quill.getFormat(range)
      buttons.forEach(button => button.setAttribute('aria-pressed', String(active(button, formats))))
    }
    function format(event: MouseEvent) {
      const button = (event.target as Element).closest('button')
      if (!button) return
      quill.focus()
      const value = button.dataset.value === '2' ? 2 : button.dataset.value || true
      quill.format(button.dataset.format!, active(button,quill.getFormat()) ? false : value, 'user')
      refresh()
    }
    bar.addEventListener('click',format)
    quill.on('editor-change', refresh)
    return () => {
      bar.removeEventListener('click',format)
      quill.off('editor-change',refresh)
      quill.off('text-change',updateCount)
      editorRef.current = null
      binding.destroy()
      quill.disable()
      editor.remove()
    }
  }, [doc])
  return <div className="fu-notes">
    <div ref={toolbar} className="fu-tools" role="toolbar" aria-label="文字格式" onMouseDown={e=>e.preventDefault()}>
      <button type="button" data-format="header" data-value="2">小标题</button>
      <button type="button" data-format="bold"><b>加粗</b></button>
      <button type="button" data-format="italic"><i>斜体</i></button>
      <button type="button" data-format="list" data-value="bullet">列表</button>
      <button type="button" data-format="blockquote">引用</button>
    </div>
    <div ref={el} className="fu-manuscript" />
    <div className="editor-foot"><span>{words} 字</span><button className="btn small" onClick={exportNotes}>导出 Markdown</button></div>
  </div>
}
