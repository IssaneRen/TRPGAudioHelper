import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import * as Y from 'yjs'

const tools = { move: '选择', rect: '方形', circle: '圆形', text: '文字', icon: '图标', pen: '铅笔' } as const
type Tool = keyof typeof tools
type Point = [number, number]
type Camera = { x: number; y: number; k: number }
type Edit = { kind: 'resize' | 'move'; id: string; start: Point; pos: Point; client: Point; cycle?: string }
type Gesture =
  | Edit
  | { kind: 'pan'; start: Point; view: Camera }
  | { kind: 'pinch'; center: Point; distance: number; view: Camera }
  | { kind: 'pen'; start: Point; points: Point[] }
  | { kind: 'place'; tool: Tool }
const home: Camera = { x: 0, y: 0, k: 1 }
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const midpoint = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const validPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)

function geometry(shape: Y.Map<unknown>, edit?: Edit) {
  const circle = shape.get('kind') === 'circle'
  const saved = shape.get('size')
  const size: Point = validPoint(saved) && saved.every((v) => v > 0) ? saved : circle ? [54, 54] : [76, 46]
  const pos = shape.get('pos') as Point
  if (!edit) return { pos, size }
  const dx = edit.pos[0] - edit.start[0],
    dy = edit.pos[1] - edit.start[1]
  if (edit.kind === 'move') return { pos: [pos[0] + dx, pos[1] + dy] as Point, size }
  const width = Math.max(12, size[0] + (circle ? (dx + dy) / 2 : dx))
  const height = circle ? width : Math.max(12, size[1] + dy)
  return {
    pos: [pos[0] + (width - size[0]) / 2, pos[1] + (height - size[1]) / 2] as Point,
    size: [width, height] as Point,
  }
}
const line = (points: Point[]) => points.map((p) => p.join(',')).join(' ')

// Start historical maps with every saved mark in view, including marks placed after panning.
function snapshotView(shapes: Y.Map<Y.Map<unknown>>): Camera {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  function include(x: number, y: number) {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  shapes.forEach(shape => {
    const pos = shape.get('pos')
    if (!validPoint(pos)) return
    const [x, y] = pos
    const kind = shape.get('kind')
    const value = shape.get('value')
    if (kind === 'pen' && Array.isArray(value)) {
      for (const point of value) if (validPoint(point)) include(x + point[0], y + point[1])
      return
    }
    const [w, h] = kind === 'text' ? [Math.max(24, String(value ?? '').length * 23), 28] : geometry(shape).size
    include(x - w / 2, y - h / 2)
    include(x + w / 2, y + h / 2)
  })
  if (!Number.isFinite(minX) || (minX >= 12 && maxX <= 888 && minY >= 12 && maxY <= 528)) return home
  const k = Math.min(1, 852 / Math.max(1, maxX - minX), 492 / Math.max(1, maxY - minY))
  return { x: 450 - (minX + maxX) * k / 2, y: 270 - (minY + maxY) * k / 2, k }
}

function cachedView(key?: string): Camera {
  try {
    const raw = key && localStorage.getItem(key)
    if (raw) {
      const view = JSON.parse(raw)
      if (Number.isFinite(view.x) && Number.isFinite(view.y) && view.k >= 0.25 && view.k <= 5 && Number.isFinite(view.k)) return view
    }
  } catch { /* The map remains usable when browser storage is unavailable. */ }
  return home
}

export default function FuMap({ doc, expanded, readOnly = false, viewKey }: { doc: Y.Doc; expanded: boolean; readOnly?: boolean; viewKey?: string }) {
  const gridId = useId()
  const shapes = doc.getMap<Y.Map<unknown>>('map')
  const [, render] = useState(0)
  const [tool, setTool] = useState<Tool>('move')
  const [selected, select] = useState('')
  const [label, setLabel] = useState('')
  const [icon, setIcon] = useState('★')
  const gesture = useRef<Gesture | undefined>(undefined)
  const svg = useRef<SVGSVGElement>(null)
  const [bounds,setBounds] = useState({width:900,height:540})
  useLayoutEffect(() => {
    if (!expanded) return
    const node = svg.current!
    const measure = () => {
      const width = node.clientWidth, height = node.clientHeight
      if (width && height) setBounds(prev => prev.width === width && prev.height === height ? prev : {width,height})
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [expanded])
  const width = expanded ? bounds.width : 900, height = expanded ? bounds.height : 540
  const left = (900-width)/2, top = (540-height)/2
  const [view, setView] = useState(() => readOnly ? snapshotView(shapes) : cachedView(viewKey))
  const camera = useRef(view)
  useEffect(() => {
    if (!viewKey || readOnly) return
    const persist = () => {
      try { localStorage.setItem(viewKey, JSON.stringify(camera.current)) } catch { /* Optional view preference. */ }
    }
    const timeout = window.setTimeout(persist, 180)
    window.addEventListener('pagehide', persist)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('pagehide', persist)
    }
  }, [view, viewKey, readOnly])
  const pointers = useRef(new Map<number, Point>())
  const redraw = () => render((n) => n + 1)
  useEffect(() => {
    shapes.observeDeep(redraw)
    return () => shapes.unobserveDeep(redraw)
  }, [shapes])

  function screenPoint(clientX: number, clientY: number): Point {
    const pt = new DOMPoint(clientX, clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return [pt.x, pt.y]
  }
  function changeView(value: Camera) {
    camera.current = value
    setView(value)
  }
  function zoomAt(from: Camera, anchor: Point, factor: number, target = anchor) {
    const k = Math.max(0.25, Math.min(5, from.k * factor))
    changeView({
      k,
      x: target[0] - ((anchor[0] - from.x) * k) / from.k,
      y: target[1] - ((anchor[1] - from.y) * k) / from.k,
    })
  }
  useEffect(() => {
    const node = svg.current!
    function wheel(event: WheelEvent) {
      event.preventDefault()
      if (gesture.current) return
      const amount = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 540 : 1)
      zoomAt(camera.current, screenPoint(event.clientX, event.clientY), Math.exp(-amount * 0.002))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [])
  function world(pt: Point): Point {
    const { x, y, k } = camera.current
    return [Math.round((pt[0] - x) / k), Math.round((pt[1] - y) / k)]
  }
  function create(kind: Tool, pos: Point, value?: string | Point[]) {
    const id = crypto.randomUUID()
    const shape = new Y.Map<unknown>()
    doc.transact(() => {
      shapes.set(id, shape)
      shape.set('kind', kind)
      shape.set('pos', pos)
      if (value !== undefined) shape.set('value', value)
    })
    select(id)
  }
  function hitStack(x: number, y: number) {
    const ids = new Set<string>()
    for (const element of document.elementsFromPoint(x, y)) {
      const shape = element.closest('[data-shape]')
      const id = shape?.getAttribute('data-shape')
      if (id && shape && svg.current?.contains(shape)) ids.add(id)
    }
    return [...ids]
  }
  function locate(id: string) {
    setTool('move')
    select(id)
    const pos = shapes.get(id)?.get('pos')
    if (!validPoint(pos)) return
    const k = Math.max(view.k, 1)
    changeView({ k, x: 450 - pos[0] * k, y: 270 - pos[1] * k })
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || pointers.current.size >= 2) return
    const screen = screenPoint(e.clientX, e.clientY)
    pointers.current.set(e.pointerId, screen)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = {
        kind: 'pinch',
        view: camera.current,
        center: midpoint(a, b),
        distance: Math.max(1, distance(a, b)),
      }
    } else {
      const start = world(screen)
      const handle = (e.target as Element).closest('[data-resize]')
      const client: Point = [e.clientX, e.clientY]
      const resize = handle?.getAttribute('data-resize')
      const hits = !readOnly && tool === 'move' ? hitStack(...client) : []
      if (resize && !readOnly && tool === 'move') {
        gesture.current = { kind: 'resize', id: resize, start, pos: start, client }
      } else if (hits.length) {
        // A click cycles the stack. A drag keeps the selected object even when covered.
        const index = hits.indexOf(selected)
        const id = index < 0 ? hits[0] : selected
        select(id)
        gesture.current = { kind: 'move', id, start, pos: start, client, cycle: hits[(index + 1) % hits.length] }
      } else if (tool === 'move') {
        select('')
        gesture.current = { kind: 'pan', start: screen, view: camera.current }
      } else if (tool === 'pen') {
        gesture.current = { kind: 'pen', start, points: [start] }
      } else {
        gesture.current = { kind: 'place', tool }
      }
    }
    redraw()
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current
    if (!g || !pointers.current.has(e.pointerId)) return
    const pt = screenPoint(e.clientX, e.clientY)
    pointers.current.set(e.pointerId, pt)
    if (g.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      if (b) zoomAt(g.view, g.center, distance(a, b) / g.distance, midpoint(a, b))
    } else if (g.kind === 'pan') {
      changeView({ ...g.view, x: g.view.x + pt[0] - g.start[0], y: g.view.y + pt[1] - g.start[1] })
    } else {
      const next = world(pt)
      if (g.kind === 'pen' && g.points.length < 1500 && distance(next, g.points[g.points.length - 1]) >= 2)
        g.points.push(next)
      if (g.kind === 'resize' || g.kind === 'move')
        g.pos = distance([e.clientX, e.clientY], g.client) < 4 ? g.start : next
    }
    redraw()
  }
  function finish(e: PointerEvent<SVGSVGElement>, cancelled = false) {
    const g = gesture.current
    if (!g || !pointers.current.delete(e.pointerId)) return
    const remaining = [...pointers.current.values()][0]
    gesture.current = remaining ? { kind: 'pan', start: remaining, view: camera.current } : undefined
    if (!cancelled) {
      const pos = world(screenPoint(e.clientX, e.clientY))
      if (g.kind === 'place') {
        if (g.tool === 'text' && !label.trim()) document.getElementById('fu-label')?.focus()
        else {
          create(g.tool, pos, g.tool === 'text' ? label.trim() : g.tool === 'icon' ? icon : undefined)
          setTool('move')
        }
      } else if (g.kind === 'pen') {
        const points = [...g.points, pos].map(([x, y]): Point => [x - g.start[0], y - g.start[1]])
        create('pen', g.start, points)
      } else if ((g.kind === 'move' || g.kind === 'resize') && distance([e.clientX, e.clientY], g.client) < 4) {
        if (g.cycle && shapes.has(g.cycle)) select(g.cycle)
      } else if ((g.kind === 'move' || g.kind === 'resize') && distance(pos, g.start) > 0) {
        const shape = shapes.get(g.id)
        if (shape instanceof Y.Map) {
          const next = geometry(shape, { ...g, pos })
          doc.transact(() => {
            shape.set('pos', next.pos)
            if (g.kind === 'resize') shape.set('size', next.size)
          })
        }
      }
    }
    redraw()
  }
  const active = gesture.current
  const edit = active?.kind === 'resize' || active?.kind === 'move' ? active : undefined
  const shapeIds = Array.from(shapes.keys()).sort()
  const selectedShape = shapes.get(selected)
  const box =
    tool === 'move' &&
    selectedShape instanceof Y.Map &&
    validPoint(selectedShape.get('pos')) &&
    ['rect', 'circle'].includes(String(selectedShape.get('kind')))
      ? geometry(selectedShape, edit?.id === selected ? edit : undefined)
      : undefined
  // Size the handle in screen pixels, also on narrow mobile canvases.
  const handle = 9 / ((svg.current?.getScreenCTM()?.a || 0.5) * view.k)
  return (
    <>
      {!readOnly && <div className="fu-tools" role="group" aria-label="地图工具">
        {(Object.keys(tools) as Tool[]).map((t) => (
          <button key={t} aria-pressed={tool === t} onClick={() => setTool(t)}>
            {tools[t]}
          </button>
        ))}
        <select className="fu-locate" aria-label="定位地图对象" value={shapes.has(selected) ? selected : ''}
          onChange={e => locate(e.target.value)}>
          <option value="">定位对象 · {shapes.size}</option>
          {shapeIds.map((id, i) => {
            const shape = shapes.get(id)
            if (!(shape instanceof Y.Map)) return null
            const kind = shape.get('kind') as Tool
            const value = shape.get('value')
            return <option key={id} value={id}>
              {i + 1}. {typeof value === 'string' ? value : tools[kind]} · {String(shape.get('pos'))}
            </option>
          })}
        </select>
        <button
          disabled={!shapes.has(selected)}
          onClick={() => {
            shapes.delete(selected)
            select('')
          }}
        >
          删除选中
        </button>
      </div>}
      {tool === 'text' && (
        <label className="fu-field">
          标注文字
          <input
            id="fu-label"
            maxLength={80}
            value={label}
            placeholder="输入后点地图放置"
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
      )}
      {tool === 'icon' && (
        <label className="fu-field">
          图标
          <select value={icon} onChange={(e) => setIcon(e.target.value)}>
            <option value="★">★ 地标</option>
            <option value="▲">▲ 山峰</option>
            <option value="⌂">⌂ 聚落</option>
            <option value="⚑">⚑ 旗帜</option>
          </select>
        </label>
      )}
      <div className="fu-tools fu-navigation" role="group" aria-label="地图视野">
        <button
          aria-label="缩小地图"
          disabled={view.k <= 0.25}
          onClick={() => zoomAt(camera.current, [450, 270], 1 / 1.25)}
        >
          −
        </button>
        <output aria-label="地图缩放比例">{Math.round(view.k * 100)}%</output>
        <button
          aria-label="放大地图"
          disabled={view.k >= 5}
          onClick={() => zoomAt(camera.current, [450, 270], 1.25)}
        >
          ＋
        </button>
        <button onClick={() => changeView(readOnly ? snapshotView(shapes) : home)}>复位视野</button>
      </div>
      <p className="fu-map-help">
        {readOnly ? '历史地图 · 拖动平移，滚轮或双指缩放。' : '重复点选切换重叠对象，拖空白平移，滚轮或双指缩放。拖圆点调整大小。'}
      </p>
      <svg
        ref={svg}
        className="fu-map"
        viewBox={`${left} ${top} ${width} ${height}`}
        role="img"
        aria-label={readOnly ? '存档地图' : '共写桌地图'}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => finish(e)}
        onPointerCancel={(e) => finish(e, true)}
        onLostPointerCapture={(e) => finish(e, true)}
      >
        <defs>
          <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1.3" fill="var(--border)" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`} className="fu-world">
          <rect
            x={(left-view.x) / view.k}
            y={(top-view.y) / view.k}
            width={width / view.k}
            height={height / view.k}
            fill={`url(#${gridId})`}
            stroke="none"
          />
          {shapeIds.map((id) => {
              const shape = shapes.get(id)
              if (!(shape instanceof Y.Map)) return null
              const base = shape.get('pos') as Point
              if (!Array.isArray(base) || base.length !== 2 || !base.every(Number.isFinite)) return null
              const { pos, size } = geometry(shape, edit?.id === id ? edit : undefined)
              const kind = shape.get('kind')
              const value = shape.get('value')
              const points =
                kind === 'pen' && Array.isArray(value)
                  ? value.filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
                  : []
              return (
                <g
                  key={id}
                  id={gridId + '-' + id}
                  data-shape={id}
                  data-kind={String(kind)}
                  className={selected === id && tool === 'move' ? 'selected' : ''}
                  transform={'translate(' + pos.join(' ') + ')'}
                >
                  {!readOnly && tool === 'move' && kind !== 'pen' &&
                    <circle r={handle * 1.2} opacity="0" fill="transparent" stroke="none" pointerEvents="fill" />}
                  {kind === 'rect' && (
                    <rect x={-size[0] / 2} y={-size[1] / 2} width={size[0]} height={size[1]} rx="5" />
                  )}
                  {kind === 'circle' && <circle r={size[0] / 2} />}
                  {(kind === 'text' || kind === 'icon') && (
                    <text className="fu-label-hit" textAnchor="middle" dominantBaseline="central" fontSize={kind === 'icon' ? 36 : 23}>
                      {String(value ?? '')}
                    </text>
                  )}
                  {kind === 'pen' && (
                    <>
                      <polyline points={line(points)} className="stroke-hit" />
                      <polyline points={line(points)} className="stroke" />
                    </>
                  )}
                </g>
              )
            })}
          {selectedShape && tool === 'move' && (
            <use href={'#' + gridId + '-' + selected} pointerEvents="none" className="fu-highlight" />
          )}
          {active?.kind === 'pen' && <polyline className="stroke" points={line(active.points)} />}
          {box && (
            <g data-resize={selected} className="fu-resize">
              <rect
                x={box.pos[0] - box.size[0] / 2}
                y={box.pos[1] - box.size[1] / 2}
                width={box.size[0]}
                height={box.size[1]}
                fill="none"
                strokeDasharray="4 4"
                pointerEvents="none"
              />
              <g transform={`translate(${box.pos[0] + box.size[0] / 2} ${box.pos[1] + box.size[1] / 2})`}>
                <path
                  d={`M0,0 l${handle},${handle}`}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                <circle cx={handle} cy={handle} r={handle * 1.4} fill="transparent" stroke="none" />
                <circle
                  cx={handle}
                  cy={handle}
                  r={handle * 0.7}
                  fill="var(--accent)"
                  stroke="var(--panel)"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            </g>
          )}
        </g>
      </svg>
      {tool === 'move' && shapes.get(selected)?.get('kind') === 'text' && (
        <label className="fu-field">
          修改标注
          <input
            maxLength={80}
            value={String(shapes.get(selected)?.get('value') ?? '')}
            onChange={(e) => shapes.get(selected)?.set('value', e.target.value)}
          />
        </label>
      )}
    </>
  )
}
