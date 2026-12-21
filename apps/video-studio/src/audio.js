import { cuts } from './live.js'
import { duration, tier } from './timing.js'
import { mapTiming, mapTypes } from './visual/mapFx.js'

const djCredit = 'Final Battle of the Dark Wizards — Kevin MacLeod (incompetech.com) · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · DJ 重编、剪辑及变速'
export const tracks = [
  { id: 'audrey', label: '周一，三点 · 奥黛丽', bpm: 128 },
  { id: 'klein', label: '愚者 · DJ 版', bpm: 105, credit: djCredit },
  { id: 'carter', label: '卡特 · DJ 版', bpm: 105, credit: djCredit },
  { id: 'san', label: 'SAN · 恐怖合成', bpm: 92 },
  { id: 'tier', label: '跟随分值档位', bpm: 106 },
  { id: 'a', label: 'A · 平静', bpm: 106 },
  { id: 'b', label: 'B · 不安', bpm: 106 },
  { id: 'c', label: 'C · 危险', bpm: 106 },
  { id: 'd', label: 'D · 崩溃', bpm: 106 },
  { id: 'synth', label: '随剧情合成' },
  { id: 'silent', label: '无配乐' },
]
const byId = new Map(tracks.map(track => [track.id, track]))

async function audioBytes(id) {
  if (/^data:audio\/[\w.+-]+;base64,/.test(id)) {
    const binary = atob(id.slice(id.indexOf(',') + 1))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes.buffer
  }
  const track = byId.get(id)
  if (!track || id === 'tier') throw new Error('请为当前档位选择有效配乐')
  const response = await fetch('/site-api/api/video-studio/audio/' + track.id + '.mp3', {
    credentials: 'same-origin', cache: 'no-store',
  })
  if (response.status === 401) throw new Error('请重新登录后加载配乐')
  if (!response.ok) throw new Error('未能加载配乐「' + track.label + '」')
  return response.arrayBuffer()
}

function voice(ctx,end) {
  return function tone(at, length, wave, pitch, finalPitch, gain) {
    const until = Math.min(end, at + length)
    if (until - at < 0.004) return
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = wave
    osc.frequency.setValueAtTime(pitch, at)
    osc.frequency.exponentialRampToValueAtTime(finalPitch, until)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(gain, at + Math.min(0.006, (until - at) / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, until)
    osc.connect(env).connect(ctx.destination)
    osc.start(at)
    osc.stop(until)
  }
}

// 音效和画面共用拍表。仅叠加主动开启的音效，底轨不切段、不重启。
function mapSound(ctx,fx,step,start,end) {
  const {hit,echoes,strength} = mapTiming(fx)
  const origin = start+(fx.at ?? 0)*step
  const until = Math.min(end,fx.beats == null ? end : origin+fx.beats*step)
  const at = origin+hit*step
  if (at>=until || !strength) return
  const tone = voice(ctx,until)
  tone(at,.33,'sine',155,39,.21*strength)
  if (fx.type==='mapPulse') return
  // 下潜、裂帛和短促错频。尾声延长，主冲击结束后按余震拍点重触发。
  tone(at,1.8,'sine',86,24,.14*strength)
  if (strength>=.55 || fx.finale) {
    const length = fx.finale ? 1.6 : strength===1 ? 2.2 : 1.2
    tone(at,length,'sawtooth',320,45,.046*strength)
    tone(at,length,'triangle',890,1740,.027*strength)
  }
  for (const b of [hit,...echoes]) {
    const time = origin+b*step
    if (time>=until) break
    const gain = strength*(b===hit ? .042 : .027)
    tone(time,.11,'square',810,163,gain)
    tone(time+.045,.1,'square',171,1360,gain)
  }
}

// 合成模式以故事段落为乐句。行情连续下跌时下移低音，地图按危险程度降调。
function score(ctx, config, script, index, start, end, drops) {
  const { value, effect } = script.segments[index]
  const depth = config.format === 'map' ? Math.min(6, Math.max(0, -Math.floor(value / 10))) : Math.min(6, drops)
  const base = 110 * 2 ** (([0, -2, -5, -7][index % 4] - depth * 2) / 12)
  const step = 60 / config.bpm
  const notes = depth > 0 ? [0, 3, 7, 6, 3, 0, -5, -9] : [0, 4, 7, 12, 14, 12, 7, 4]
  const tone = voice(ctx,end)
  for (let beat = 0; start + beat * step < end; beat++) {
    const at = start + beat * step
    tone(at, 0.24, 'sine', beat === 0 && effect !== 'none' ? 232 : 163, 39, 0.4)
    tone(at + step * 0.2, step * 1.3, 'triangle', base, base, 0.22)
    for (let sub = 0; sub < 2; sub++) {
      const key = base * 4 * 2 ** (notes[(beat * 2 + sub) % notes.length] / 12)
      tone(at + step * 0.5 * sub, step * 1.5, 'sine', key, key, sub ? 0.12 : 0.21)
    }
  }
}

export async function soundtrack(config, script, readAudio = audioBytes) {
  const length = duration(config, script)
  if (!(length > 0 && length <= 600)) throw new Error('时长须大于 0 且不超过 10 分钟')
  const pauses=cuts(script)
  if(pauses.length) {
    const base=await soundtrack(config,{...script,segments:script.segments.map(({live,...rest})=>rest)},readAudio)
    return insertMusic(base,pauses,config,length)
  }
  const ctx = new OfflineAudioContext(2, Math.round(length * 48000), 48000)
  const graded = config.music === 'tier'
  const cues = script.segments.map((s,index)=>({...s,index,id: graded ? tier(config,s.value)?.music : config.music}))
  if (script.introBeats) cues.unshift({beats:script.introBeats,fx:script.introFx,index:0,id:graded?'a':config.music})
  if (script.outroBeats) cues.push({beats:script.outroBeats,fx:script.outroFx,index:script.segments.length-1,id:graded?'b':config.music})
  const ids = cues.map(c=>c.id)
  const clips = new Map()
  for (const id of new Set(ids)) {
    if (id === 'synth' || id === 'silent') continue
    const bytes = await readAudio(id)
    try {
      clips.set(id, await ctx.decodeAudioData(bytes))
    } catch {
      throw new Error('配乐无法解码，请更换音频文件')
    }
  }

  let beat = 0, drops = 0
  for (const [i, s] of cues.entries()) {
    const id = ids[i]
    const start = beat * 60 / config.bpm
    beat += s.beats
    const end = beat * 60 / config.bpm
    drops = s.value < (script.segments[s.index - 1]?.value ?? script.opening) ? drops + 1 : 0
    if (id === 'silent') continue
    for (const fx of s.fx ?? []) {
      if (fx.sound && mapTypes.includes(fx.type)) mapSound(ctx,fx,60/config.bpm,start,end)
    }
    if (id === 'synth') {
      score(ctx, config, script, s.index, start, end, drops)
      continue
    }
    // 全片曲目连续播放；按档配乐每区重启。内置音轨随 BPM 变速，自选音乐保留原速。
    if (!graded && i) continue
    const until = graded ? end : length
    const clip = ctx.createBufferSource()
    clip.buffer = clips.get(id)
    clip.loop = true
    const sourceBpm = byId.get(id)?.bpm ?? config.bpm
    clip.playbackRate.value = config.bpm / sourceBpm
    // 从原音轨剪去前奏，按原速换算。预览和导出都从同一个采样位置开始。
    const skip = config.format === 'kline' && script.score?.music === id ? script.score.skipBeats ?? 0 : 0
    const offset = skip * 60 / sourceBpm
    if (!Number.isFinite(skip) || offset < 0 || offset >= clip.buffer.duration) throw Error('配乐起点超出音轨长度')
    const fade = ctx.createGain()
    const ramp = Math.min((until - start) / 3, graded ? 0.018 : 0.12)
    fade.gain.setValueAtTime(0, start)
    fade.gain.linearRampToValueAtTime(0.9, start + Math.min(ramp, 0.008))
    fade.gain.setValueAtTime(0.9, until - ramp)
    fade.gain.linearRampToValueAtTime(0, until)
    clip.connect(fade).connect(ctx.destination)
    clip.start(start, offset)
    clip.stop(until)
  }
  return ctx.startRendering()
}

// Copy on integer sample boundaries. Only the short seams use fades, so that
// all later hits keep their exact positions in the original arrangement.
async function insertMusic(base,pauses,config,length) {
  const sr=base.sampleRate
  const sample=b=>Math.round(b*60*sr/config.bpm)
  const ctx=new OfflineAudioContext(2,1,sr)
  const out=ctx.createBuffer(2,Math.round(length*sr),sr)
  let from=0, target=0, returnRamp=0
  function smooth(u) {
    u=Math.max(0,Math.min(1,u))
    return u*u*(3-2*u)
  }
  function copy(until) {
    for(let ch=0;ch<2;ch++) {
      const src=base.getChannelData(ch), dest=out.getChannelData(ch)
      const n=Math.min(until-target,src.length-from)
      if(n<=0)continue
      dest.set(src.subarray(from,from+n),target)
      if(returnRamp){
        const rise=Math.min(returnRamp,n)
        for(let j=0;j<rise;j++)dest[target+j]*=smooth(j/rise)
      }
      const fade=Math.min(Math.floor(n/2),Math.round(sr*.028))
      for(let j=0;j<fade;j++){
        if(target)dest[target+j]*=j/fade
        if(until<out.length)dest[target+n-j-1]*=j/fade
      }
    }
  }
  for(const {index,source,start,end,live} of pauses) {
    const a=sample(start), b=sample(end), pivot=sample(source)
    copy(a)
    let clip
    if(live.music && config.music!=='silent'){
      try {clip=await ctx.decodeAudioData(await audioBytes(live.music))}
      catch {throw Error('第 '+(index+1)+' 段插曲无法解码，请更换音频')}
    }
    const slide=live.transition==='slideLeft' || live.transition==='bottomDeck'
    const bar=Math.min(pivot,sample(4))
    const lead=clip?sample(live.leadBeats??0):0
    if(lead && lead>=clip.length)throw Error('第 '+(index+1)+' 段插曲前奏超过音频长度')
    const n=Math.min((clip?.length??0)-lead,b-a)
    const fade=Math.min(Math.round(sr*.18),Math.floor(n/3))
    const attack=Math.max(1,sample(1.25))
    const release=Math.max(1,sample(live.downbeat ? .045 : 2.25))
    for(let ch=0;ch<2;ch++) {
      const src=base.getChannelData(ch), dest=out.getChannelData(ch)
      const alt=clip?.getChannelData(Math.min(ch,clip.numberOfChannels-1))
      for(let j=0;j<lead;j++){
        const gain=slide?smooth(j/lead):j/lead
        const dry=slide?dest[a-lead+j]:src[pivot-lead+j]
        dest[a-lead+j]=dry*(1-gain)+alt[j]*(slide ? .8 : .9)*gain
      }
      for(let j=0;j<b-a;j++){
        const t=j%bar
        // Keep a soft instrumental pulse when no insert is supplied or the excerpt ends early.
        const bed=src[pivot-bar+t]*.55*Math.min(1,t/240,(bar-1-t)/240)
        if(slide){
          // No repeated drum hit underneath a complete cue. The final beat carries its decay.
          const edge=smooth((b-a-1-j)/release)
          const mix=j<n?smooth((n-1-j)/Math.min(release,n/2))*(lead?1:smooth(j/attack)):0
          const fallback=n<b-a-sample(.12)?bed*(1-mix)*edge*smooth(j/attack):0
          dest[a+j]=fallback+(mix?alt[lead+j]*.8*mix:0)
          continue
        }
        const mix=j<n ? Math.min(1,lead?1:j/384,(n-1-j)/Math.max(1,fade)) : 0
        dest[a+j]=(bed*(1-mix)+(mix?alt[lead+j]*.9*mix:0))*Math.min(1,lead?1:j/384,(b-a-1-j)/1440)
      }
    }
    returnRamp=slide && !live.downbeat?sample(.8):0
    from=pivot
    target=b
  }
  copy(out.length)
  return out
}
