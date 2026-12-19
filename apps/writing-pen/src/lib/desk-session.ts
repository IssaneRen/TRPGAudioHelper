import { readAtlas } from './atlas'
import * as Y from 'yjs'

export const systems = {
  FU: {
    title: 'FU · Fabula Ultima',
    source: 'https://www.needgames.it/wp-content/uploads/2022/11/Fabula-Ultima-Character-Sheet.pdf',
    stats: ['敏捷 DEX', '洞察 INS', '力量 MIG', '意志 WLP'],
    fields: ['角色等级', '职业／职业等级', '经验 XP', 'HP', 'MP', '物资点 IP', 'Fabula 点', '羁绊', '装备'],
  },
  CoC: {
    title: 'CoC · 第七版',
    source: 'https://www.chaosium.com/cthulhu-character-sheets/',
    stats: ['力量 STR', '体质 CON', '体型 SIZ', '敏捷 DEX', '外貌 APP', '智力 INT', '意志 POW', '教育 EDU'],
    fields: ['职业', '技能／成长', '理智 SAN', '幸运 Luck', 'HP', 'MP', '装备'],
  },
  DnD: {
    title: 'D&D · 5e（2024）',
    source: 'https://media.dndbeyond.com/compendium-images/free-rules/downloads/2024-character-sheet.pdf',
    stats: ['力量 STR', '敏捷 DEX', '体质 CON', '智力 INT', '感知 WIS', '魅力 CHA'],
    fields: ['等级', '职业／子职', '经验 XP', '熟练加值', '护甲等级 AC', 'HP', '法术位', '装备'],
  },
  Other: { title: '其他规则', source: '', stats: ['属性'], fields: ['等级／成长', '状态', '装备'] },
}
export type System = keyof typeof systems
export type Actor = Record<string, string>
export type Entry = { episode: number; name: string; createdAt: string; version: number }

export function actors(doc: Y.Doc) {
  return doc.getMap<Y.Map<string>>('sessionActors')
}

export function readSession(doc: Y.Doc) {
  return {
    system: (doc.getMap('sessionConfig').get('system') || 'FU') as System,
    summary: doc.getText('sessionSummary').toString(),
    places: doc.getText('sessionPlaces').toString(),
    actors: Object.fromEntries(
      Array.from(actors(doc), ([id, actor]) => [id, actor.toJSON() as Actor] as const).sort(([a], [b]) =>
        a.localeCompare(b),
      ),
    ),
    notes: doc.getText('notes').toDelta(),
    map: doc.getMap('map').toJSON(),
    atlas: readAtlas(doc),
  }
}

// Two clients may have inserted the same fields in a different order.
export function fingerprint(snapshot: unknown) {
  return JSON.stringify(snapshot, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  )
}

export function changeText(text: Y.Text, next: string) {
  const prev = text.toString()
  let left = 0,
    right = 0
  while (left < prev.length && left < next.length && prev[left] === next[left]) left++
  while (
    right < prev.length - left &&
    right < next.length - left &&
    prev[prev.length - right - 1] === next[next.length - right - 1]
  )
    right++
  // A Y.Text splice must not bisect an emoji's surrogate pair.
  if (left > 0 && /[\uDC00-\uDFFF]/.test(prev.charAt(left))) left--
  if (right > 0 && /[\uDC00-\uDFFF]/.test(prev.charAt(prev.length - right))) right--
  text.doc!.transact(() => {
    if (prev.length - left - right) text.delete(left, prev.length - left - right)
    if (next.length - left - right) text.insert(left, next.slice(left, next.length - right))
  })
}

export function decodeDesk(encoded: string) {
  const doc = new Y.Doc()
  Y.applyUpdate(
    doc,
    Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
  )
  return doc
}
