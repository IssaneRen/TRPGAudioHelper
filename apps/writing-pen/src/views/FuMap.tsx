import { useEffect, useRef, useState, type PointerEvent } from 'react'
import * as Y from 'yjs'

const tools = { move: '移动', rect: '方形', circle: '圆形', text: '文字', icon: '图标', pen: '铅笔' } as const
type Tool = keyof typeof tools
type Point = [number, number]
type Gesture = { pointer: number; start: Point; pos: Point; id?: string; points?: Point[] }
const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)))
const line = (points: Point[]) => points.map((p) => p.join(',')).join(' ')

export default function FuMap({ doc }: { doc: Y.Doc }) {
  const shapes = doc.getMap<Y.Map<unknown>>('map')
  const [, render] = useState(0)
  const [tool, setTool] = useState<Tool>('move')
  const [selected, select] = useState('')
  const [label, setLabel] = useState('')
  const [icon, setIcon] = useState('★')
  const gesture = useRef<Gesture | undefined>(undefined)
  const svg = useRef<SVGSVGElement>(null)
  const redraw = () => render((n) => n + 1)
  useEffect(() => {
    shapes.observeDeep(redraw)
    return () => shapes.unobserveDeep(redraw)
  }, [shapes])

  function position(e: PointerEvent<SVGSVGElement>): Point {
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return [clamp(point.x, 900), clamp(point.y, 540)]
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
  function down(e: PointerEvent<SVGSVGElement>) {
    if (gesture.current || e.button !== 0) return
    const pos = position(e)
    const id = (e.target as Element).closest('[data-shape]')?.getAttribute('data-shape') || ''
    if (tool === 'move') {
      select(id)
      if (!id) return
      gesture.current = { pointer: e.pointerId, id, start: pos, pos }
    } else if (tool === 'pen') {
      gesture.current = { pointer: e.pointerId, start: pos, pos, points: [pos] }
    } else {
      if (tool === 'text' && !label.trim()) {
        document.getElementById('fu-label')?.focus()
        return
      }
      create(tool, pos, tool === 'text' ? label.trim() : tool === 'icon' ? icon : undefined)
      setTool('move')
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current
    if (!g || g.pointer !== e.pointerId) return
    const next = position(e)
    if (g.points && g.points.length < 1500 && Math.hypot(next[0] - g.pos[0], next[1] - g.pos[1]) >= 3)
      g.points.push(next)
    g.pos = next
    redraw()
  }
  function offset(base: Point, g: Gesture): Point {
    return [clamp(base[0] + g.pos[0] - g.start[0], 900), clamp(base[1] + g.pos[1] - g.start[1], 540)]
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current
    if (!g || g.pointer !== e.pointerId) return
    gesture.current = undefined
    g.pos = position(e)
    if (g.points) {
      const relative = [...g.points, g.pos].map(([x, y]): Point => [x - g.start[0], y - g.start[1]])
      create('pen', g.start, relative)
    } else if (g.id) {
      const shape = shapes.get(g.id)
      if (shape && (g.pos[0] !== g.start[0] || g.pos[1] !== g.start[1]))
        shape.set('pos', offset(shape.get('pos') as Point, g))
    }
    redraw()
  }
  return (
    <>
      <div className="fu-tools" role="group" aria-label="地图工具">
        {(Object.keys(tools) as Tool[]).map((t) => (
          <button key={t} aria-pressed={tool === t} onClick={() => setTool(t)}>
            {tools[t]}
          </button>
        ))}
        <button
          disabled={!shapes.has(selected)}
          onClick={() => {
            shapes.delete(selected)
            select('')
          }}
        >
          删除选中
        </button>
      </div>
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
      <svg
        ref={svg}
        className="fu-map"
        viewBox="0 0 900 540"
        role="img"
        aria-label="共写桌地图"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={() => {
          gesture.current = undefined
          redraw()
        }}
      >
        <defs>
          <pattern id="fu-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1.3" fill="var(--border)" />
          </pattern>
        </defs>
        <rect width="900" height="540" fill="url(#fu-grid)" />
        {Array.from(shapes.keys())
          .sort()
          .map((id) => {
            const shape = shapes.get(id)
            if (!(shape instanceof Y.Map)) return null
            const base = shape.get('pos') as Point
            if (!Array.isArray(base) || base.length !== 2 || !base.every(Number.isFinite)) return null
            const g = gesture.current
            const pos = g?.id === id ? offset(base, g) : base
            const kind = shape.get('kind')
            const value = shape.get('value')
            const points =
              kind === 'pen' && Array.isArray(value)
                ? value.filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
                : []
            return (
              <g
                key={id}
                data-shape={id}
                data-kind={String(kind)}
                className={selected === id ? 'selected' : ''}
                transform={'translate(' + pos.join(' ') + ')'}
              >
                {kind === 'rect' && <rect x="-38" y="-23" width="76" height="46" rx="5" />}
                {kind === 'circle' && <circle r="27" />}
                {(kind === 'text' || kind === 'icon') && (
                  <text textAnchor="middle" dominantBaseline="central" fontSize={kind === 'icon' ? 36 : 23}>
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
        {gesture.current?.points && <polyline className="stroke" points={line(gesture.current.points)} />}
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
