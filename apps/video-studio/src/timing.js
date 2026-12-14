export function duration(config, script) {
  return script.segments.reduce((beats, s) => beats + s.beats, (script.introBeats||0)+(script.outroBeats||0)) * 60 / config.bpm
}
export function locate(config, script, seconds) {
  let beat = script.introBeats || 0
  const first = beat * 60 / config.bpm
  const last = duration(config,script) - (script.outroBeats||0)*60/config.bpm
  if(seconds<first && first>0) return {card:'intro',index:0,start:0,end:first,progress:seconds/first}
  if(script.outroBeats && seconds>=last){
    const end=duration(config,script)
    return {card:'outro',index:script.segments.length-1,start:last,end,progress:(seconds-last)/(end-last)}
  }
  for (const [index, segment] of script.segments.entries()) {
    const start = beat * 60 / config.bpm
    beat += segment.beats
    const end = beat * 60 / config.bpm
    if (seconds < end || index === script.segments.length - 1)
      return {index, start, end, progress: Math.max(0, Math.min(1, (seconds - start) / (end - start)))}
  }
}
export function tier(config, value) {
  const sorted = [...config.tiers].sort((a,b) => b.min - a.min)
  return sorted.find(item => item.min <= value) ?? sorted.at(-1)
}
