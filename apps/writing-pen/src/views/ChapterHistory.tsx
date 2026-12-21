import { useEffect, useRef, useState } from 'react'
import { cloud, timestamp, type Version } from '../lib/cloud'
import { countWords } from '../lib/words'
import type { Chapter } from '../types'
import TextDiff from './TextDiff'

type Entry = Version & { removed: number }
type Detail = { chapter: Chapter | null; previous: Chapter | null }
type Props = { admin: string; bookId: string; draft: Chapter; close: () => void }

function notes(ch: Chapter) {
  return (ch.annotations ?? []).map(a => [a.quote, a.note].filter(Boolean).join(' · ')).join('\n')
}

function Comparison({ before, after, labels }: { before: Chapter | null; after: Chapter | null; labels: string[] }) {
  if (!after) return <p>此版本已删除本章。</p>
  if (!before) return <><h3>{after.title}</h3>{after.summary && <p>{after.summary}</p>}<p>{after.content}</p>
    {notes(after) && <><h4>批注</h4><p>{notes(after)}</p></>}</>
  const rows = [
    ['章名', before.title, after.title],
    ['提要', before.summary ?? '', after.summary ?? ''],
    ['字数目标', String(before.targetWords ?? ''), String(after.targetWords ?? '')],
    ['批注', notes(before), notes(after)],
    ['正文', before.content, after.content],
  ].filter(([, a, b]) => a !== b)
  if (!rows.length) return <p>两个版本内容一致。</p>
  return <>
    <div className="cloud-legend"><del>删除</del> <ins>新增</ins>　{countWords(before.content)} → {countWords(after.content)} 字</div>
    {rows.map(([field, a, b]) => <section key={field}><h4>{field}</h4>
      <TextDiff before={a} after={b} labels={labels} /></section>)}
  </>
}

export default function ChapterHistory({ admin, bookId, draft, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [versions, setVersions] = useState<Entry[]>()
  const [revision, setRevision] = useState(0)
  const [mode, setMode] = useState('previous')
  const [detail, setDetail] = useState<Detail>()
  const [error, setError] = useState('')
  const path = '/' + encodeURIComponent(bookId) + '/chapters/' + encodeURIComponent(draft.id)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const ctl = new AbortController()
    cloud<Entry[]>(admin, path, ctl.signal).then(list => {
      setVersions(list)
      setRevision(list[0]?.revision || 0)
      if (list.length === 1) setMode('read')
    }).catch(e => { if (!ctl.signal.aborted) setError(e.message) })
    return () => { ctl.abort(); el.close() }
  }, [admin, path])
  useEffect(() => {
    if (!revision) return
    const ctl = new AbortController()
    setError('')
    setDetail(undefined)
    cloud<Detail>(admin, path + '/' + revision, ctl.signal)
      .then(data => { if (!ctl.signal.aborted) setDetail(data) })
      .catch(e => { if (!ctl.signal.aborted) setError(e.message) })
    return () => ctl.abort()
  }, [admin, path, revision])

  return <dialog ref={dialog} className="cloud-history" aria-labelledby="chapter-history-heading" onCancel={close}>
    <div className="cloud-bar">
      <h2 id="chapter-history-heading">{draft.title} · 修改记录</h2>
      <button className="btn small" onClick={close}>关闭</button>
    </div>
    {!!versions?.length && <div className="cloud-picker">
      <select aria-label="本章云端版本" value={revision} onChange={e => setRevision(Number(e.target.value))}>
        {versions.map((v,i) => <option key={v.revision} value={v.revision}>
          {i === 0 ? '最新 · ' : ''}第 {v.revision} 版 · {timestamp(v.savedAt)}{v.removed ? ' · 删除' : ''}
        </option>)}
      </select>
      <select aria-label="对比方式" value={mode} onChange={e => setMode(e.target.value)}>
        <option value="previous">与上次保存对比</option>
        <option value="draft">与本机稿对比</option>
        <option value="read">查看原文</option>
      </select>
    </div>}
    <article>
      {error ? <p role="alert">{error}</p> : versions?.length === 0 ?
        <p>本章还没有云端记录。点击「保存到服务器」后，这里会保留每次改动。</p> :
        !detail ? <p>正在读取…</p> : mode === 'draft' ?
        <Comparison before={detail.chapter} after={draft} labels={['所选版本','本机稿']} /> :
        <>
          {mode === 'previous' && !detail.previous && <small>本章首次存稿</small>}
          <Comparison before={mode === 'previous' ? detail.previous : null} after={detail.chapter} labels={['上次存稿','所选版本']} />
        </>}
    </article>
  </dialog>
}
