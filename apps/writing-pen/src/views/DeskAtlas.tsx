import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import * as Y from 'yjs'
import { api, tables } from '../lib/fu-sync'
import { changeText } from '../lib/desk-session'
import {
  appendPlace, coordinates, distanceKm, mapPoint, mapScale, parseCoordinates, parseRegions, placeLabel,
  regionLabel, savePin, scaleBar, scaleLabel, storyPoints, type Atlas, type Layer, type MapScale, type Pin, type Point,
} from '../lib/atlas'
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

function lengthLabel(km: number) {
  return km < 1 ? Math.round(km * 1000) + ' 米' : Number(km.toFixed(1)) + ' 公里'
}

function ScaleBar({ scale, pixels, route }: { scale: MapScale; pixels: number; route: Point[] | null }) {
  const bar = scaleBar(scale, pixels)
  return <div className="atlas-ruler">
    <span><i style={{ width: bar.pixels }} />{lengthLabel(bar.km)}</span>
    {route && <output>{route.length === 2 ? '直线约 ' + lengthLabel(distanceKm(scale, route[0], route[1])) :
      route.length ? '点击终点' : '点击起点'}</output>}
  </div>
}

function ScaleSettings({ scale, apply }: { scale?: MapScale; apply?: (km: number) => void }) {
  const [span, setSpan] = useState('5')
  if (!scale && !apply) return null
  const km = Number(span)
  return <details className="atlas-scale">
    <summary>{scale ? '比例尺 · ' + scaleLabel(scale) : '设置比例尺'}</summary>
    {scale && <>
      <strong>城图换算</strong>
      <label>城图宽度（公里）<input type="number" min="0.1" step="0.1" value={span} onChange={e => setSpan(e.target.value)} /></label>
      {km > 0 && Number.isFinite(km) && <small>横向画 50 格，每格 {Number((km * 20).toFixed(2))} 米。对应世界地图上约 {Number((km / scale.widthKm * 360).toFixed(3))}° 经度。</small>}
    </>}
    {apply && <form key={scale?.widthKm} onSubmit={e => {
      e.preventDefault()
      apply(Number(new FormData(e.currentTarget).get('width')))
    }}>
      <label>全图东西宽度（公里）<input type="number" name="width" min="1" step="1" defaultValue={scale?.widthKm ?? 1080} required /></label>
      <small>南北按图幅等比计算。所有图层共用，坐标不变。</small>
      <button>{scale ? '调整比例尺' : '应用比例尺'}</button>
    </form>}
  </details>
}

function Graticule() {
  return <svg className="atlas-grid" aria-label="经纬网">
    {[-120, -60, 0, 60, 120].map(deg => {
      const x = mapPoint(deg, 0)!.x * 100 + '%'
      return <g key={deg}>
        <line x1={x} x2={x} y2="100%" strokeWidth={deg ? 1 : 2} />
        <text x={x} y="16" textAnchor="middle">{Math.abs(deg)}°{deg < 0 ? 'W' : deg ? 'E' : ''}</text>
      </g>
    })}
    {[-60, -30, 0, 30, 60].map(deg => {
      const y = mapPoint(0, deg)!.y * 100 + '%'
      return <g key={deg}>
        <line y1={y} y2={y} x2="100%" strokeWidth={deg ? 1 : 2} />
        <text x="5" y={y} dy="-4">{Math.abs(deg)}°{deg < 0 ? 'S' : deg ? 'N' : ''}</text>
      </g>
    })}
  </svg>
}

function cursorPoint(canvas: HTMLDivElement, clientX: number, clientY: number): Point | undefined {
  if (!canvas.querySelector<HTMLImageElement>('.atlas-base img')?.naturalWidth) return
  const box = canvas.getBoundingClientRect()
  if (!box.width || !box.height) return
  return {
    x: Math.min(1, Math.max(0, (clientX - box.left) / box.width)),
    y: Math.min(1, Math.max(0, (clientY - box.top) / box.height)),
  }
}

type Props = { atlas: Atlas; before?: Atlas; doc?: Y.Doc; owner: string; user: string; places: string; previousPlaces?: string; focus?: Pin }
export default function DeskAtlas({ atlas, before, doc, owner, user, places, previousPlaces, focus }: Props) {
  const path = tables + '/' + encodeURIComponent(owner) + '/assets'
  const [choice, choose] = useState('')
  const [compare, setCompare] = useState('')
  const [mode, setMode] = useState<'split' | 'blend' | 'diff'>('split')
  const [split, setSplit] = useState(50)
  const [zoom, setZoom] = useState(1)
  const [aspect, setAspect] = useState(1)
  const [borders, setBorders] = useState(false)
  const [showPins, setShowPins] = useState(true)
  const [diff, setDiff] = useState(false)
  const [region, select] = useState('')
  const [query, setQuery] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [route, measure] = useState<Point[] | null>(null)
  const [pixels, setPixels] = useState(0)
  const [grid, setGrid] = useState(false)
  const [guides, setGuides] = useState(false)
  const guide = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const [point, setPoint] = useState<Point | undefined>(focus)
  const [name, setName] = useState(focus?.name || '')
  const center = useRef(false)
  const cursor = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const story = storyPoints(places)
  const place = point && { ...point, name: name.trim() }
  const labels = new Set(story.map(placeLabel))
  const recorded = place && labels.has(placeLabel(place))
  const oldStory = diff ? storyPoints(previousPlaces || '') : []
  const oldLabels = new Set(oldStory.map(placeLabel))
  const removedStory = oldStory.filter(pin => !labels.has(placeLabel(pin)))
  const [assets, setAssets] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const expandButton = useRef<HTMLButtonElement>(null)
  const returnY = useRef<number | null>(null)
  const ids = Object.keys(atlas.layers).sort()
  const key = ids.includes(choice) ? choice : ids[0]
  const primary = atlas.layers[key]
  useLayoutEffect(() => {
    if (!expanded) {
      if (returnY.current !== null) {
        expandButton.current?.focus({ preventScroll: true })
        window.scrollTo(0, returnY.current)
        returnY.current = null
      }
      return
    }
    if (!primary) {
      setExpanded(false)
      return
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) {
        event.preventDefault()
        setExpanded(false)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [expanded, !!primary])
  const scale = atlas.scale
  const options = [
    ...ids.filter(id => id !== key).map(id => ({ id, layer: atlas.layers[id], prefix: '' })),
    ...Object.entries(before?.layers || {}).filter(([id, layer]) => atlas.layers[id]?.asset !== layer.asset)
      .map(([id, layer]) => ({ id: 'old-' + id, layer, prefix: doc ? '最新存档 · ' : '上一阶段 · ' })),
  ]
  const other = options.find(item => item.id === compare)
  const selected = atlas.regions[region]
  const regions = Object.entries(atlas.regions)
  const pins = Object.entries(atlas.pins)
  const saved = place && pins.some(([, pin]) => placeLabel(pin) === placeLabel(place))
  const removed = Object.entries(before?.pins || {}).filter(([id]) => !atlas.pins[id])
  const changedRegions = regions.filter(([id]) => before?.regions[id] &&
    (atlas.notes[id] || '') !== (before.notes[id] || '')).map(([id]) => id)

  function locate(p: Point, label = '') {
    measure(null)
    setPoint({ x: p.x, y: p.y })
    setName(label)
    setQuery(null)
    setInvalid(false)
    select('')
    center.current = true
    canvas.current?.parentElement?.scrollIntoView({ block: 'nearest' })
  }
  function locateCoordinates() {
    const p = query === null ? point : parseCoordinates(query)
    if (!p) return setInvalid(true)
    const label = coordinates(p)
    const match = pins.find(([, pin]) => coordinates(pin) === label)?.[1]
    if (match) setShowPins(true)
    const known = match || story.find(pin => coordinates(pin) === label)
    if (known) locate(known, known.name)
    else if (point && coordinates(point) === label) locate(point, name)
    else locate(p)
  }
  useEffect(() => {
    if (focus) locate(focus, focus.name)
  }, [focus])
  useEffect(() => {
    const el = canvas.current
    const viewport = el?.parentElement
    if (!el || !viewport) return
    let mouse: MouseEvent | undefined
    // Recompute from the stationary pointer when the map scrolls underneath it.
    function update() {
      if (!mouse || !el || !viewport) return
      const { clientX, clientY } = mouse
      const box = viewport.getBoundingClientRect()
      const x = clientX - box.left, y = clientY - box.top
      const p = cursorPoint(el, clientX, clientY)
      if (!p || x < 0 || x >= viewport.clientWidth || y < 0 || y >= viewport.clientHeight) return clear()
      const label = coordinates(p)
      if (cursor.current) cursor.current.textContent = label
      if (!guide.current || !readout.current) return
      guide.current.style.setProperty('--x', x + 'px')
      guide.current.style.setProperty('--y', y + 'px')
      readout.current.textContent = label
      readout.current.classList.toggle('below', clientY - Math.max(0, box.top) < 45)
      guide.current.hidden = false
    }
    function clear() {
      mouse = undefined
      if (cursor.current) cursor.current.textContent = ''
      if (guide.current) guide.current.hidden = true
    }
    function move(event: MouseEvent) {
      mouse = event
      update()
    }
    const observer = new ResizeObserver(([entry]) => {
      setPixels(entry.contentRect.width)
      update()
    })
    observer.observe(el)
    el.addEventListener('mousemove', move)
    el.addEventListener('mouseleave', clear)
    window.addEventListener('scroll', update, true)
    return () => {
      observer.disconnect()
      el.removeEventListener('mousemove', move)
      el.removeEventListener('mouseleave', clear)
      window.removeEventListener('scroll', update, true)
      clear()
    }
  }, [primary?.asset])
  function setScale(km: number) {
    if (!doc) return
    const img = canvas.current?.querySelector<HTMLImageElement>('.atlas-base img')
    const next = scale ? mapScale(km, scale.widthKm, scale.heightKm) :
      mapScale(km, img?.naturalWidth || 0, img?.naturalHeight || 0)
    if (!next) return setError('请确认底图加载完成并输入有效的宽度。')
    setError('')
    if (scale && (km === scale.widthKm || !window.confirm('全图改为 ' + scaleLabel(next) + '？现有地点之间的距离将等比变化。'))) return
    doc.getMap('sessionConfig').set('atlasScale', next)
  }
  useEffect(() => {
    const el = canvas.current
    const scroll = el?.parentElement
    if (!el || !scroll || !point) return
    let first = true
    const observer = new ResizeObserver(() => {
      if (!first || center.current)
        scroll.scrollTo(el.clientWidth * point.x - scroll.clientWidth / 2, el.clientHeight * point.y - scroll.clientHeight / 2)
      first = false
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [point])
  function measureTo(p: Point) {
    measure(current => current?.length === 1 ? [current[0], p] : [p])
  }
  function pick(e: ReactMouseEvent<HTMLDivElement>) {
    const p = cursorPoint(e.currentTarget, e.clientX, e.clientY)
    if (!p) return
    if (route && scale) {
      measureTo(p)
      return
    }
    const id = (e.target as Element).getAttribute('data-region') || ''
    select(id)
    center.current = false
    setQuery(null)
    setInvalid(false)
    setPoint(p)
    setName(id ? regionLabel(atlas, id) : '')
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

  return <section className="desk-atlas" aria-label="世界地图" data-expanded={expanded || undefined}
    role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined}>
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
        <label><input type="checkbox" checked={grid} onChange={e => setGrid(e.target.checked)} />经纬网</label>
        <label><input type="checkbox" checked={guides} onChange={e => setGuides(e.target.checked)} />悬停经纬线</label>
        <label title="控制已保存的地图地标，不影响剧情地点">
          <input type="checkbox" checked={showPins} onChange={e => setShowPins(e.target.checked)} />
          显示地标{pins.length > 0 && '（' + pins.length + '）'}
        </label>
        {before && <button aria-pressed={diff} onClick={() => { setDiff(!diff); setShowPins(true) }}>标出阶段变化</button>}
        {scale && <button aria-pressed={!!route} onClick={() => measure(route ? null : [])}>
          {route ? '退出测距' : '测距'}
        </button>}
        <button aria-label="缩小世界地图" disabled={zoom === 1} onClick={() => setZoom(zoom - .5)}>−</button>
        <button title="复位" onClick={() => setZoom(1)}>{zoom * 100}%</button>
        <button aria-label="放大世界地图" disabled={zoom >= 4} onClick={() => setZoom(zoom + .5)}>＋</button>
        <button ref={expandButton} aria-expanded={expanded} onClick={() => {
          if (!expanded) returnY.current = window.scrollY
          setExpanded(!expanded)
        }}>{expanded ? '退出网页全屏' : '网页全屏'}</button>
      </div>
      {diff && before && <small>对比{doc ? '最新存档' : '上一阶段'} · 绿色＋新增、红色−移除，数字为剧情地点，橙色边界为笔记变更区域。</small>}
      {other && <small>{mode === 'split' ? '左图为 ' + primary.name + '，右图为 ' + other.prefix + other.layer.name :
        mode === 'diff' ? '黑色表示相同，亮色表示不同。不同画风、压缩和分辨率也会产生差异。' : '向右拖动可加深对照图层。'}</small>}
      <div className="atlas-layout">
        <div className="atlas-sheet">
          <div className="atlas-scroll"><div ref={canvas} className="atlas-canvas" onClick={pick}
            style={{ width: zoom * 100 + '%', minWidth: `calc(var(--atlas-fit-height, 0px) * ${zoom * aspect})` }}>
            <div className="atlas-base" onLoadCapture={e => {
              if (e.target instanceof HTMLImageElement) setAspect(e.target.naturalWidth / e.target.naturalHeight)
            }}><MapImage key={primary.asset} layer={primary} path={path} user={user} /></div>
            {other && <div className="atlas-overlay" style={mode === 'split' ? { clipPath: 'inset(0 0 0 ' + split + '%)' } :
              mode === 'diff' ? { mixBlendMode: 'difference' } : { opacity: split / 100 }}>
              <MapImage key={other.layer.asset} layer={other.layer} path={path} user={user} />
            </div>}
            {other && mode === 'split' && <i style={{left: split + '%'}} />}
            <svg viewBox="26 60 1322 970" preserveAspectRatio="none" aria-label="区域边界">
              {regions.map(([id, r]) => <path key={id} d={r.path} fill={r.color} fillOpacity={id === region ? .32 : borders ? .12 : 0}
                stroke={id === region ? '#ffdf80' : diff && changedRegions.includes(id) ? '#ff8460' : borders ? '#fff' : 'none'}
                strokeWidth={id === region ? 3 : 1.5} vectorEffect="non-scaling-stroke"
                data-region={id} aria-label={r.name + ' · ' + r.kind}>{!guides && <title>{r.name} · {r.kind}</title>}</path>)}
            </svg>
            {grid && <Graticule />}
            {showPins && [...pins, ...(diff ? removed : [])].map(([id, pin]) => {
              const change = !atlas.pins[id] ? '−' : diff && !before?.pins[id] ? '＋' : ''
              return <button key={id} className="atlas-pin" data-change={change} title={placeLabel(pin)}
                data-top={pin.y < .15} data-edge={pin.x < .25 ? 'left' : pin.x > .75 ? 'right' : undefined}
                style={{left: pin.x * 100 + '%', top: pin.y * 100 + '%'}}
                onClick={e => {
                  e.stopPropagation()
                  if (route) measureTo(pin)
                  else locate(pin, pin.name)
                }}><span>{change}{pin.name}</span></button>
            })}
            {point && <span className="atlas-cross" style={{left: point.x * 100 + '%', top: point.y * 100 + '%'}} />}
            {[...story, ...removedStory].map((pin, index) => <button key={index} className="atlas-story-marker" title={placeLabel(pin)}
              data-change={index >= story.length ? '−' : diff && !oldLabels.has(placeLabel(pin)) ? '＋' : ''}
              aria-label={placeLabel(pin)} style={{ left: pin.x * 100 + '%', top: pin.y * 100 + '%' }}
              onClick={e => {
                e.stopPropagation()
                if (route) measureTo(pin)
                else locate(pin, pin.name)
              }}>{index >= story.length ? '−' : index + 1}</button>)}
            {route && <svg className="atlas-distance" aria-label="测距线">
              {route.length === 2 && <line x1={route[0].x * 100 + '%'} y1={route[0].y * 100 + '%'}
                x2={route[1].x * 100 + '%'} y2={route[1].y * 100 + '%'} />}
              {route.map((p, i) => <circle key={i} cx={p.x * 100 + '%'} cy={p.y * 100 + '%'} r="5" />)}
            </svg>}
          </div></div>
          {scale && pixels > 0 && <ScaleBar scale={scale} pixels={pixels} route={route} />}
          {guides && <div ref={guide} className="atlas-guide" hidden aria-hidden="true"><span ref={readout} /></div>}
        </div>
        <aside>
          <ScaleSettings scale={scale} apply={doc ? setScale : undefined} />
          <div className="atlas-position">
            <strong>经纬度定位</strong>
            {(point || query !== null) && <button onClick={() => {
              setPoint(undefined); setName(''); setQuery(null); setInvalid(false); select('')
            }}>清除选点</button>}
            <form onSubmit={e => { e.preventDefault(); locateCoordinates() }}>
              <input aria-label="经度，纬度" aria-invalid={invalid} placeholder="例 13.05, 24.42"
                value={query ?? (point ? coordinates(point) : '')} onFocus={e => e.target.select()}
                onChange={e => { setQuery(e.target.value); setInvalid(false) }} required />
              <button>定位</button>
            </form>
            {invalid && <small role="alert">请先填经度（±180°），再填纬度（±90°），用逗号分隔。</small>}
            {!invalid && query !== null && <small>按回车定位。西经、南纬用负数或 W、S。</small>}
            {query === null && !point && <>
              <span ref={cursor} />
              <small>可粘贴地图坐标，或输入经度、纬度。西经、南纬用负数。</small>
            </>}
            {query === null && doc && place && <>
              <input aria-label="地点名称" placeholder="地点名称（可选）" maxLength={60} value={name} onChange={e => setName(e.target.value)} />
              <button disabled={!!saved} onClick={() => {
                const pin = { ...place, name: place.name || '地标 ' + (pins.length + 1) }
                savePin(doc, pin)
                setName(pin.name)
                setShowPins(true)
              }}>{saved ? '已保存为地标' : '保存为地标'}</button>
              <button disabled={!place.name || recorded} onClick={() => appendPlace(doc, place)}>
                {recorded ? '已记入本次剧情' : '记入本次剧情'}
              </button>
            </>}
          </div>
          {!!pins.length && <strong>已保存的地标</strong>}
          {pins.map(([id,pin]) => <div className="atlas-pin-row" key={id}>
            <button onClick={() => { setShowPins(true); locate(pin, pin.name) }}>{pin.name}<small>{coordinates(pin)}</small></button>
            {doc && <button onClick={() => {
              if (window.confirm('移除地标「' + pin.name + '」？')) doc.getMap('atlasPins').delete(id)
            }}>移除</button>}
          </div>)}
          {!!story.length && <>
            <strong>{doc ? '本次剧情' : '本阶段剧情'}</strong>
            {story.map((pin, index) => <button key={index} onClick={() => locate(pin, pin.name)}>
              {index + 1} · {pin.name}<small>{coordinates(pin)}</small>
            </button>)}
            {doc && <small>可在「剧情与角色」编辑或删除地点记录。</small>}
          </>}
          {removedStory.map((pin, index) => <button key={index} onClick={() => locate(pin, pin.name)}>
            − {pin.name}<small>{coordinates(pin)}</small>
          </button>)}
          {!!regions.length && <>
            <strong>地理索引</strong>
            <div className="atlas-index">{regions.map(([id, r]) =>
              <button key={id} aria-pressed={region === id} onClick={() => select(region === id ? '' : id)}>
                <i style={{ background: r.color }} />{regionLabel(atlas, id)}{changedRegions.includes(id) && ' *'}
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
          <small>切换底图、缩放和对照只影响自己的视图。</small>
        </aside>
      </div>
    </>}
  </section>
}
