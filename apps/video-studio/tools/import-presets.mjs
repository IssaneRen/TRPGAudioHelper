// 手动迁移已有工程导出的故事和配乐。只访问 story.json、出处表、台本与成品音轨。
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const projects = resolve(process.argv[2] || join(here, '../../../../aigc/projects'))
const destination = resolve(process.argv[3] || join(here, '../../../trpg-ai-gateway/video-presets'))
mkdirSync(destination, { recursive: true })

const read = (dir, name) => readFileSync(join(projects, dir, name), 'utf8')
const story = dir => JSON.parse(read(dir, 'src/story.json'))
const refs = dir => read(dir, 'research/sources.md').replaceAll('\r\n', '\n')
const table = md => md.split('\n').filter(row => /^\| .+ \| .+ \|/.test(row))
  .slice(1).map(row => row.slice(2, -2).split(' | '))
const round = n => Math.round(n * 100) / 100

function kline(id, name, dir) {
  const src = story(dir)
  const rows = table(refs(dir))
  assert.equal(rows.length, src.events.length, dir)
  const segments = src.events.map((event, i) => {
    const row = rows[i]
    if (id === 'audrey') assert.equal(row[1], (i + 1) + ' · ' + event.title)
    else assert.equal(Number(row[0]), event.beat)
    const source = id === 'audrey' ? row[4] : id === 'san' ? row.slice(5, -1).join(' · ') : row[5]
    return {
      title: event.title,
      text: event.desc ?? '',
      source: source.replaceAll('<br>', '\n'),
      value: event.close,
      beats: (src.events[i + 1]?.beat ?? src.outroBeat) - event.beat,
      x: 500, y: 500, shapes: [],
      effect: event.banner ? (event.banner.tone === 'red' ? 'flash' : 'shake') : 'none',
    }
  })
  const introBeats = src.events[0].beat + src.meta.firstBeat * src.meta.bpm / 60
  return { id, name, opening: src.intro.issuePrice ?? 100, geo: 'custom', segments,
    introBeats, outroBeats: +((src.meta.durationSec - src.meta.firstBeat) * src.meta.bpm / 60 - src.outroBeat).toFixed(6),
    introText: src.meta.titleLines.join(' ').replace(/[{}]/g,''),
    outroText: src.meta.outroQuote || src.meta.outroFoot || src.meta.outroTitle }

}

function map(geo, name) {
  const dir = 'coc' + geo + '-map'
  const { regions, meta } = story(dir)
  const sources = refs(dir).split('\n## ').slice(1)
  assert.equal(sources.length, regions.length)
  const segments = regions.map((r, i) => {
    assert.ok(sources[i].startsWith(r.name + ' · '))
    const source = table(sources[i]).map(row => row.join(' · ')).join('\n')
    // 世界地图的原始画幅为 1000 × 375，保持路径和地标同一偏移量。
    return {
      title: r.name, text: r.text.join('\n'), source, value: r.score, beats: meta.regionBeats,
      x: r.at[0], y: round(r.at[1] + (geo === '1925' ? 312.5 : 0)), shapes: r.shapes,
      effect: 'none',
    }
  })
  return { id: 'coc' + geo, name, opening: 0, geo, segments,
    introBeats: +(meta.introBeats + meta.firstBeat * meta.bpm / 60).toFixed(6),
    outroBeats: +((meta.durationSec - meta.firstBeat) * meta.bpm / 60 - meta.outroBeat).toFixed(6),
    introText: meta.intro.join(''), outroText: meta.finalText.join('') }
}

function tingen() {
  const data = JSON.parse(read('map-script-board', 'data/board-data.json'))
  const { regions, map, footnote } = data.scripts.find(s => s.id === 'lotm1-tingen')
  function point([x, y]) {
    return [round(x * 1000 / map.w), round((y + (map.w - map.h) / 2) * 1000 / map.w)]
  }
  const segments = regions.filter(r => Number.isFinite(r.score) && r.text.length).map(r => {
    const [x, y] = point(r.at)
    return {
      title: r.name, text: r.text.join('\n').replace('〔梗概·自动汇编，待改写〕', ''),
      source: ['《诡秘之主》第一部 · ' + r.ev.join(' / '), r.note, footnote, '街区边界为模拟推演'].join('\n'),
      value: r.score, beats: 16, x, y, shapes: [], effect: 'none',
      ...(r.poly ? { polygon: r.poly.map(point) } : {}),
    }
  })
  return { id: 'tingen', name: '1349 · 廷根（草稿）', opening: 0, geo: 'custom', segments }
}

const projectsByTrack = [
  ['audrey', '诡秘之主 · 奥黛丽', 'audrey-kline-150'],
  ['klein', '诡秘之主 · 克莱恩', 'lotm-kline'],
  ['carter', '伦道夫·卡特', 'carter-kline'],
  ['san', '1921 · 新英格兰 SAN 值', 'coc1921-kline'],
]
const tiers = story('coc1925-map').ratings.map(({ min, rating, color }, i) => ({
  min, label: rating, color,
  icon: ['😇','😊','🙂','🤨','😟','😰','😱','👿','👹','💀','☠️','👁️','🕷️','🐙','🕳️','⚰️'][i],
  music: min >= 0 ? 'a' : min >= -12 ? 'b' : min >= -32 ? 'c' : 'd',
  effect: min >= 0 ? 'none' : min >= -18 ? 'flash' : min >= -52 ? 'shake' : 'tear',
}))
const defaults = [
  {
    id: 'kline', name: '人生 K 线图', format: 'kline', bpm: 128, music: 'audrey',
    header: '人生 K 线图', footer: '涨跌为剧情演绎', tiers: [],
    scripts: projectsByTrack.map(row => kline(...row)),
  },
  {
    id: 'map', name: '地图几何冲刺', format: 'map', bpm: 106, music: 'tier',
    header: '地图几何冲刺', footer: '分值为剧情推演 · 地点为示意位置', tiers,
    scripts: [map('1921', '1921 · 新英格兰'), map('1925', '1925 · 周游世界'), tingen()],
  },
]
for (const { scripts } of defaults) {
  for (const script of scripts) {
    for (const s of script.segments) {
      assert.ok(s.title && s.source && s.source.length <= 4000, script.name + ' / ' + s.title)
      assert.ok(s.beats >= 0.125 && s.beats <= 128 && Number.isFinite(s.value))
      assert.ok([[s.x, s.y], ...s.polygon || []].flat().every(v => v >= 0 && v <= 1000))
    }
    console.log(script.name, script.segments.length)
  }
}
writeFileSync(join(destination, 'defaults.json'), JSON.stringify(defaults, null, 2) + '\n')

// 保留片头、正文与片尾完整配乐。地图只收录工程合成的四档，排除平台试听片段。
for (const [id, , dir] of projectsByTrack) {
  const { meta } = story(dir)
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', join(projects, dir, 'public/score.wav'),
    '-t', String(meta.durationSec), '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '128k',
    '-ar', '48000', '-metadata', 'title=' + (id === 'audrey' ? '周一，三点' : id),
    '-metadata', 'comment=' + (meta.bgmCredit || '合成配乐'), join(destination, id + '.mp3')])
}
for (const id of ['a', 'b', 'c', 'd']) {
  copyFileSync(join(projects, 'map-script-board/assets/audio', id.toUpperCase() + '.mp3'), join(destination, id + '.mp3'))
}
