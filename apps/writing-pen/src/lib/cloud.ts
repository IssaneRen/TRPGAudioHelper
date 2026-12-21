import { useEffect, useState } from 'react'

const path = '/site-api/api/writing/books'
export type Version = { revision: number; savedAt: string }

export function useAdmin(enabled: boolean) {
  const [admin, setAdmin] = useState('')
  useEffect(() => {
    if (!enabled) return
    let controller: AbortController
    async function check() {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      try {
        const response = await fetch('/site-api/api/account/me', { signal, cache: 'no-store' })
        const user = response.ok && await response.json()
        if (!signal.aborted) setAdmin(user?.role === 'admin' ? user.id : '')
      } catch {
        if (!signal.aborted) setAdmin('')
      }
    }
    check()
    window.addEventListener('focus', check)
    return () => { controller.abort(); window.removeEventListener('focus', check) }
  }, [enabled])
  return admin
}

export async function cloud<T>(admin: string, suffix: string, signal?: AbortSignal, data?: unknown): Promise<T> {
  const response = await fetch(path + suffix, {
    headers: { 'X-Writing-Account': admin, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    method: data ? 'POST' : 'GET', body: JSON.stringify(data), signal, cache: 'no-store',
  })
  if (response.status === 401 || response.status === 403) throw Error('请重新登录管理员账号，再刷新页面。')
  if (response.status === 413) throw Error('作品超过 16 MB，无法保存到服务器。')
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw Error(result.error || '连接服务器失败，请稍后重试。')
  }
  return response.json()
}

export const revisionKey = (admin: string, id: string) => 'writing-pen:cloud:' + admin + ':' + id

export function remember(admin: string, id: string, revision: number) {
  try { localStorage.setItem(revisionKey(admin, id), String(revision)) } catch { /* Cloud copy is safe. */ }
}

export function timestamp(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { hour12: false })
}
