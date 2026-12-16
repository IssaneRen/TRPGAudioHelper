import {tracks} from './audio.js'
import {frameAspect} from './visual/format.js'

// 老版脚本只存了 id。复制和单篇导入时用 scoreId 保留原配乐的来源。
const originals = new Map(tracks.filter(t=>['audrey','klein','carter','san'].includes(t.id)).map(t=>[t.id,t]))
export function originalTrack(script) {
  return originals.get(script.scoreId ?? script.id)
}

export function playbackConfig(config, script) {
  if (script?.lock) return script.lock.settings
  if (config?.format !== 'kline' || !script) return config
  const original = originalTrack(script)
  const score = script.score ?? (original && {music:original.id, bpm:original.bpm})
  return score ? {...config, music:score.music, bpm:score.bpm} : config
}

export function withNewId({lock,...script}, id) {
  const original = originalTrack(script)
  const result = {...script,id}
  if (original) result.scoreId = original.id
  if (lock?.settings.format === 'kline') {
    if(!script.aspect && frameAspect({lock})==='classic') result.aspect='classic'
    const {music,bpm} = lock.settings
    result.score = {...script.score,music,bpm}
  }
  return result
}
