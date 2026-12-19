import { useRef, useState } from 'react'
import type * as Y from 'yjs'
import { systems, type Actor } from '../lib/desk-session'
import { fuGroups, portraitSrc } from '../lib/fu-character'
import './fu-character.css'

export function Portrait({ value }: { value?: string }) {
  const src = portraitSrc(value)
  return src ? <img className="fu-portrait" src={src} alt="角色头像" /> : null
}

export default function FuCharacter({ values, model, remove }: {
  values: Actor; model?: Y.Map<string>; remove?: () => void
}) {
  const [editing, setEditing] = useState(!!model && !values.name)
  const [expanded, setExpanded] = useState(editing)
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const change = (key: string, value: string) => value ? model?.set(key, value) : model?.delete(key)
  async function choose(file: File) {
    setError('')
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
        throw Error()
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 192
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 192, 192)
      const side = Math.min(bitmap.width, bitmap.height)
      ctx.drawImage(bitmap, (bitmap.width-side)/2, (bitmap.height-side)/2, side, side, 0, 0, 192, 192)
      bitmap.close()
      const image = portraitSrc(canvas.toDataURL('image/jpeg', 0.82))
      if (!image) throw Error()
      change('portrait', image)
    } catch { setError('头像读取失败，请选用 8 MB 以内的 JPEG、PNG 或 WebP 图片。') }
  }
  return <details className="fu-character" open={expanded} onToggle={e => setExpanded(e.currentTarget.open)}>
    <summary>
      <Portrait value={values.portrait} />
      <span className="fu-person"><b>{values.name || '未命名角色'}</b>
        <span>{[values.role, values.player, values['角色等级'] && 'Lv. ' + values['角色等级'], values['职业／职业等级']].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="fu-vitals">{['HP', 'MP', '物资点 IP'].map(k => values[k] &&
        <span key={k}>{k === '物资点 IP' ? 'IP' : k} <b>{values[k]}</b></span>)}</span>
    </summary>
    {model && <div className="episode-actions">
      <button onClick={() => setEditing(!editing)}>{editing ? '完成编辑' : '编辑角色'}</button>
      {editing && <>
        <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp"
          onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void choose(file) }} />
        <button onClick={() => picker.current?.click()}>选择头像</button>
        {values.portrait && <button onClick={() => model.delete('portrait')}>移除头像</button>}
        <small>修改自动同步到草稿。头像居中取正方形，仅保存缩略图。</small>
        {error && <span role="alert">{error}</span>}
      </>}
    </div>}
    {fuGroups.map(group => {
      const fields = group.fields.filter(([k]) => editing || values[k])
      return fields.length ? <section key={group.title}>
        <h4>{group.title}</h4>
        <div className="fu-sheet-grid">
          {fields.map(([key, label, rows]) => <label key={key} data-wide={rows && (['skills','companion','transformation','review','羁绊'].includes(key) ? 'full' : 'half')}>
            <span>{label}</span>
            {!editing ? <b>{values[key]}</b> : rows ?
              <textarea rows={rows} value={values[key] || ''} onChange={e => change(key, e.target.value)} /> :
              <input value={values[key] || ''} onChange={e => change(key, e.target.value)} />}
          </label>)}
        </div>
      </section> : null
    })}
    <div className="episode-actions">
      <a href={systems.FU.source} target="_blank" rel="noreferrer">官方角色卡 ↗</a>
      {editing && remove && <button onClick={remove}>移出本次角色记录</button>}
    </div>
  </details>
}
