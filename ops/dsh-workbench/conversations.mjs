import { chmodSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

export const conversationIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

export function openConversations(path) {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  chmodSync(path, 0o600)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS conversations (
      account TEXT NOT NULL,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      updated INTEGER NOT NULL,
      PRIMARY KEY (account, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS messages (
      seq INTEGER PRIMARY KEY,
      account TEXT NOT NULL,
      chat_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      text TEXT NOT NULL,
      metadata TEXT NOT NULL,
      UNIQUE (account, chat_id, request_id, role),
      FOREIGN KEY (account, chat_id) REFERENCES conversations(account, id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS conversations_recent ON conversations(account, updated DESC);
    CREATE INDEX IF NOT EXISTS messages_by_chat ON messages(account, chat_id, seq);
  `)
  const list = db.prepare('SELECT id, title, updated FROM conversations WHERE account = ? ORDER BY updated DESC, id DESC')
  const get = db.prepare('SELECT id, title, updated FROM conversations WHERE account = ? AND id = ?')
  const insertChat = db.prepare('INSERT INTO conversations VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
  const touch = db.prepare('UPDATE conversations SET updated = ? WHERE account = ? AND id = ?')
  const insert = db.prepare(`
    INSERT INTO messages (account, chat_id, request_id, role, text, metadata) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (account, chat_id, request_id, role) DO UPDATE SET text = excluded.text, metadata = excluded.metadata
  `)
  const select = 'SELECT seq, request_id AS requestId, role, text, metadata FROM messages'
  const transcript = db.prepare(select + ' WHERE account = ? AND chat_id = ? ORDER BY seq')
  const byRequest = db.prepare(select + ' WHERE account = ? AND chat_id = ? AND request_id = ? ORDER BY seq')
  const lastUser = db.prepare("SELECT request_id FROM messages WHERE account = ? AND chat_id = ? AND role = 'user' ORDER BY seq DESC LIMIT 1")
  const past = db.prepare(select + ' WHERE account = ? AND chat_id = ? AND seq < ? ORDER BY seq DESC LIMIT 16')
  const unpack = ({ seq: _, metadata, ...row }) => ({ ...row, ...JSON.parse(metadata) })

  function write(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      fn()
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  return {
    list: account => list.all(account),
    read(account, chat) {
      const head = get.get(account, chat)
      return head ? { ...head, messages: transcript.all(account, chat).map(unpack) } : null
    },
    start(account, chat, request, message, retry) {
      const existing = byRequest.all(account, chat, request)
      const user = existing.find(row => row.role === 'user')
      const assistant = existing.find(row => row.role === 'assistant')
      if (user && user.text !== message) return { conflict: true }
      if (assistant && (!retry || !JSON.parse(assistant.metadata).error)) return { replay: unpack(assistant) }
      if (retry && (!user || lastUser.get(account, chat)?.request_id !== request)) return { conflict: true }
      if (!user) {
        const now = Date.now()
        write(() => {
          const title = [...message.replace(/\s+/gu, ' ')].slice(0, 42).join('')
          insertChat.run(account, chat, title, now)
          insert.run(account, chat, request, 'user', message, '{}')
          touch.run(now, account, chat)
        })
      }
      const seq = byRequest.get(account, chat, request).seq
      const history = past.all(account, chat, seq).filter(row => !JSON.parse(row.metadata).error).reverse()
        .map(({ role, text }) => ({ role, text: text.slice(0, 1000) }))
      return { history, head: get.get(account, chat) }
    },
    complete(account, chat, request, { text, ...metadata }) {
      write(() => {
        insert.run(account, chat, request, 'assistant', text, JSON.stringify(metadata))
        touch.run(Date.now(), account, chat)
      })
      return { head: get.get(account, chat), message: { requestId: request, role: 'assistant', text, ...metadata } }
    },
  }
}
