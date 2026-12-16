// One integer clock for editing, playback and the final video track.
export const fps = 30
export const lastFrame = duration => Math.max(0, Math.round(duration * fps) - 1)
export const frameAt = (seconds, duration) => Math.max(0, Math.min(lastFrame(duration), Math.floor(seconds * fps + 1e-6)))

export function pose(keys, frame) {
  // The avatar stays hidden until its first key. Do not tween across a cut.
  let lo = 0, hi = keys.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (keys[mid].frame <= frame) lo = mid + 1
    else hi = mid
  }
  const a = keys[lo - 1], b = keys[lo]
  if (!a?.visible) return null
  if (!b?.visible || a.frame === frame) return a
  const t = (frame - a.frame) / (b.frame - a.frame)
  const mix = field => a[field] + (b[field] - a[field]) * t
  return {frame, visible:true, x:mix('x'), y:mix('y'), size:mix('size')}
}

export function addKey(keys, key) {
  return [...keys.filter(k => k.frame !== key.frame), key].sort((a,b) => a.frame - b.frame)
}

export function paint(ctx, clip, tracks, frame) {
  const {width, height} = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(clip, 0, 0, width, height)
  for (const {keys, image} of tracks) {
    const p = pose(keys, frame)
    if (!p) continue
    const ratio = p.size * Math.min(width,height) / Math.max(image.width,image.height)
    const w = image.width * ratio, h = image.height * ratio
    ctx.drawImage(image, p.x * width - w / 2, p.y * height - h / 2, w, h)
  }
}

export function project(source, tracks) {
  return {format:'theater', version:1, fps, source,
    tracks:tracks.map(({name, src, keys}) => ({name, src, keys}))}
}

export function checkedTracks(data, source) {
  if (data?.format !== 'theater' || data.version !== 1 || data.fps !== fps || !Array.isArray(data.tracks))
    throw Error('需要小剧场导出的标注 JSON')
  if (!data.source || ['width','height','bytes','duration'].some(k => data.source[k] !== source[k]))
    throw Error('素材尺寸、时长或文件大小不符，请先选择标注时使用的原视频')
  const inside = n => Number.isFinite(n) && n >= 0 && n <= 1
  return data.tracks.map(({name, src, keys}, idx) => {
    if (typeof name !== 'string' || name.length > 100 || typeof src !== 'string' ||
        !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(src) || !Array.isArray(keys))
      throw Error('第 ' + (idx + 1) + ' 个角色的头像或标注格式有误')
    return {name, src, keys:keys.map(({frame, x, y, size, visible}, i) => {
      if (!Number.isInteger(frame) || frame < 0 || frame > lastFrame(source.duration) ||
          (i && keys[i-1].frame >= frame) || typeof visible !== 'boolean' ||
          !inside(x) || !inside(y) || !inside(size) || size < .02)
        throw Error('第 ' + (idx + 1) + ' 个角色的关键帧有误')
      return {frame, x, y, size, visible}
    })}
  })
}
