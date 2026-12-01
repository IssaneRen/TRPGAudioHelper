import { useEffect, useRef, useState } from 'react'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import * as Y from 'yjs'
import { api, connectDesk, RequestError, tables } from '../lib/fu-sync'
import FuMap from './FuMap'
import './fu.css'

const login = '/account?next=' + encodeURIComponent(location.pathname + location.search)
const roomLink = (id: string) => '?fu=' + encodeURIComponent(id)

export default function FuDesk({ owner }: { owner: string }) {
  const [user, setUser] = useState('')
  const [rooms, setRooms] = useState<{ owner: string; nickname: string }[]>([])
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
  const title = rooms.find((room) => room.owner === owner)?.nickname
  return (
    <main className="fu-page">
      <nav>
        <a href={owner ? '?fu' : location.pathname}>← {owner ? '共写桌列表' : '写作书架'}</a>
      </nav>
      <header>
        <h1>{owner && title ? title + '的共写桌' : 'FU 共写桌'}</h1>
      </header>
      {error && <p role="alert">{error}</p>}
      {loginNeeded ? (
        <a className="btn" href={login}>
          登录账号进入共写桌
        </a>
      ) : !user ? (
        !error && <p>正在读取…</p>
      ) : owner ? (
        <Room user={user} owner={owner} />
      ) : (
        <>
          <p>和团友在同一张桌上记设定、画地图。</p>
          <div className="fu-list">
            {rooms.map((r) => (
              <a key={r.owner} href={roomLink(r.owner)}>
                {r.owner === user ? '我的共写桌' : r.nickname + '的共写桌'} <span>进入 →</span>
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

function Room({ user, owner }: { user: string; owner: string }) {
  const [doc, setDoc] = useState<Y.Doc>()
  const [status, setStatus] = useState('正在连接…')
  const [error, setError] = useState('')
  useEffect(() => connectDesk(user, owner, setDoc, setStatus, setError), [user, owner])
  if (error)
    return (
      <p role="alert">
        {error} <a href={login}>登录账号</a>
      </p>
    )
  return (
    <>
      <div className="fu-room-bar">
        <span role="status">{status}</span>
        {doc && user === owner && <Members user={user} />}
      </div>
      {doc && (
        <div className="fu-work">
          <section>
            <h2>设定便笺</h2>
            <Notes doc={doc} />
          </section>
          <section>
            <h2>抽象地图</h2>
            <FuMap doc={doc} />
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

function Notes({ doc }: { doc: Y.Doc }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const text = doc.getText('notes')
    const undo = new Y.UndoManager(text)
    const view = new EditorView({
      parent: el.current!,
      doc: text.toString(),
      extensions: [
        EditorView.lineWrapping,
        placeholder('记下一条设定…'),
        EditorView.contentAttributes.of({ 'aria-label': '设定便笺' }),
        yCollab(text, null, { undoManager: undo }),
        keymap.of(yUndoManagerKeymap),
      ],
    })
    return () => {
      view.destroy()
      undo.destroy()
    }
  }, [doc])
  return <div ref={el} className="fu-notes" />
}
