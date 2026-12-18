'use strict'

const { createServer } = require('node:http')
const { DatabaseSync } = require('node:sqlite')
const { mkdirSync, realpathSync } = require('node:fs')
const { join } = require('node:path')
const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')

const deriveKey = promisify(scrypt)
const host = process.env.CAMPUS_HOST || '127.0.0.1'
const port = Number(process.env.CAMPUS_PORT || 8787)
const dataDirectory = join(__dirname, 'data')
const pageSize = 50
const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const bodyLimit = 8192
const idPattern = /^[a-f0-9]{32}$/
const tokenPattern = /^[a-f0-9]{64}$/
const minDeadline = Date.parse('2000-01-01T00:00:00+08:00')
const maxDeadline = Date.parse('2099-12-31T23:59:00+08:00')
const workspaceId = createHash('sha256').update(realpathSync(__dirname)).digest('hex')

mkdirSync(dataDirectory, { recursive: true })
const db = new DatabaseSync(join(dataDirectory, 'campus-deadline.sqlite'))
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    alias TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    course TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('作业', '考试')),
    due_at INTEGER NOT NULL,
    notes TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
  ) STRICT;
  CREATE INDEX IF NOT EXISTS tasks_by_owner ON tasks(user_id, id);
`)

const queries = {
  findUser: db.prepare('SELECT id, salt, password_hash FROM users WHERE alias = ?'),
  register: db.prepare('INSERT INTO users (alias, salt, password_hash) VALUES (?, ?, ?) ON CONFLICT(alias) DO NOTHING'),
  createSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
  findSession: db.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?'),
  expireSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  list: db.prepare(`
    SELECT id AS _id, title, course, type, due_at AS dueAt, completed
    FROM tasks WHERE user_id = ? AND id > ? ORDER BY id LIMIT ?
  `),
  get: db.prepare(`
    SELECT id AS _id, title, course, type, due_at AS dueAt, notes, completed
    FROM tasks WHERE user_id = ? AND id = ?
  `),
  add: db.prepare(`
    INSERT INTO tasks (id, user_id, title, course, type, due_at, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title, course = excluded.course, type = excluded.type,
      due_at = excluded.due_at, notes = excluded.notes
    WHERE tasks.user_id = excluded.user_id
  `),
  update: db.prepare(`
    UPDATE tasks SET title = ?, course = ?, type = ?, due_at = ?, notes = ?
    WHERE user_id = ? AND id = ?
  `),
  complete: db.prepare('UPDATE tasks SET completed = ? WHERE user_id = ? AND id = ?'),
  delete: db.prepare('DELETE FROM tasks WHERE user_id = ? AND id = ?')
}

function fail(status, code, message) {
  throw Object.assign(new Error(message), { status, code })
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex')
}

async function authenticate(action, { alias, password }) {
  const username = typeof alias === 'string' ? alias.trim().toLowerCase() : ''
  if (!/^[a-z0-9_-]{3,24}$/.test(username) ||
      typeof password !== 'string' || password.length < 8 || password.length > 64) {
    fail(400, 'INVALID_INPUT', '账号须为 3–24 位字母、数字、下划线或连字符，密码须为 8–64 个字符')
  }

  if (action === 'register') {
    const salt = randomBytes(16).toString('hex')
    const hash = (await deriveKey(password, salt, 64)).toString('hex')
    if (!queries.register.run(username, salt, hash).changes) {
      fail(409, 'ALIAS_EXISTS', '此账号已被使用')
    }
    return {}
  }

  const user = queries.findUser.get(username)
  const actual = await deriveKey(password, user?.salt || '00000000000000000000000000000000', 64)
  if (!user || !timingSafeEqual(actual, Buffer.from(user.password_hash, 'hex'))) {
    fail(401, 'BAD_CREDENTIALS', '账号或密码错误')
  }

  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  queries.expireSessions.run(now)
  queries.createSession.run(digest(token), user.id, now + sessionLifetime)
  return { token, alias: username }
}

function currentSession(authorization) {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!tokenPattern.test(token)) fail(401, 'UNAUTHORIZED', '请先登录')
  const hash = digest(token)
  const session = queries.findSession.get(hash, Date.now())
  if (!session) fail(401, 'UNAUTHORIZED', '登录已过期，请重新登录')
  return { userId: session.user_id, hash }
}

function taskValues({ title, course, type, dueAt, notes }) {
  const cleanTitle = typeof title === 'string' ? title.trim() : ''
  const cleanCourse = typeof course === 'string' ? course.trim() : ''
  const cleanNotes = typeof notes === 'string' ? notes.trim() : ''
  if (!cleanTitle || cleanTitle.length > 60 || !cleanCourse || cleanCourse.length > 30 || cleanNotes.length > 300) {
    fail(400, 'INVALID_INPUT', '标题须为 1–60 字，课程须为 1–30 字，备注最多 300 字')
  }
  if (type !== '作业' && type !== '考试') fail(400, 'INVALID_INPUT', '请选择作业或考试')
  if (!Number.isSafeInteger(dueAt) || dueAt < minDeadline || dueAt > maxDeadline || dueAt % 60000 !== 0) {
    fail(400, 'INVALID_INPUT', '请选择有效的截止日期和时间')
  }
  return [cleanTitle, cleanCourse, type, dueAt, cleanNotes]
}

function taskId(id) {
  if (typeof id !== 'string' || !idPattern.test(id)) fail(400, 'INVALID_INPUT', '任务编号无效')
  return id
}

function publicTask(row) {
  return { ...row, completed: Boolean(row.completed) }
}

function requireTask(found) {
  if (!found) fail(404, 'NOT_FOUND', '这条任务不存在或无权操作')
}

function handleAction(action, data, authorization) {
  if (action === 'register' || action === 'login') return authenticate(action, data)
  const { userId, hash } = currentSession(authorization)

  switch (action) {
    case 'logout':
      queries.deleteSession.run(hash)
      return {}
    case 'list': {
      const cursor = data.cursor === undefined || data.cursor === '' ? '' : taskId(data.cursor)
      const rows = queries.list.all(userId, cursor, pageSize + 1)
      const items = rows.slice(0, pageSize).map(publicTask)
      return { items, next: rows.length > pageSize ? items[pageSize - 1]._id : '' }
    }
    case 'get': {
      const task = queries.get.get(userId, taskId(data.id))
      requireTask(task)
      return publicTask(task)
    }
    case 'add': {
      if (typeof data.requestId !== 'string' || !/^[a-z0-9-]{12,80}$/.test(data.requestId)) {
        fail(400, 'INVALID_INPUT', '保存请求无效')
      }
      const id = digest(JSON.stringify([userId, data.requestId])).slice(0, 32)
      queries.add.run(id, userId, ...taskValues(data))
      return { id }
    }
    case 'update':
      requireTask(queries.update.run(...taskValues(data), userId, taskId(data.id)).changes)
      return {}
    case 'setCompleted':
      if (typeof data.completed !== 'boolean') fail(400, 'INVALID_INPUT', '任务状态无效')
      requireTask(queries.complete.run(Number(data.completed), userId, taskId(data.id)).changes)
      return {}
    case 'delete':
      requireTask(queries.delete.run(userId, taskId(data.id)).changes)
      return {}
    default:
      fail(400, 'INVALID_ACTION', '不支持此操作')
  }
}

async function readJson(request) {
  const chunks = []
  let length = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > bodyLimit) {
      request.resume()
      fail(413, 'PAYLOAD_TOO_LARGE', '提交内容过长')
    }
    chunks.push(chunk)
  }
  let payload
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    fail(400, 'INVALID_JSON', '请求格式无效')
  }
  if (!payload || typeof payload !== 'object' || typeof payload.action !== 'string' ||
      !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
    fail(400, 'INVALID_JSON', '请求格式无效')
  }
  return payload
}

function send(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  response.end(JSON.stringify(body))
}

createServer(async (request, response) => {
  try {
    if (request.method === 'GET' && request.url === '/api/health') {
      response.setHeader('X-Campus-Workspace', workspaceId)
      send(response, 200, { ok: true })
      return
    }
    if (request.method !== 'POST' || request.url !== '/api/tasks') {
      fail(404, 'NOT_FOUND', '接口不存在')
    }
    const { action, data } = await readJson(request)
    send(response, 200, { ok: true, data: await handleAction(action, data, request.headers.authorization) })
  } catch (error) {
    if (error.status) {
      send(response, error.status, { ok: false, code: error.code, message: error.message })
    } else {
      console.error('课业日程请求处理失败', error.code || error.name)
      send(response, 500, { ok: false, code: 'SERVER_ERROR', message: '服务暂时无法完成操作，请重试' })
    }
  }
}).listen(port, host, () => {
  console.log(`课业日程后端已启动：http://${host}:${port}`)
})
