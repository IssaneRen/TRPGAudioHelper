import type * as Y from 'yjs'

export type Layer = { name: string; asset: string }
export type Region = { name: string; kind: string; desc: string; color: string; path: string }
export type Pin = { name: string; x: number; y: number }
export type Atlas = {
  layers: Record<string, Layer>
  regions: Record<string, Region>
  notes: Record<string, string>
  pins: Record<string, Pin>
}

export function readAtlas(doc: Y.Doc): Atlas {
  return {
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
  for (const [key, label] of [['layers', '图层'], ['regions', '区域'], ['pins', '地标']] as const) {
    const a = before?.[key] || {}, b = now[key]
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const prev = a[id], next = b[id]
      const prevName = key === 'regions' && before ? regionLabel(before, id) : prev?.name
      const nextName = key === 'regions' ? regionLabel(now, id) : next?.name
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
