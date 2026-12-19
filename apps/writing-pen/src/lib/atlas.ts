import type * as Y from 'yjs'

export type Layer = { name: string; asset: string }
export type Region = { name: string; kind: string; desc: string; color: string; path: string }
export type Point = { x: number; y: number }
export type Pin = Point & { name: string }
export type MapScale = { widthKm: number; heightKm: number }
export type Atlas = {
  scale?: MapScale
  layers: Record<string, Layer>
  regions: Record<string, Region>
  notes: Record<string, string>
  pins: Record<string, Pin>
}

export function mapScale(widthKm: number, imageWidth: number, imageHeight: number): MapScale | undefined {
  if (![widthKm, imageWidth, imageHeight].every(n => Number.isFinite(n) && n > 0)) return
  const height = widthKm * imageHeight / imageWidth
  const heightKm = height >= 100 ? Math.round(height) : Number(height.toFixed(2))
  if (Number.isFinite(heightKm) && heightKm > 0) return { widthKm, heightKm }
}

export function scaleLabel(scale: MapScale) {
  return scale.widthKm + ' × ' + scale.heightKm + ' 公里'
}

// The atlas is a flat drawing. Longitude and latitude are labels, not spherical angles.
export function distanceKm(scale: MapScale, a: Point, b: Point) {
  return Math.hypot((a.x - b.x) * scale.widthKm, (a.y - b.y) * scale.heightKm)
}

export function scaleBar(scale: MapScale, canvasWidth: number) {
  const kmPerPixel = scale.widthKm / canvasWidth
  const target = kmPerPixel * 128
  const unit = 10 ** Math.floor(Math.log10(target))
  const km = unit * (target >= 5 * unit ? 5 : target >= 2 * unit ? 2 : 1)
  return { pixels: km / kmPerPixel, km }
}

// The full image extent is shared across layers. North is up, east is right.
export function mapPoint(lon: number, lat: number): Point | undefined {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) return
  return { x: (lon + 180) / 360, y: (90 - lat) / 180 }
}

export function degrees({ x, y }: Point) {
  return { lon: Number((x * 360 - 180).toFixed(2)), lat: Number((90 - y * 180).toFixed(2)) }
}

export function coordinates(point: Point) {
  const { lon, lat } = degrees(point)
  function angle(value: number, positive: string, negative: string) {
    return Math.abs(value).toFixed(2) + '°' + (value === 0 ? '' : value > 0 ? positive : negative)
  }
  return angle(lon, 'E', 'W') + '，' + angle(lat, 'N', 'S')
}

// Accept the displayed coordinate pair as well as signed decimal degrees, longitude first.
export function parseCoordinates(text: string): Point | undefined {
  const pair = text.trim().toUpperCase().replaceAll('−', '-').replace(/\s+([°EWNS])/g, '$1')
    .split(/\s*[,，]\s*|\s+/)
  if (pair.length !== 2) return
  function angle(value: string, positive: string, negative: string) {
    const match = /^([+-]?(?:\d+\.?\d*|\.\d+))°?([EWNS]?)$/.exec(value)
    if (!match) return NaN
    const [, amount, direction] = match
    if (!direction) return Number(amount)
    if (/^[+-]/.test(amount) || (direction !== positive && direction !== negative)) return NaN
    return Number(amount) * (direction === negative ? -1 : 1)
  }
  return mapPoint(angle(pair[0], 'E', 'W'), angle(pair[1], 'N', 'S'))
}

export function placeLabel(pin: Pin) {
  return pin.name + '（' + coordinates(pin) + '）'
}

export function savePin(doc: Y.Doc, pin: Pin) {
  const pins = doc.getMap<Pin>('atlasPins')
  const label = placeLabel(pin)
  for (const existing of pins.values()) if (placeLabel(existing) === label) return
  pins.set(crypto.randomUUID(), pin)
}

// The editable story text is the source of truth, including in archived snapshots.
export function storyPoints(places: string): Pin[] {
  const points: Pin[] = []
  for (const line of places.split('\n')) {
    const match = /（(\d{1,3}(?:\.\d{1,2})?)°([EW]?)，(\d{1,2}(?:\.\d{1,2})?)°([NS]?)）/.exec(line)
    if (!match) continue
    const name = line.slice(0, match.index).trim()
    const [, lon, ew, lat, ns] = match
    if (!name || (!ew && Number(lon)) || (!ns && Number(lat))) continue
    const point = mapPoint(Number(lon) * (ew === 'W' ? -1 : 1), Number(lat) * (ns === 'S' ? -1 : 1))
    if (point) points.push({ name, ...point })
  }
  return points
}

export function appendPlace(doc: Y.Doc, pin: Pin) {
  const places = doc.getText('sessionPlaces')
  const value = places.toString()
  const line = placeLabel(pin)
  if (storyPoints(value).some(point => placeLabel(point) === line)) return
  places.insert(places.length, (value && !value.endsWith('\n') ? '\n' : '') + line)
}

export function readAtlas(doc: Y.Doc): Atlas {
  const scale = doc.getMap<MapScale>('sessionConfig').get('atlasScale')
  return {
    ...(scale && [scale.widthKm, scale.heightKm].every(n => Number.isFinite(n) && n > 0) ? { scale } : {}),
    layers: doc.getMap('atlasLayers').toJSON(),
    regions: doc.getMap('atlasRegions').toJSON(),
    notes: doc.getMap('atlasNotes').toJSON(),
    pins: doc.getMap('atlasPins').toJSON(),
  }
}

// Read only the named JSON object and numeric polygons. Never mount the supplied HTML.
export function parseRegions(html: string) {
  const literal = /const\s+data\s*=\s*(\{[^;]+\})\s*;\s*const\s+svg\b/.exec(html)?.[1]
  if (!literal || !html.includes('viewBox="26 60 1322 970"')) throw Error('未找到兼容的世界地理图')
  const info = JSON.parse(literal)
  const regions: Record<string, Region> = {}
  for (const match of html.matchAll(/<path\s+[^>]*class="region"\s+data-id="([a-z][a-z0-9_]{0,63})"\s+d="([MLZ0-9.,\s-]+)"/g)) {
    const [, id, path] = match
    if (!Object.hasOwn(info, id)) continue
    const { name, kind, desc, color } = info[id]
    if (![name, kind, desc, color].every(v => typeof v === 'string') || !/^#[a-f0-9]{6}$/i.test(color))
      throw Error('区域资料格式有误')
    regions[id] = { name, kind, desc, color, path }
  }
  if (!Object.keys(regions).length || Object.keys(info).length !== Object.keys(regions).length)
    throw Error('区域边界与地理说明未能一一对应')
  return regions
}

export function regionLabel(atlas: Atlas, id: string) {
  const region = atlas.regions[id]
  if (!region) return id
  return Object.entries(atlas.regions).some(([key, other]) => key !== id && other.name === region.name)
    ? region.name + ' · ' + region.kind : region.name
}

export function atlasDiff(now: Atlas, before?: Atlas) {
  const lines: string[] = []
  const from = before?.scale && scaleLabel(before.scale)
  const to = now.scale && scaleLabel(now.scale)
  if (from !== to) lines.push('地图比例尺　' + (from || '未设定') + ' → ' + (to || '未设定'))
  for (const [key, label] of [['layers', '图层'], ['regions', '区域'], ['pins', '地标']] as const) {
    const a = before?.[key] || {}, b = now[key]
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const prev = a[id], next = b[id]
      const prevName = key === 'pins' && before?.pins[id] ? placeLabel(before.pins[id]) :
        key === 'regions' && before ? regionLabel(before, id) : prev?.name
      const nextName = key === 'pins' && now.pins[id] ? placeLabel(now.pins[id]) :
        key === 'regions' ? regionLabel(now, id) : next?.name
      if (!prev) lines.push('新增' + label + '　' + nextName)
      else if (!next) lines.push('移除' + label + '　' + prevName)
      else if (Object.keys({...prev, ...next}).some(field => Reflect.get(prev, field) !== Reflect.get(next, field)))
        lines.push('修改' + label + '　' + prevName + (prevName === nextName ? '' : ' → ' + nextName))
    }
  }
  for (const id of new Set([...Object.keys(before?.notes || {}), ...Object.keys(now.notes)])) {
    const a = before?.notes[id] || '', b = now.notes[id] || ''
    if (a !== b) lines.push(regionLabel(now.regions[id] ? now : before || now, id) + '　' + (a || '—') + ' → ' + (b || '—'))
  }
  return lines
}
