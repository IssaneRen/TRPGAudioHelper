import { useEffect, useRef, useState, type MouseEvent } from 'react'
import * as Y from 'yjs'
import { api, tables } from '../lib/fu-sync'
import { changeText } from '../lib/desk-session'
import { parseRegions, type Atlas, type Layer, type Pin } from '../lib/atlas'
import './desk-atlas.css'

function MapImage({ path, user, layer }: { path: string; user: string; layer: Layer }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let url = ''
    const abort = new AbortController()
    async function load() {
      if (!/^[a-f0-9-]{36}$/.test(layer.asset)) throw Error()
      const res = await fetch(path + '/' + layer.asset, { headers: { 'X-Fu-Account': user }, signal: abort.signal })
      if (!res.ok) throw Error()
      const blob = await res.blob()
      if (!abort.signal.aborted) {
        url = URL.createObjectURL(blob)
        setSrc(url)
      }
    }
    load().catch(() => { if (!abort.signal.aborted) setFailed(true) })
    return () => {
      abort.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, user, layer.asset])
  return failed ? <span role="alert">无法读取「{layer.name}」</span> :
    src ? <img draggable={false} alt={layer.name} src={src} onError={() => setFailed(true)} /> : <span>读图中…</span>
}

type Props = { atlas: Atlas; before?: Atlas; doc?: Y.Doc; owner: string; user: string }
export default function DeskAtlas({ atlas, before, doc, owner, user }: Props) {
  const path = tables + '/' + encodeURIComponent(owner) + '/assets'
  const [choice, choose] = useState('')
  const [compare, setCompare] = useState('')
  const [mode, setMode] = useState<'split' | 'blend' | 'diff'>('split')
  const [split, setSplit] = useState(50)
  const [zoom, setZoom] = useState(1)
  const [borders, setBorders] = useState(false)
  const [showPins, setShowPins] = useState(true)
  const [diff, setDiff] = useState(false)
  const [region, select] = useState('')
  const [placing, setPlacing] = useState(false)
  const [assets, setAssets] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const frame = useRef<HTMLDivElement>(null)
  const ids = Object.keys(atlas.layers).sort()
  const key = ids.includes(choice) ? choice : ids[0]
  const primary = atlas.layers[key]
  const options = [
    ...ids.filter(id => id !== key).map(id => ({ id, layer: atlas.layers[id], prefix: '' })),
    ...Object.entries(before?.layers || {}).filter(([id, layer]) => atlas.layers[id]?.asset !== layer.asset)
      .map(([id, layer]) => ({ id: 'old-' + id, layer, prefix: doc ? '最新存档 · ' : '上一阶段 · ' })),
  ]
  const other = options.find(item => item.id === compare)
  const selected = atlas.regions[region]
  const regions = Object.entries(atlas.regions)
  const pins = Object.entries(atlas.pins)
  const removed = Object.entries(before?.pins || {}).filter(([id]) => !atlas.pins[id])
  const changedRegions = regions.filter(([id]) => before?.regions[id] &&
    (atlas.notes[id] || '') !== (before.notes[id] || '')).map(([id]) => id)

  function addPin(e: MouseEvent<HTMLDivElement>) {
    if (!doc || !placing) return
    const box = e.currentTarget.getBoundingClientRect()
    const name = window.prompt('地标名称')?.trim()
    setPlacing(false)
    if (!name) return
    doc.getMap<Pin>('atlasPins').set(crypto.randomUUID(), {
      name: name.slice(0, 60), x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height,
    })
    setShowPins(true)
  }
  function updateNote(value: string) {
    if (!doc || !selected) return
    doc.transact(() => {
      const notes = doc.getMap<Y.Text>('atlasNotes')
      if (!notes.has(region)) notes.set(region, new Y.Text())
      changeText(notes.get(region)!, value)
    })
  }
  async function importRegions(file: File) {
    if (!doc) return
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('地理图 HTML 不能超过 2 MB')
      const result = parseRegions(await file.text())
      if (!window.confirm('导入 ' + Object.keys(result).length + ' 个区域？同编号区域将更新，已有笔记保留。')) return
      doc.transact(() => {
        for (const [id, data] of Object.entries(result)) doc.getMap('atlasRegions').set(id, data)
      })
      setError('')
    } catch (e) { setError((e as Error).message) }
  }
  function addLayer(id: string) {
    const asset = assets.find(a => a.id === id)
    if (!doc || !asset) return
    const name = window.prompt('图层名称', asset.name.replace(/\.[^.]*$/, ''))?.trim()
    if (!name) return
    const next = Date.now() + '-' + asset.id
    doc.getMap<Layer>('atlasLayers').set(next, { asset: id, name: name.slice(0, 60) })
    choose(next)
    setCompare('')
  }
  function removeLayer() {
    if (!doc || !window.confirm('从草稿移除「' + primary.name + '」？素材和历史阶段仍会保留。')) return
    doc.getMap('atlasLayers').delete(key)
    setCompare('')
  }

  return <section ref={frame} className="desk-atlas" aria-label="世界地图">
    <div className="atlas-bar">
      <strong>世界地图</strong>
      {ids.map(id => <button key={id} aria-pressed={id === key} onClick={() => {
        choose(id)
        if (id === compare) setCompare(key)
      }}>{atlas.layers[id].name}</button>)}
      {doc && <details className="atlas-manage" onToggle={e => {
        if (e.currentTarget.open) api<{items: typeof assets}>(path, user).then(r => setAssets(r.items)).catch(e => setError(e.message))
      }}>
        <summary>管理图层</summary>
        <div>
          <select aria-label="从素材库添加地图" value="" onChange={e => { addLayer(e.target.value); e.target.closest('details')?.removeAttribute('open') }}>
            <option value="">从素材库添加底图…</option>
            {assets.filter(a => !ids.some(id => atlas.layers[id].asset === a.id)).map(a =>
              <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <small>请使用同一地理范围、相同比例的底图。</small>
          <label>读取区域资料（世界地理图 HTML）
            <input type="file" accept=".html" onChange={e => {
              const file = e.target.files?.[0]
              if (file) void importRegions(file)
              e.target.value = ''
            }} />
          </label>
          {primary && <button onClick={removeLayer}>移除「{primary.name}」图层</button>}
        </div>
      </details>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!primary ? <p>在素材库上传地图后，从「管理图层」添加底图。对照时请选用相同范围的地图。</p> : <>
      <div className="atlas-bar">
        <select aria-label="对照图层" value={other?.id || ''} onChange={e => setCompare(e.target.value)}>
          <option value="">单图阅读</option>
          {options.map(o => <option key={o.id} value={o.id}>对照 · {o.prefix}{o.layer.name}</option>)}
        </select>
        {other && <>
          <select aria-label="对照方式" value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
            <option value="split">左右划分</option><option value="blend">透明叠加</option><option value="diff">像素差异</option>
          </select>
          {mode !== 'diff' && <input type="range" aria-label={mode === 'split' ? '分界位置' : '对照图透明度'}
            value={split} onChange={e => setSplit(Number(e.target.value))} />}
        </>}
        {!!regions.length && <label><input type="checkbox" checked={borders} onChange={e => setBorders(e.target.checked)} />区域边界</label>}
        <label><input type="checkbox" checked={showPins} onChange={e => setShowPins(e.target.checked)} />地标 {pins.length}</label>
        {before && <button aria-pressed={diff} onClick={() => { setDiff(!diff); setShowPins(true) }}>标出阶段变化</button>}
        {doc && <button aria-pressed={placing} onClick={() => setPlacing(!placing)}>{placing ? '取消放置' : '＋ 地标'}</button>}
        <button aria-label="缩小世界地图" disabled={zoom === 1} onClick={() => setZoom(zoom - .5)}>−</button>
        <button title="复位" onClick={() => setZoom(1)}>{zoom * 100}%</button>
        <button aria-label="放大世界地图" disabled={zoom >= 4} onClick={() => setZoom(zoom + .5)}>＋</button>
        {document.fullscreenEnabled && <button onClick={() => document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen()}>
          <span className="atlas-enter">全屏读图</span><span className="atlas-leave">退出全屏</span>
        </button>}
      </div>
      {diff && before && <small>对比{doc ? '最新存档' : '上一阶段'} · 绿色＋新增地标，红色−移除地标，橙色边界为笔记变更区域。</small>}
      {placing && <small>点击地图放置地标</small>}
      {other && <small>{mode === 'split' ? '左图为 ' + primary.name + '，右图为 ' + other.prefix + other.layer.name :
        mode === 'diff' ? '黑色表示相同，亮色表示不同。不同画风、压缩和分辨率也会产生差异。' : '向右拖动可加深对照图层。'}</small>}
      <div className="atlas-layout">
        <div className="atlas-scroll">
          <div className="atlas-canvas" style={{ width: zoom * 100 + '%', cursor: placing ? 'crosshair' : undefined }} onClick={addPin}>
            <div className="atlas-base"><MapImage key={primary.asset} layer={primary} path={path} user={user} /></div>
            {other && <div className="atlas-overlay" style={mode === 'split' ? { clipPath: 'inset(0 0 0 ' + split + '%)' } :
              mode === 'diff' ? { mixBlendMode: 'difference' } : { opacity: split / 100 }}>
              <MapImage key={other.layer.asset} layer={other.layer} path={path} user={user} />
            </div>}
            {other && mode === 'split' && <i style={{left: split + '%'}} />}
            <svg viewBox="26 60 1322 970" preserveAspectRatio="none" aria-label="区域边界">
              {regions.map(([id, r]) => <path key={id} d={r.path} fill={r.color} fillOpacity={id === region ? .32 : borders ? .12 : 0}
                stroke={id === region ? '#ffdf80' : diff && changedRegions.includes(id) ? '#ff8460' : borders ? '#fff' : 'none'}
                strokeWidth={id === region ? 3 : 1.5} vectorEffect="non-scaling-stroke"
                onClick={() => { if (!placing) select(id) }}><title>{r.name} · {r.kind}</title></path>)}
            </svg>
            {showPins && [...pins, ...(diff ? removed : [])].map(([id, pin]) => {
              const change = !atlas.pins[id] ? '−' : diff && !before?.pins[id] ? '＋' : ''
              return <span key={id} className="atlas-pin" data-change={change}
                style={{left: pin.x * 100 + '%', top: pin.y * 100 + '%'}}>{change}{pin.name}</span>
            })}
          </div>
        </div>
        <aside>
          {!!regions.length && <>
            <strong>地理索引</strong>
            <div className="atlas-index">{regions.map(([id, r]) =>
              <button key={id} aria-pressed={region === id} onClick={() => select(region === id ? '' : id)}>
                <i style={{ background: r.color }} />{r.name}{id === 'aelonia_coast' ? ' · 东岸' : ''}{changedRegions.includes(id) && ' *'}
              </button>)}</div>
            {selected ? <>
              <strong>{selected.name}</strong>
              <small>{selected.kind}</small>
              <p>{selected.desc}</p>
              {doc ? <textarea aria-label="区域笔记" placeholder="记录这里的变化…" maxLength={2000} rows={4} value={atlas.notes[region] || ''}
                onChange={e => updateNote(e.target.value)} /> : <p>{atlas.notes[region]}</p>}
              {changedRegions.includes(region) && <small>{doc ? '最新存档' : '上一阶段'} · {before?.notes[region] || '无笔记'}</small>}
            </> : <small>点击区域查看地理资料{doc && '，可补充笔记'}。</small>}
          </>}
          {!!pins.length && <strong>地标</strong>}
          {pins.map(([id,pin]) => <div className="atlas-pin-row" key={id}>
            {pin.name}{doc && <button onClick={() => {
              if (window.confirm('移除地标「' + pin.name + '」？')) doc.getMap('atlasPins').delete(id)
            }}>移除</button>}
          </div>)}
          <small>切换底图、缩放和对照只影响自己的视图。</small>
        </aside>
      </div>
    </>}
  </section>
}
