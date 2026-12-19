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
import FuCharacter, { Portrait } from './FuCharacter'
import { fuLabels } from '../lib/fu-character'
import DeskAtlas from './DeskAtlas'
import { placeLabel, scaleLabel, storyPoints, type Pin } from '../lib/atlas'
import DeskAssets from './DeskAssets'
import StageChanges from './StageChanges'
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
  if (system === 'FU') return <FuCharacter model={model} values={values} remove={remove} />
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
        const keys = system === 'FU' ? [...fuLabels.keys()] : ['name', ...actorKeys(system)]
        const fields = keys.filter((k) => (actor?.[k] || '') !== (old?.[k] || ''))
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
                    <dt>{system === 'FU' ? fuLabels.get(k) : k === 'name' ? '姓名' : k}</dt>
                    <dd>
                      {old?.[k] && <>{k === 'portrait' ? <Portrait value={old[k]} /> : old[k]} → </>}
                      {k === 'portrait' && actor?.[k] ? <Portrait value={actor[k]} /> : actor?.[k] || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {actor && system === 'FU' && <FuCharacter values={actor} />}
            {actor && old && system !== 'FU' && (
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

function PlaceLinks({ places, locate }: { places: string; locate: (pin: Pin) => void }) {
  return storyPoints(places).map((pin, index) =>
    <button key={index} title={placeLabel(pin)} onClick={() => locate(pin)}>定位 {index + 1} · {pin.name}</button>)
}

function ArchiveDetail({ item, previous, owner, user }: { item: HistoryItem; previous: HistoryItem | null; owner: string; user: string }) {
  const content = useMemo(() => readSession(item.doc), [item])
  const [focus, setFocus] = useState<Pin>()
  const prior = useMemo(() => previous && readSession(previous.doc), [previous])
  return (
    <article className="episode-detail" aria-label="只读存档">
      <small>阶段 {item.entry.episode} · 修订版本 {item.entry.version} · {sessionDate(item.entry.createdAt)} · 只读快照</small>
      <h3>{item.entry.name}</h3>
      {content.atlas.scale && <p>地图范围　东西 × 南北　{scaleLabel(content.atlas.scale)}</p>}
      <div className="stage-review">
        {previous ? '相比阶段 ' + previous.entry.episode : '首次存档'}
        <StageChanges now={content} before={prior || undefined} />
      </div>
      {Object.keys(content.atlas.layers).length > 0 &&
        <DeskAtlas atlas={content.atlas} before={prior?.atlas} owner={owner} user={user} places={content.places} previousPlaces={prior?.places} focus={focus} />}
      <div className="stage-snapshot">
        <section>
          <h4>设定正文</h4>
          {item.doc.getText('notes').toString().trim() ? <ArchiveNotes doc={item.doc} /> : <p>暂无正文</p>}
        </section>
        <section>
          <h4>抽象地图 · {Object.keys(content.map).length} 个标记</h4>
          {Object.keys(content.map).length ? <FuMap doc={item.doc} expanded={false} readOnly /> : <p>暂无标记</p>}
        </section>
      </div>
      <h4>剧情概要</h4>
      <p>{content.summary || '未填写'}</p>
      <h4>新探索的地点</h4>
      <p>{content.places || '未填写'}</p>
      {!!Object.keys(content.atlas.layers).length && <div className="episode-actions">
        <PlaceLinks places={content.places} locate={setFocus} />
      </div>}
      <h4>PC 与关键 NPC 的变化</h4>
      <CharacterChanges now={content.actors} before={prior?.actors || {}} />
    </article>
  )
}

export default function DeskArchives({ doc, owner, user, title, revision, children, fullscreen }: Props) {
  const [focus, setFocus] = useState<Pin>()
  function openAtlas(pin?: Pin) {
    setFocus(pin)
    setPanel('atlas')
  }
  const view = new URLSearchParams(location.search).get('view')
  const [panel, setPanel] = useState<'work' | 'session' | 'history' | 'assets' | 'atlas'>(
    view === 'atlas' || view === 'session' ? view : 'work',
  )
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
  const historical = panel === 'history' ? entries?.find(e => e.episode === selected) || latest : undefined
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
    const need = [latest, historical, entries?.find((e) => e.episode === (historical?.episode || 0) - 1)].filter(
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
  const base = useMemo(() => last ? readSession(last.doc) : undefined, [last])
  const lastKey = useMemo(() => base && fingerprint(base), [base])
  const hasContent = !!(
    content.summary.trim() ||
    content.places.trim() ||
    Object.keys(content.actors).length ||
    Object.keys(content.map).length ||
    Object.values(content.atlas).some(group => Object.keys(group).length) ||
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
      setSelected(null)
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
      <nav className="desk-tabs" aria-label="共写桌内容" hidden={fullscreen}>
        <button aria-pressed={panel === 'work'} onClick={() => setPanel('work')}>正文与地图</button>
        <button aria-pressed={panel === 'atlas'} onClick={() => openAtlas()}>世界地图</button>
        <button aria-pressed={panel === 'session'} onClick={() => setPanel('session')}>剧情与角色</button>
        <button aria-pressed={panel === 'history'} onClick={() => setPanel('history')}>阶段时间轴{entries ? ' · ' + entries.length : ''}</button>
        <button aria-pressed={panel === 'assets'} onClick={() => setPanel('assets')}>素材库</button>
      </nav>
      <DeskAssets owner={owner} user={user} visible={panel === 'assets'} />
      <div hidden={fullscreen || panel === 'assets'}>
        {loadError && <p role="alert">{loadError}</p>}
        {detailError && (
          <p role="alert">
            {detailError} <button onClick={() => setRetry((n) => n + 1)}>重试</button>
          </p>
        )}
      </div>
      <section className="desk-current" aria-label="当前草稿" hidden={panel === 'history' || panel === 'assets'}>
        <div className="desk-episodes episode-commit" hidden={fullscreen}>
          <div className="desk-current-head">
            <div>
              <strong>当前草稿</strong>
              <span className="episode-status">
                {!entries ? '正在读取时间轴…' : latest && !last ? '正在比对…' :
                  changed ? '有未存档的修改' : latest ? '与阶段 ' + latest.episode + ' 一致' : '还没有存档'}
              </span>
              {changed && (!latest || last) && <StageChanges now={content} before={base} />}
              {latest && <button className="stage-base" onClick={() => { setSelected(null); setPanel('history') }}>
                最新存档　#{latest.episode}　{latest.name} ↗
              </button>}
            </div>
            {!action && <div className="episode-actions">
              {latest && <button disabled={!canSave} onClick={() => openAction('update')}>修订最新阶段</button>}
              <button className="stage-save" disabled={!canSave} onClick={() => openAction('create')}>
                存为新阶段
              </button>
            </div>}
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
                阶段名称
                <input
                  autoFocus
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如 团前准备 · 港口初稿，或 第一次团 · 抵达灯塔"
                />
              </label>
              <small>{action.mode === 'create'
                ? '保存正文、抽象地图、世界地图、剧情和角色。留空默认使用「' + title + '」、时间和集数。'
                : '将覆盖最新阶段的快照，旧内容将无法回看。若要保留，请改用「存为新阶段」。'}</small>
              <div className="episode-actions">
                <button disabled={!canSave}>{action.mode === 'create' ? '确认存档' : '确认覆盖'}</button>
                <button type="button" disabled={busy} onClick={() => setAction(null)}>
                  取消
                </button>
              </div>
            </form>
          )}
          {notice && <p role="status">{notice}</p>}
        </div>
        {panel === 'atlas' && <DeskAtlas doc={doc} atlas={content.atlas} before={base?.atlas} owner={owner} user={user} places={content.places} previousPlaces={base?.places} focus={focus} />}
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
          {!!Object.keys(content.atlas.layers).length && <div className="episode-actions">
            <button onClick={() => openAtlas()}>从地图选点</button>
            <PlaceLinks places={content.places} locate={openAtlas} />
          </div>}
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
      </section>
      {panel === 'history' && <section className="desk-episodes episode-history" aria-label="阶段时间轴">
        {!entries ? <p>正在读取时间轴…</p> : !entries.length ?
          <p>团前准备或跑团结束后，在草稿中点击「存为新阶段」，就能回看当时的正文、地图、剧情和角色。</p> :
          <>
            <ol>
              <li>
                <button onClick={() => setPanel('work')}>
                  <strong>返回当前草稿 →</strong>
                  <small>{!last ? '比对中…' : changed ? '有未存档的修改' : '已存档'}</small>
                </button>
              </li>
              {entries.map(e => (
                <li key={e.episode}>
                  <button aria-pressed={historical === e} onClick={() => setSelected(e.episode)}>
                    <small>#{e.episode}{latest === e ? ' · 最新' : ''}　{sessionDate(e.createdAt).split(' ')[0]}</small>
                    <strong>{e.name}</strong>
                  </button>
                </li>
              ))}
            </ol>
            {historical && loaded[historical.episode]?.entry.version === historical.version &&
              (historical.episode === 1 || loaded[historical.episode - 1]) ? (
                <ArchiveDetail owner={owner} user={user} key={historical.episode + '-' + historical.version} item={loaded[historical.episode]} previous={loaded[historical.episode - 1] || null} />
              ) : !detailError && <p>正在读取阶段快照…</p>}
          </>}
      </section>}
    </>
  )
}
