import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Quill from 'quill'
import * as Y from 'yjs'
import { api, tables } from '../lib/fu-sync'
import {
  actors,
  changeText,
  decodeDesk,
  fingerprint,
  readSession,
  systems,
  type Actor,
  type Entry,
  type System,
} from '../lib/desk-session'
import FuMap from './FuMap'
import './desk-archives.css'

type Snapshot = Entry & { snapshot: string }
type HistoryItem = { entry: Entry; doc: Y.Doc }
type Props = { children: ReactNode; fullscreen: boolean; doc: Y.Doc; owner: string; user: string; title: string; revision: number | null }
const sessionDate = (iso: string) =>
  new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
const actorKeys = (s: System) => [...systems[s].stats, ...systems[s].fields]

function Character({ model, values, remove }: { model: Y.Map<string>; values: Actor; remove: () => void }) {
  const system = (values.system || 'FU') as System
  const [expanded, setExpanded] = useState(!values.name)
  return (
    <details
      className="episode-character"
      open={expanded}
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary>
        {values.role} · {values.name || '未命名角色'} <small>{systems[system].title}</small>
      </summary>
      <div className="episode-fields">
        <label>
          角色姓名
          <input value={values.name || ''} onChange={(e) => model.set('name', e.target.value)} />
        </label>
        {actorKeys(system).map((key) => (
          <label key={key}>
            {key}
            <input
              value={values[key] || ''}
              placeholder={system === 'FU' && systems.FU.stats.includes(key) ? '如 d8' : undefined}
              onChange={(e) => {
                if (e.target.value) model.set(key, e.target.value)
                else model.delete(key)
              }}
            />
          </label>
        ))}
      </div>
      <div className="episode-actions">
        {systems[system].source && (
          <a href={systems[system].source} target="_blank" rel="noreferrer">
            官方角色卡 ↗
          </a>
        )}
        <button type="button" onClick={remove}>
          移出本次角色记录
        </button>
      </div>
    </details>
  )
}

function CharacterChanges({ now, before }: { now: Record<string, Actor>; before: Record<string, Actor> }) {
  const ids = [...new Set([...Object.keys(now), ...Object.keys(before)])]
  if (!ids.length) return <p>本次未记录角色。</p>
  return (
    <div>
      {ids.map((id) => {
        const actor = now[id],
          old = before[id],
          visible = actor || old
        const system = visible.system as System
        const fields = ['name', ...actorKeys(system)].filter((k) => (actor?.[k] || '') !== (old?.[k] || ''))
        return (
          <div className="episode-change" key={id}>
            <strong>
              {visible.role} · {visible.name || '未命名角色'}
            </strong>
            <small>{!actor ? '移出' : !old ? '首次记录' : fields.length ? '有变化' : '沿用上次记录'}</small>
            {fields.length > 0 && (
              <dl>
                {fields.map((k) => (
                  <div key={k}>
                    <dt>{k === 'name' ? '姓名' : k}</dt>
                    <dd>
                      {old?.[k] && <>{old[k]} → </>}
                      {actor?.[k] || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {actor && old && (
              <details>
                <summary>查看本次完整属性</summary>
                <dl>
                  {actorKeys(system)
                    .filter((k) => actor[k])
                    .map((k) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{actor[k]}</dd>
                      </div>
                    ))}
                </dl>
              </details>
            )}
          </div>
        )
      })}
    </div>
  )
}

function ArchiveNotes({ doc }: { doc: Y.Doc }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = document.createElement('div')
    ref.current!.append(node)
    const view = new Quill(node, { readOnly: true, modules: { toolbar: false } })
    view.setContents(doc.getText('notes').toDelta())
    return () => node.remove()
  }, [doc])
  return <div className="episode-readonly" ref={ref} />
}

function ArchiveDetail({ item, previous }: { item: HistoryItem; previous: HistoryItem | null }) {
  const content = readSession(item.doc)
  const previousContent = previous && readSession(previous.doc)
  const newMarks = Object.keys(content.map).filter(
    (id) => !Object.hasOwn(previousContent?.map || {}, id),
  ).length
  return (
    <article className="episode-detail" aria-label="只读存档">
      <h3>{item.entry.name}</h3>
      <small>
        第{item.entry.episode}次团 · {sessionDate(item.entry.createdAt)} · 只读
      </small>
      <h4>剧情概要</h4>
      <p>{content.summary || '未填写'}</p>
      <h4>新探索的地点</h4>
      <p>{content.places || '未填写'}</p>
      {newMarks > 0 && <small>本次新增 {newMarks} 个地图标记</small>}
      <h4>PC 与关键 NPC 的变化</h4>
      <CharacterChanges now={content.actors} before={previousContent?.actors || {}} />
      <details>
        <summary>查看当时的地图（{Object.keys(content.map).length} 个标记）</summary>
        <FuMap doc={item.doc} expanded={false} readOnly />
      </details>
      <details>
        <summary>查看当时的设定正文</summary>
        <ArchiveNotes doc={item.doc} />
      </details>
    </article>
  )
}

export default function DeskArchives({ doc, owner, user, title, revision, children, fullscreen }: Props) {
  const [panel, setPanel] = useState<'work' | 'session'>('work')
  const path = tables + '/' + encodeURIComponent(owner) + '/archives'
  const [tick, redraw] = useState(0)
  useEffect(() => {
    const update = () => redraw((n) => n + 1)
    doc.on('update', update)
    return () => doc.off('update', update)
  }, [doc])
  const content = useMemo(() => readSession(doc), [doc, tick])
  const currentKey = useMemo(() => fingerprint(content), [content])
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<Record<number, HistoryItem>>({})
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const system = content.system
  const [action, setAction] = useState<{
    mode: 'create' | 'update'
    episode: number
    version: number
  } | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const latest = entries?.[0]
  const historical = entries?.find((e) => e.episode === selected)
  const loadSequence = useRef(0)
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const seq = ++loadSequence.current
      try {
        const list = await api<Entry[]>(path, user, { signal })
        if (signal?.aborted || seq !== loadSequence.current) return
        setEntries((prev) =>
          prev &&
          prev.length === list.length &&
          prev[0]?.version === list[0]?.version &&
          prev[0]?.episode === list[0]?.episode
            ? prev
            : list,
        )
        setLoadError('')
      } catch {
        if (!signal?.aborted) setLoadError('无法读取存档时间轴，正在重试。')
      }
    },
    [path, user],
  )
  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    const interval = window.setInterval(() => void refresh(controller.signal), 3500)
    return () => {
      controller.abort()
      clearInterval(interval)
    }
  }, [refresh])
  const [retry, setRetry] = useState(0)
  const [detailError, setDetailError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const need = [latest, historical, entries?.find((e) => e.episode === (selected || 0) - 1)].filter(
      (e): e is Entry => !!e,
    )
    const unique = [...new Map(need.map((e) => [e.episode, e])).values()]
    const missing = unique.filter((e) => (loaded[e.episode]?.entry.version || 0) < e.version)
    const keep = Object.fromEntries(
      unique.filter((e) => loaded[e.episode]).map((e) => [e.episode, loaded[e.episode]]),
    )
    if (!missing.length) {
      setDetailError('')
      if (Object.keys(keep).length !== Object.keys(loaded).length) setLoaded(keep)
      return
    }
    setDetailError('')
    Promise.all(
      missing.map(async (e) => {
        const row = await api<Snapshot>(path + '/' + e.episode, user, { signal: controller.signal })
        return {
          entry: { episode: row.episode, version: row.version, name: row.name, createdAt: row.createdAt },
          doc: decodeDesk(row.snapshot),
        }
      }),
    )
      .then((items) => {
        if (!controller.signal.aborted)
          setLoaded({ ...keep, ...Object.fromEntries(items.map((i) => [i.entry.episode, i])) })
      })
      .catch(() => {
        if (!controller.signal.aborted) setDetailError('读取存档内容失败。')
      })
    return () => controller.abort()
  }, [entries, latest, historical, selected, path, user, loaded, retry])

  const last =
    latest && loaded[latest.episode]?.entry.version === latest.version ? loaded[latest.episode] : null
  const lastKey = useMemo(() => (last ? fingerprint(readSession(last.doc)) : null), [last])
  const hasContent = !!(
    content.summary.trim() ||
    content.places.trim() ||
    Object.keys(content.actors).length ||
    Object.keys(content.map).length ||
    doc.getText('notes').toString().trim()
  )
  const changed = latest ? !!last && currentKey !== lastKey : hasContent
  const canSave = entries !== null && changed && revision !== null && !loadError && !busy
  function openAction(mode: 'create' | 'update') {
    setName(mode === 'update' ? latest!.name : '')
    setNotice('')
    setAction({ mode, episode: latest?.episode || 0, version: latest?.version || 0 })
  }
  async function save() {
    if (!action || !canSave || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const list = await api<Entry[]>(path, user, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...action, name, rev: revision }),
      })
      ++loadSequence.current
      setEntries(list)
      setNotice((action.mode === 'create' ? '已另存为「' : '已更新「') + list[0].name + '」')
      setAction(null)
    } catch (e) {
      setNotice((e as Error).message)
      setAction(null)
      await refresh()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  function addActor(role: 'PC' | 'NPC') {
    const actor = new Y.Map<string>()
    doc.transact(() => {
      actors(doc).set(crypto.randomUUID(), actor)
      actor.set('system', system)
      actor.set('role', role)
    })
  }
  return (
    <>
      <section className="desk-current" aria-label="当前草稿">
        <div className="desk-current-head" hidden={fullscreen}>
          <h2>当前草稿</h2>
          <div className="desk-switch" role="group" aria-label="草稿编辑内容">
            <button aria-pressed={panel === 'work'} onClick={() => setPanel('work')}>正文与地图</button>
            <button aria-pressed={panel === 'session'} onClick={() => setPanel('session')}>剧情与角色</button>
          </div>
        </div>
        <div hidden={panel !== 'work'}>{children}</div>
        <div className="desk-episodes episode-draft" hidden={panel !== 'session' || fullscreen}>
          <label>
            剧情概要 <small>建议 100–200 字 · 已写 {Array.from(content.summary).length} 字</small>
            <textarea
              rows={4}
              value={content.summary}
              onChange={(e) => changeText(doc.getText('sessionSummary'), e.target.value)}
            />
          </label>
          <label>
            新探索的地点
            <textarea
              rows={2}
              value={content.places}
              placeholder="本次抵达了哪里，发现了什么？"
              onChange={(e) => changeText(doc.getText('sessionPlaces'), e.target.value)}
            />
          </label>
          <h4>PC 与关键 NPC</h4>
          <div className="episode-actions">
            <label>
              角色模板{' '}
              <select
                value={system}
                onChange={(e) => doc.getMap('sessionConfig').set('system', e.target.value)}
              >
                {Object.entries(systems).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value.title}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => addActor('PC')}>＋ PC</button>
            <button onClick={() => addActor('NPC')}>＋ 关键 NPC</button>
          </div>
          {Object.entries(content.actors).map(([id, value]) => (
            <Character
              key={id}
              values={value}
              model={actors(doc).get(id)!}
              remove={() => {
                if (window.confirm('从当前草稿移出这个角色？已存档的记录会保留。')) actors(doc).delete(id)
              }}
            />
          ))}
        </div>
        <div className="desk-episodes episode-commit" hidden={fullscreen}>
          <p className="episode-status">
            {!entries
              ? '正在读取时间轴…'
              : !latest
                ? '尚未创建存档'
                : !last
                  ? '正在比对最新存档…'
                  : changed
                    ? '草稿与最新一次存档有变化'
                    : '草稿与最新一次存档一致'}
            {changed && revision === null ? ' · 正在同步草稿…' : ''}
          </p>
          <div className="episode-actions">
            <button disabled={!canSave || !latest || !!action} onClick={() => openAction('update')}>
              {latest ? '更新到最新一次存档（' + latest.name + '）中' : '更新到最新一次存档'}
            </button>
            <button disabled={!canSave || !!action} onClick={() => openAction('create')}>
              另存为新的存档
            </button>
          </div>
          {action && (
            <form
              className="episode-naming"
              onSubmit={(e) => {
                e.preventDefault()
                void save()
              }}
            >
              <label>
                存档名（可自定义）
                <input
                  autoFocus
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={title + ' · 创建时间 · 第' + ((latest?.episode || 0) + 1) + '集'}
                />
              </label>
              {action.mode === 'create' && <small>留空会使用笔记名称、创建时间和集数。</small>}
              <div className="episode-actions">
                <button disabled={!canSave}>{action.mode === 'create' ? '创建存档' : '确认更新'}</button>
                <button type="button" disabled={busy} onClick={() => setAction(null)}>
                  取消
                </button>
              </div>
            </form>
          )}
          {notice && <p role="status">{notice}</p>}
        </div>
      </section>
      <section className="desk-episodes episode-history" id="desk-episodes" aria-label="存档时间轴" hidden={fullscreen}>
        <h2>存档时间轴 <small>只读</small></h2>
        {loadError && <p role="alert">{loadError}</p>}
        {detailError && (
          <p role="alert">
            {detailError} <button onClick={() => setRetry((n) => n + 1)}>重试</button>
          </p>
        )}
        {entries && !entries.length && (
          <p>还没有存档。在上方将当前草稿另存为第 1 集后，就能在这里回看。</p>
        )}
        <ol>
          {[...(entries || [])].reverse().map((e) => (
            <li key={e.episode}>
              <button
                aria-expanded={selected === e.episode}
                onClick={() => setSelected(selected === e.episode ? null : e.episode)}
              >
                <small>
                  第{e.episode}次团 · {sessionDate(e.createdAt)}
                </small>
                <strong>{e.name}</strong>
              </button>
              {selected === e.episode &&
                (loaded[e.episode]?.entry.version === e.version &&
                (e.episode === 1 || loaded[e.episode - 1]) ? (
                  <ArchiveDetail key={e.version} item={loaded[e.episode]} previous={loaded[e.episode - 1] || null} />
                ) : (
                  <p>正在读取这一集…</p>
                ))}
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
