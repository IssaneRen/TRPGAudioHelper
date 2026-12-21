// Durations are on the master beat grid. The source audio clock excludes cutaways.
export const span = e => e.beats + (e.live?.beats ?? 0)
export const startBeat = (script,i) => script.segments.slice(0,i).reduce((b,e)=>b+span(e),script.introBeats||0)

export function cuts(script) {
  let beat=script.introBeats||0, added=0
  const list=[]
  for (const [index,e] of script.segments.entries()) {
    beat+=e.beats
    if (!e.live) continue
    list.push({index,live:e.live,source:beat,start:beat+added,end:beat+added+e.live.beats})
    added+=e.live.beats
  }
  return list
}

export function validateLive(s,isPicture,map) {
  const valid=pic=>isPicture(pic?.src) && (pic.frames===undefined || pic.frames===36)
  if (s.hook!==undefined && (map || !Array.isArray(s.hook) || !s.hook.length || s.hook.length>3 ||
    !s.hook.every(valid) || !(s.introBeats>0))) throw Error('开场梗图需 1–3 张，且片头需启用')
  for(const [index,{live,beats}] of s.segments.entries()){
    if(live===undefined)continue
    const deck=live.transition==='bottomDeck'
    if(deck && (live.motion!=='deck' || live.beats<9+(live.holdBeats??1)))
      throw Error('底部抽牌需要牌面、九拍演出和回场停顿')
    if(!deck && live.transition!==undefined && (live.transition!=='slideLeft' || live.beats<4))
      throw Error('左侧弹入的名场面至少需要四拍')
    if(live.holdBeats!==undefined && (!live.transition || ![1,2].includes(live.holdBeats) || live.beats<3+live.holdBeats))
      throw Error('请为入场和收回预留至少三拍，回场另留一或两拍')
    if(live.downbeat!==undefined && typeof live.downbeat!=='boolean')throw Error('请检查回场重拍设置')
    if(live.motion!==undefined && (!['rain','negative','storm','deck','farewell','dig'].includes(live.motion) || live.frames ||
      !Array.isArray(live.lines) || live.lines.length!==4 || !live.lines.every(t=>typeof t==='string' && t.length<=36)))
      throw Error('请检查第 '+(index+1)+' 段全屏照片与四行字幕')
    if(map || !valid(live) || !Number.isFinite(live.beats) || live.beats<1 || live.beats>32 ||
      (live.leadBeats!==undefined && (!Number.isFinite(live.leadBeats)||live.leadBeats<0||live.leadBeats>beats)) ||
      (live.caption!==undefined && (typeof live.caption!=='string'||live.caption.length>30)) ||
      (live.music!==undefined && (typeof live.music!=='string'||live.music.length>16777300||
        !/^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+/]+=*$/.test(live.music))))
      throw Error('请检查第 '+(index+1)+' 段名场面的图片、拍数、短句和插曲')
  }
}
