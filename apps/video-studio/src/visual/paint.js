export const sans = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'
export const serif = '"Songti SC", "STSong", "Noto Serif SC", serif'
export const mono = '"SF Mono", Menlo, Consolas, monospace'
export const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n))
export const lerp = (a, b, k) => a + (b - a) * k
export const ease = t => 1 - (1 - clamp(t)) ** 3

export function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

export function line(ctx, x, y, u, v, color, width = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(u, v)
  ctx.stroke()
}

export function text(ctx, value, x, y, width, size, color, weight = 500, font = sans, align = 'left') {
  if (!value) return
  ctx.font = weight + ' ' + size + 'px ' + font
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(value, x, y, width)
}

const wrapped = new WeakMap()

function wrap(ctx, body, width, size) {
  const last = wrapped.get(ctx)
  if (last && last.body === body && last.width === width && last.size === size) return last.lines
  const lines = []
  ctx.font = '500 ' + size + 'px ' + sans
  let row = ''
  for (const ch of body) {
    const punctuation = '、。，！？：；”」）》'.includes(ch)
    if (ch === '\n' || (!punctuation && ctx.measureText(row + ch).width > width)) {
      lines.push(row)
      row = ''
    }
    if (ch !== '\n') row += ch
  }
  if (row) lines.push(row)
  wrapped.set(ctx, {body, width, size, lines})
  return lines
}

// At long lengths, page the body in sync with segment progress instead of losing the ending.
export function paragraph(ctx, body, x, y, width, height, size, color, progress) {
  if (!body) return
  const lines = wrap(ctx, body, width, size)
  const step = size * 1.5
  const rows = Math.max(1, Math.floor(height / step))
  const pages = Math.ceil(lines.length / rows)
  const start = Math.min(pages - 1, Math.floor(progress * pages)) * rows
  lines.slice(start, start + rows).forEach((s, i) => text(ctx, s, x, y + i * step, width, size, color))
}
