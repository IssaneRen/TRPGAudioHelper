import { useMemo, useState } from 'react'
import { atlasDiff } from '../lib/atlas'
import TextDiff from './TextDiff'
import { fingerprint, type readSession } from '../lib/desk-session'

type Session = ReturnType<typeof readSession>
const kinds: Record<string, string> = { circle: '圆形', rect: '方形', icon: '图标', text: '文字', pen: '笔迹' }
function describe(shape: { kind: string; pos: number[]; value?: unknown; size?: number[] }) {
  const name = typeof shape.value === 'string' ? shape.value : kinds[shape.kind] || '标记'
  return name + ' (' + shape.pos + ')' + (shape.size ? ' ' + shape.size.join('×') : '')
}

export default function StageChanges({ now, before }: { now: Session; before?: Session }) {
  const [open, setOpen] = useState(false)
  const changes = useMemo(() => {
    const map = before?.map || {}
    const marks: string[] = []
    for (const id of new Set([...Object.keys(now.map), ...Object.keys(map)])) {
      const a = map[id], b = now.map[id]
      if (!a) marks.push('新增　' + describe(b))
      else if (!b) marks.push('移除　' + describe(a))
      else if (fingerprint(a) !== fingerprint(b)) marks.push('修改　' + describe(a) + ' → ' + describe(b))
    }
    const notes = fingerprint(now.notes) !== fingerprint(before?.notes || [])
    const atlas = atlasDiff(now.atlas, before?.atlas)
    const labels = [
      atlas.length > 0 && '世界地图 ' + atlas.length + ' 处',
      notes && '设定正文',
      marks.length > 0 && '抽象地图 ' + marks.length + ' 处',
      (now.summary !== (before?.summary || '') || now.places !== (before?.places || '')) && '剧情与地点',
      (now.system !== (before?.system || 'FU') || fingerprint(now.actors) !== fingerprint(before?.actors || {})) && '角色与规则',
    ].filter(Boolean)
    return { notes, marks, labels, atlas }
  }, [now, before])
  const text = (session?: Session) => session?.notes.map((op: { insert: string }) => op.insert).join('') || ''
  if (!changes.labels.length) return null
  return <details className="stage-changes" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{changes.labels.join('　·　')}</summary>
    {open && <>
      {changes.notes && (text(before) === text(now) ? <p>正文格式已变更</p> :
        <TextDiff before={text(before)} after={text(now)} />)}
      {changes.atlas.length > 0 && <p>{changes.atlas.join('\n')}</p>}
      {changes.marks.length > 0 && <p>{changes.marks.join('\n')}</p>}
      {(now.summary !== (before?.summary || '')) && <p>剧情　{before?.summary || '—'} → {now.summary || '—'}</p>}
      {(now.places !== (before?.places || '')) && <p>地点　{before?.places || '—'} → {now.places || '—'}</p>}
      {now.system !== (before?.system || 'FU') && <p>规则　{before?.system || 'FU'} → {now.system}</p>}
      {[...new Set([...Object.keys(now.actors), ...Object.keys(before?.actors || {})])].map(id => {
        const a = before?.actors[id], b = now.actors[id]
        if (fingerprint(a) === fingerprint(b)) return null
        return <p key={id}>{!a ? '新增' : !b ? '移除' : '修改'}角色　{(b || a)?.name || '未命名角色'}</p>
      })}
    </>}
  </details>
}
