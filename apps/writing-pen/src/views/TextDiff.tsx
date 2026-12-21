import { memo } from 'react'
import { Delta } from 'quill'

export default memo(function TextDiff({ before, after, labels = ['上一阶段', '本阶段'] }: { before: string; after: string; labels?: string[] }) {
  // Bound the cost of comparing two entirely rewritten manuscripts.
  if (before.length + after.length > 30000)
    return <><h4>{labels[0]}</h4><p>{before}</p><h4>{labels[1]}</h4><p>{after}</p></>
  let offset = 0
  const diff = new Delta().insert(before).diff(new Delta().insert(after))
  const parts = diff.ops.map((op, i) => {
    if (op.insert) return <ins key={i}>{String(op.insert)}</ins>
    const start = offset
    offset += op.delete || Number(op.retain)
    const text = before.slice(start, offset)
    return op.delete ? <del key={i}>{text}</del> : text
  })
  return <p className="stage-diff">{parts}{before.slice(offset)}</p>
})
