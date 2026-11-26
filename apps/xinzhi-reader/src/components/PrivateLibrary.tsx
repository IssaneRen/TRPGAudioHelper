import { useEffect, useState } from 'react'
import { lockCatalog, unlockCatalog } from '@/lib/server-books'
import { refreshShelf } from '@/lib/store'

export function PrivateLibrary() {
  const [status, setStatus] = useState('正在读取服务器书目…')
  useEffect(() => {
    let request: AbortController | undefined
    async function sync() {
      request?.abort()
      const current = new AbortController()
      request = current
      try {
        await unlockCatalog(current.signal)
        if (!current.signal.aborted) setStatus('私人书库已连接')
      } catch (error) {
        if (current.signal.aborted) return
        lockCatalog()
        setStatus(error instanceof Error ? error.message : '私人书库暂不可用')
      }
      if (!current.signal.aborted) refreshShelf()
    }
    void sync()
    const changed = (event: StorageEvent) => { if (event.key === 'ai-session-token' || !event.key) void sync() }
    window.addEventListener('storage', changed)
    window.addEventListener('pageshow', sync)
    return () => {
      request?.abort()
      window.removeEventListener('storage', changed)
      window.removeEventListener('pageshow', sync)
    }
  }, [])
  return <section className="private-library-login" aria-label="私人书库">
    <a href={'/account?next=' + encodeURIComponent(location.pathname + location.search + location.hash)}>本站账号</a>
    <small role="status">{status}</small>
  </section>
}
