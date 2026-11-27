import { appendFileSync } from 'node:fs'

export const name = 'issane-model-progress'
export const inject = ['llm']

export function apply(ctx) {
  const file = process.env.ISSANE_DSH_PROGRESS
  if (!file) return
  let remaining = 36_000
  function record(frame) {
    try {
      appendFileSync(file, JSON.stringify(frame) + '\n', { mode: 0o600 })
    } catch {
      remaining = 0
    }
  }
  ctx.on('llm/stream', async function* (_options, next) {
    if (remaining > 0) record({ type: 'attempt' })
    for await (const chunk of next()) {
      if ((chunk.type === 'reasoning-delta' || chunk.type === 'text-delta') && chunk.text && remaining > 0) {
        const text = chunk.text.slice(0, remaining)
        remaining -= text.length
        record({ type: chunk.type, text })
      }
      yield chunk
    }
  })
}
