// The accounts server: sign-up and sign-in, Messages, FaceTime calls, synced data, game scores and online chess.
// It answers the same requests as the original server, so the apps work without changes.
// Everything is kept in one Durable Object, which has its own small SQLite database.
import { DurableObject } from 'cloudflare:workers'
import { Chess } from './chess.js'
import { Hangout } from './hangout.js'

const CORS = {
  'access-control-allow-origin': '*', // Sign-in is a token in a header, never a cookie, so other sites gain nothing.
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '86400',
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) {
      if (url.pathname === '/') url.pathname = '/index.html'
      return env.ASSETS.fetch(new Request(url, request))
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    return env.ACCOUNTS.get(env.ACCOUNTS.idFromName('main')).fetch(request)
  },
}

const MB = 1048576
const LIMIT = { image: 10 * MB, video: 25 * MB, mediaTotal: 600 * MB, mediaDaily: 100 * MB, json: 2 * MB, sync: 1.5 * MB }
const SESSION_DAYS = 90
const GLOBAL_CHARS = 500
const CHARS = 2000
const PEOPLE_IN_GROUP = 30
const PEOPLE_IN_CALL = 10
const RING_MS = 45000 // how long a call rings
const GONE_MS = 75000 // someone in a call who has not been heard from for this long has left
const EMOJI = ['❤️', '👍', '👎', '😂', '‼️', '❓']

class Fail extends Error {
  constructor(status, message) { super(message); this.status = status }
}
const fail = (status, message) => { throw new Fail(status, message) }
const json = (data, status = 200) => Response.json(data, { status, headers: { ...CORS, 'cache-control': 'no-store' } })
const now = () => Math.floor(Date.now() / 1000)
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const unhex = (text) => Uint8Array.from(text.match(/../g), (h) => parseInt(h, 16))
const random = (n) => crypto.getRandomValues(new Uint8Array(n))
const sha = async (text) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const pick = (letters, n) => Array.from(random(n), (b) => letters[b % letters.length]).join('')

// Workers allow 100,000 PBKDF2 rounds per call, so six calls are chained for 600,000.
async function hashPassword(password, salt) {
  let secret = new TextEncoder().encode(password)
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits'])
    secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256))
  }
  return hex(secret)
}
function same(a, b) {
  let diff = a.length ^ b.length
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// The type comes from the file's own first bytes, not from what the sender says it is.
function sniff(b) {
  const at = (i, text) => [...text].every((c, n) => b[i + n] === c.charCodeAt(0))
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x89 && at(1, 'PNG')) return 'image/png'
  if (at(0, 'GIF8')) return 'image/gif'
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp'
  if (at(4, 'ftypqt')) return 'video/quicktime'
  if (at(4, 'ftyp')) return 'video/mp4'
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm'
  return null
}

export class Accounts extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display TEXT NOT NULL COLLATE NOCASE, salt TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', banned INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS users_display ON users (display);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user INTEGER NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user);
      CREATE TABLE IF NOT EXISTS convs (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', pair TEXT UNIQUE, rev INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS members (conv INTEGER NOT NULL, user INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, cleared INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (conv, user)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS members_user ON members (user);
      CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, conv INTEGER NOT NULL, sender INTEGER NOT NULL, kind TEXT NOT NULL,
        body TEXT NOT NULL, sent INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, media INTEGER, reactions TEXT NOT NULL DEFAULT '[]');
      CREATE INDEX IF NOT EXISTS messages_conv ON messages (conv, id);
      CREATE TABLE IF NOT EXISTS media (id INTEGER PRIMARY KEY AUTOINCREMENT, conv INTEGER NOT NULL, user INTEGER NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chunks (media INTEGER NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (media, n));
      CREATE TABLE IF NOT EXISTS sync (user INTEGER NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (user, key));
      CREATE TABLE IF NOT EXISTS facts (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS scores (game TEXT NOT NULL, user INTEGER NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, user)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS scores_top ON scores (game, score DESC, at);
      CREATE TABLE IF NOT EXISTS games (code TEXT PRIMARY KEY, data TEXT NOT NULL, touched INTEGER NOT NULL) WITHOUT ROWID;
    `)
    // The first account made is the owner. To choose someone else, put their username in OWNER in wrangler.jsonc.
    if (env.OWNER && this.row('SELECT id FROM users WHERE username = ?', env.OWNER)) {
      this.sql.exec("UPDATE users SET role = '' WHERE role = 'owner' AND username <> ?", env.OWNER)
      this.sql.exec("UPDATE users SET role = 'owner' WHERE username = ?", env.OWNER)
    }
    this.sessions = new Map() // token hash -> { user, expires }, to save reading the database on every poll
    this.lists = new Map() // user id -> { change, convs }
    this.change = 0
    this.hits = new Map()
    // Calls last minutes and only pass connection details between browsers, so they are never written down.
    this.rooms = new Map()
    this.ringers = new Map()
    this.lastRoom = 0
    this.games = new Map()
    this.watchers = new Map()
    this.hangout = new Hangout(this, ctx)
  }

  webSocketMessage(ws, message) { return this.hangout.message(ws, message) }
  webSocketClose(ws) { this.hangout.closed(ws) }
  webSocketError(ws) { this.hangout.closed(ws) }

  all(query, ...values) { return this.sql.exec(query, ...values).toArray() }
  row(query, ...values) { return this.all(query, ...values)[0] ?? null }

  // At most `max` tries per `seconds` for each key.
  limit(key, max, seconds, message = 'Too many tries. Wait a bit and try again.') {
    const t = Date.now()
    if (this.hits.size > 5000) for (const [k, h] of this.hits) if (h.until < t) this.hits.delete(k)
    let hit = this.hits.get(key)
    if (!hit || hit.until < t) this.hits.set(key, (hit = { n: 0, until: t + seconds * 1000 }))
    if (++hit.n > max) fail(429, message)
  }

  async fetch(request) {
    try {
      const url = new URL(request.url)
      const [area, ...path] = url.pathname.slice(5).split('/').map(decodeURIComponent)
     const c = { request, url, path, method: request.method, ip: request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? request.headers.get('cf-connecting-ip') ?? 'local' }
      c.at = (method, ...want) => method === c.method && want.length === path.length && want.every((w, i) => (w === '#' ? /^\d{1,15}$/.test(path[i]) : w === '*' || w === path[i]))
      c.body = async () => {
        const text = await this.text(request)
        try { const v = JSON.parse(text || '{}'); if (v && typeof v === 'object') return v } catch {}
        return fail(400, 'That request was not understood.')
      }
      const areas = { account: this.account, messages: this.messages, sync: this.sync, stats: this.stats, room: this.room, chess: this.chess, scores: this.scores, hangout: this.hangout.request.bind(this.hangout) }
      const handler = Object.hasOwn(areas, area) ? areas[area] : null
      const answer = handler ? await handler.call(this, c) : null
      if (answer == null) fail(404, 'Not found.')
      return answer instanceof Response ? answer : json(answer)
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status)
      if (e instanceof URIError) return json({ error: 'That address is not valid.' }, 400)
      console.error(e)
      return json({ error: 'Something went wrong on the server.' }, 500)
    }
  }

  async text(request) {
    if (Number(request.headers.get('content-length')) > LIMIT.json) fail(413, 'That is too large.')
    if (!request.body) return ''
    const parts = []
    let size = 0
    for await (const part of request.body) {
      size += part.byteLength
      if (size > LIMIT.json) fail(413, 'That is too large.')
      parts.push(part)
    }
    return new Blob(parts).text()
  }

  // ---- Accounts ----

  person(u) { return { id: u.id, username: u.username, display: u.display } }

  token(c) { return /^Bearer ([0-9a-f]{64})$/.exec(c.request.headers.get('authorization') ?? '')?.[1] ?? null }

  // The person a sign-in belongs to, or null.
  async whose(token) {
    const r = this.row('SELECT u.*, s.expires FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ?', await sha(token))
    return r && !r.banned && r.expires >= now() ? r : null
  }
  forget() { this.sessions.clear() }

  async me(c) {
    const token = this.token(c)
    if (!token) fail(401, 'Sign in first.')
    const hash = await sha(token)
    let s = this.sessions.get(hash)
    if (!s) {
      const r = this.row('SELECT u.*, s.expires FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ?', hash)
      if (!r || r.banned) fail(401, 'You have been signed out. Sign in again.')
      if (this.sessions.size > 2000) this.sessions.clear()
      this.sessions.set(hash, (s = { user: r, expires: r.expires }))
    }
    if (s.expires < now()) {
      this.sessions.delete(hash)
      this.sql.exec('DELETE FROM sessions WHERE hash = ?', hash)
      fail(401, 'You have been signed out. Sign in again.')
    }
    return s.user
  }

  signOutEverywhere(user, reason = 'You have been signed out. Sign in again.') {
    this.hangout.drop(user, reason)
    this.sql.exec('DELETE FROM sessions WHERE user = ?', user)
    this.sessions.clear()
  }

  async startSession(user) {
    const token = hex(random(32))
    this.sql.exec('DELETE FROM sessions WHERE user = ? AND expires < ?', user.id, now())
    this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?)', await sha(token), user.id, now() + SESSION_DAYS * 86400)
    return { token, user: this.person(user) }
  }

  async account(c) {
    if (c.at('GET', 'me')) return { user: this.person(await this.me(c)) }
    if (c.at('POST', 'logout')) {
      const token = this.token(c)
      if (token) {
        const hash = await sha(token)
        this.sessions.delete(hash)
        this.sql.exec('DELETE FROM sessions WHERE hash = ?', hash)
      }
      return { ok: true }
    }
    if (c.at('POST', 'signup')) {
      const b = await c.body()
      const username = str(b.username, 100)
      const password = typeof b.password === 'string' ? b.password : ''
      if (!/^[A-Za-z0-9_.]{3,20}$/.test(username)) fail(400, 'Usernames are 3 to 20 letters, numbers, dots or underscores.')
      if (password.length < 8 || password.length > 128) fail(400, 'Passwords are 8 to 128 characters.')
      // A whole school can share one address, so this is generous.
      this.limit('signup:' + c.ip, 40, 3600, 'Too many new accounts from this network. Try again later.')
      const taken = () => this.row('SELECT id FROM users WHERE username = ?', username) && fail(409, 'That username is taken.')
      taken()
      const salt = random(16)
      const hash = await hashPassword(password, salt)
      taken() // someone may have taken it while the password was being hashed
      // The first person to sign up owns the site.
      const role = this.row('SELECT id FROM users LIMIT 1') ? '' : 'owner'
      const user = this.row('INSERT INTO users (username, display, salt, hash, role, created) VALUES (?, ?, ?, ?, ?, ?) RETURNING *', username, str(b.display, 40) || username, hex(salt), hash, role, now())
      return this.startSession(user)
    }
    if (c.at('POST', 'login')) {
      const b = await c.body()
      const username = str(b.username, 100)
      const password = typeof b.password === 'string' ? b.password.slice(0, 200) : ''
      const name = username.toLowerCase()
      this.limit('login:' + c.ip, 200, 900)
      this.limit('login:' + c.ip + ':' + name, 10, 900)
      this.limit('login::' + name, 60, 900)
      const user = this.row('SELECT * FROM users WHERE username = ?', username)
      // The same work is done for a name that does not exist, so the time taken does not give it away.
      const hash = await hashPassword(password, user ? unhex(user.salt) : new Uint8Array(16))
      if (!user || !same(hash, user.hash)) fail(400, 'Wrong username or password.')
      if (user.banned) fail(403, 'This account has been banned.')
      this.hits.delete('login:' + c.ip + ':' + name)
      return this.startSession(user)
    }
    return null
  }

  // ---- Synced data: Music library, chess history and progress ----

  async sync(c) {
    const me = await this.me(c)
    const key = c.path[0] ?? ''
    if (c.path.length !== 1 || !/^[a-z0-9_.:-]{1,40}$/i.test(key)) return null
    if (c.method === 'GET') {
      const r = this.row('SELECT value FROM sync WHERE user = ? AND key = ?', me.id, key)
      return { value: r ? JSON.parse(r.value) : null }
    }
    if (c.method === 'POST') {
      this.limit('sync:' + me.id, 120, 60)
      const value = JSON.stringify((await c.body()).value ?? null)
      if (new TextEncoder().encode(value).length > LIMIT.sync) fail(413, 'That is too much to save.')
      const others = this.row('SELECT COUNT(*) AS n FROM sync WHERE user = ? AND key <> ?', me.id, key).n
      if (others >= 20) fail(400, 'Too many saved items.')
      this.sql.exec('INSERT OR REPLACE INTO sync VALUES (?, ?, ?)', me.id, key, value)
      return { ok: true }
    }
    return null
  }

  // ---- Leaderboards: each person's best score ----
  // Games run in the browser, so a score can be faked. The top possible score is the only check.

  async scores(c) {
    const TOP = { snake: 397 } // a 20 by 20 board, less the 3 squares the snake starts with
    const game = c.path[0] ?? ''
    if (c.path.length !== 1 || !Object.hasOwn(TOP, game)) return null
    const me = await this.me(c)
    if (c.method === 'POST') {
      this.limit('score:' + me.id, 30, 60)
      const score = (await c.body()).score
      if (!Number.isInteger(score) || score < 1 || score > TOP[game]) fail(400, 'That score is not valid.')
      this.sql.exec('INSERT INTO scores VALUES (?1, ?2, ?3, ?4) ON CONFLICT (game, user) DO UPDATE SET score = ?3, at = ?4 WHERE ?3 > score', game, me.id, score, now())
    } else if (c.method !== 'GET') return null
    const top = this.all('SELECT u.display, u.username, s.score, s.user = ? AS me FROM scores s JOIN users u ON u.id = s.user WHERE s.game = ? AND u.banned = 0 ORDER BY s.score DESC, s.at LIMIT 10', me.id, game)
    return { top: top.map((r) => ({ ...r, me: !!r.me })), best: this.row('SELECT score FROM scores WHERE game = ? AND user = ?', game, me.id)?.score ?? 0 }
  }

  // The Movies app reports what people watch. That is not needed for anything, so it is not kept.
  async stats(c) { return c.at('POST', 'watch') ? { ok: true } : null }

  // ---- Messages ----

  bump(conv) {
    this.change++
    this.sql.exec('UPDATE convs SET rev = rev + 1 WHERE id = ?', conv)
  }

  note(conv, sender, body) {
    this.sql.exec("INSERT INTO messages (conv, sender, kind, body, sent) VALUES (?, ?, 'sys', ?, ?)", conv, sender, body, now())
    this.bump(conv)
  }

  globalId() {
    const r = this.row("SELECT id FROM convs WHERE pair = 'global'") ?? this.row("INSERT INTO convs (kind, name, pair) VALUES ('global', 'Global Chat', 'global') RETURNING id")
    return r.id
  }

  // The conversation, if this person is in it.
  conv(id, me) {
    const r = this.row('SELECT c.*, m.read, m.cleared FROM convs c JOIN members m ON m.conv = c.id AND m.user = ? WHERE c.id = ?', me.id, Number(id))
    return r ?? fail(404, 'That conversation is gone.')
  }

  people(conv) {
    return this.all('SELECT u.id, u.username, u.display, m.read FROM members m JOIN users u ON u.id = m.user WHERE m.conv = ? ORDER BY u.id LIMIT 100', conv)
  }

  find(names, me, max) {
    if (!Array.isArray(names)) fail(400, 'Choose someone first.')
    const found = new Map()
    for (const name of names.slice(0, max + 1)) {
      const u = this.row('SELECT * FROM users WHERE username = ? AND banned = 0', str(name, 100)) ?? fail(404, 'No one found with the username ' + str(name, 20) + '.')
      if (u.id !== me.id) found.set(u.id, u)
    }
    if (!found.size) fail(400, 'Choose someone else.')
    return [...found.values()]
  }

  list(me) {
    const cached = this.lists.get(me.id)
    if (cached?.change === this.change) return cached.convs
    const out = []
    for (const c of this.all('SELECT c.id, c.kind, c.name, m.read, m.cleared FROM members m JOIN convs c ON c.id = m.conv WHERE m.user = ?', me.id)) {
      const last = this.row('SELECT * FROM messages WHERE conv = ? AND id > ? ORDER BY id DESC LIMIT 1', c.id, c.cleared)
      if (!last) continue
      const text = last.body || (last.media ? (this.row('SELECT mime FROM media WHERE id = ?', last.media)?.mime.startsWith('video/') ? 'Video' : 'Photo') : '')
      const unread = this.row("SELECT COUNT(*) AS n FROM (SELECT 1 FROM messages WHERE conv = ? AND id > ? AND sender <> ? AND kind = 'msg' AND deleted = 0 LIMIT 99)", c.id, Math.max(c.read, c.cleared), me.id).n
      const members = c.kind === 'global' ? this.all('SELECT id, username, display FROM users WHERE id = ?', last.sender) : this.people(c.id).map(this.person)
      out.push({ id: c.id, kind: c.kind, name: c.name, members, unread, last: { id: last.id, sender: last.sender, kind: last.kind, text: last.deleted ? '' : text, sent: last.sent, deleted: !!last.deleted } })
    }
    out.sort((a, b) => b.last.id - a.last.id)
    if (this.lists.size > 1000) this.lists.clear()
    this.lists.set(me.id, { change: this.change, convs: out })
    return out
  }

  view(id, me, rev) {
    const conv = this.conv(id, me)
    if (rev && rev === conv.rev) return { unchanged: true, rev }
    const global = conv.kind === 'global'
    const rows = this.all('SELECT m.*, f.mime, f.size, f.name AS file FROM messages m LEFT JOIN media f ON f.id = m.media WHERE m.conv = ? AND m.id > ? ORDER BY m.id DESC LIMIT 200', conv.id, conv.cleared).reverse()
    const top = rows.at(-1)?.id ?? 0
    if (top > conv.read) {
      this.sql.exec('UPDATE members SET read = ? WHERE conv = ? AND user = ?', top, conv.id, me.id)
      this.lists.delete(me.id)
      // Only one-to-one chats show "Read", so only those need the other person told.
      if (conv.kind === 'dm') { this.bump(conv.id); conv.rev++ }
    }
    const messages = rows.map((m) => ({
      id: m.id, sender: m.sender, kind: m.kind, body: m.deleted ? '' : m.body, sent: m.sent, deleted: !!m.deleted,
      media: m.media && !m.deleted ? { id: m.media, mime: m.mime ?? 'image/jpeg', size: m.size ?? 0, name: m.file ?? 'Photo' } : null,
      reactions: m.deleted ? [] : JSON.parse(m.reactions),
    }))
    let members
    if (global) {
      const ids = new Set([me.id])
      for (const m of messages) { ids.add(m.sender); for (const r of m.reactions) for (const u of r.users) ids.add(u) }
      members = this.all('SELECT id, username, display, 0 AS read FROM users WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify([...ids]))
    } else members = this.people(conv.id)
    const announcement = global ? this.row("SELECT value FROM facts WHERE key = 'announcement'") : null
    return {
      rev: conv.rev, conv: { id: conv.id, kind: conv.kind, name: conv.name }, members, messages,
      admin: global && !!me.role, owner: global && me.role === 'owner', announcement: announcement ? JSON.parse(announcement.value) : null,
    }
  }

  async messages(c) {
    const me = await this.me(c)
    if (c.at('GET', 'convs')) return { convs: this.list(me) }
    if (c.at('GET', 'users')) {
      this.limit('find:' + me.id, 60, 60)
      const q = str(c.url.searchParams.get('q'), 40).replace(/^@/, '')
      if (q.length < 2) return { users: [] }
      const like = q.replace(/[\\%_]/g, '\\$&') + '%'
      return { users: this.all("SELECT id, username, display FROM users WHERE (username LIKE ?1 ESCAPE '\\' OR display LIKE ?1 ESCAPE '\\') AND id <> ?2 AND banned = 0 ORDER BY username LIMIT 20", like, me.id) }
    }
    if (c.at('POST', 'global')) {
      const id = this.globalId()
      if (this.sql.exec('INSERT OR IGNORE INTO members (conv, user) VALUES (?, ?)', id, me.id).rowsWritten) this.lists.delete(me.id)
      return { id }
    }
    if (c.at('POST', 'dm')) {
      const [other] = this.find([(await c.body()).username], me, 1)
      const pair = [me.id, other.id].sort((a, b) => a - b).join(':')
      const old = this.row('SELECT id FROM convs WHERE pair = ?', pair)
      if (old) return { id: old.id }
      this.limit('start:' + me.id, 30, 3600)
      return this.ctx.storage.transactionSync(() => {
        const { id } = this.row("INSERT INTO convs (kind, pair) VALUES ('dm', ?) RETURNING id", pair)
        for (const u of [me, other]) this.sql.exec('INSERT INTO members (conv, user) VALUES (?, ?)', id, u.id)
        return { id }
      })
    }
    if (c.at('POST', 'groups')) {
      const b = await c.body()
      const others = this.find(b.members, me, PEOPLE_IN_GROUP - 1)
      if (others.length >= PEOPLE_IN_GROUP) fail(400, 'Groups can have up to ' + PEOPLE_IN_GROUP + ' people.')
      this.limit('start:' + me.id, 30, 3600)
      const name = str(b.name, 40) || [me, ...others].slice(0, 3).map((u) => u.display.split(/\s+/)[0]).join(', ').slice(0, 40)
      return this.ctx.storage.transactionSync(() => {
        const { id } = this.row("INSERT INTO convs (kind, name) VALUES ('group', ?) RETURNING id", name)
        for (const u of [me, ...others]) this.sql.exec('INSERT INTO members (conv, user) VALUES (?, ?)', id, u.id)
        this.note(id, me.id, me.display + ' created the group')
        return { id }
      })
    }
    if (c.at('GET', 'conv', '#')) return this.view(c.path[1], me, Number(c.url.searchParams.get('rev')))
    if (c.at('GET', 'media', '#')) return this.sendMedia(Number(c.path[1]), me)
    if (c.at('POST', 'conv', '#', '*')) {
      const action = c.path[2]
      if (action === 'media') return this.takeMedia(c, me)
      const b = await c.body()
      const conv = this.conv(c.path[1], me)
      if (action === 'send') return this.send(conv, me, b)
      if (action === 'clear') {
        const top = this.row('SELECT MAX(id) AS id FROM messages WHERE conv = ?', conv.id).id ?? 0
        this.sql.exec('UPDATE members SET cleared = ?, read = ? WHERE conv = ? AND user = ?', top, top, conv.id, me.id)
        this.lists.delete(me.id)
        return { ok: true }
      }
      if (conv.kind !== 'group') fail(400, 'That only works in groups.')
      if (action === 'rename') {
        const name = str(b.name, 40) || fail(400, 'Type a name first.')
        this.limit('group:' + me.id, 30, 600)
        this.sql.exec('UPDATE convs SET name = ? WHERE id = ?', name, conv.id)
        this.note(conv.id, me.id, me.display + ' named the group “' + name + '”')
        return { ok: true }
      }
      if (action === 'add') {
        this.limit('group:' + me.id, 30, 600)
        const inside = new Set(this.people(conv.id).map((u) => u.id))
        const added = this.find(b.usernames, me, PEOPLE_IN_GROUP).filter((u) => !inside.has(u.id))
        if (inside.size + added.length > PEOPLE_IN_GROUP) fail(400, 'Groups can have up to ' + PEOPLE_IN_GROUP + ' people.')
        // People who join later see what is said from now on, not what was said before.
        const top = this.row('SELECT MAX(id) AS id FROM messages WHERE conv = ?', conv.id).id ?? 0
        for (const u of added) this.sql.exec('INSERT INTO members (conv, user, read, cleared) VALUES (?, ?, ?, ?)', conv.id, u.id, top, top)
        if (added.length) this.note(conv.id, me.id, me.display + ' added ' + added.map((u) => u.display).join(', '))
        return { ok: true }
      }
      if (action === 'leave') {
        this.sql.exec('DELETE FROM members WHERE conv = ? AND user = ?', conv.id, me.id)
        this.note(conv.id, me.id, me.display + ' left the group')
        if (!this.row('SELECT 1 FROM members WHERE conv = ? LIMIT 1', conv.id)) this.dropConv(conv.id)
        return { ok: true }
      }
      return null
    }
    if (c.at('POST', 'msg', '#', '*')) {
      const m = this.row('SELECT * FROM messages WHERE id = ?', Number(c.path[1])) ?? fail(404, 'That message is gone.')
      const conv = this.conv(m.conv, me)
      if (m.kind !== 'msg' || m.id <= conv.cleared) fail(404, 'That message is gone.')
      if (c.path[2] === 'delete') {
        if (m.sender !== me.id && !(conv.kind === 'global' && me.role)) fail(403, 'You can only unsend your own messages.')
        this.sql.exec("UPDATE messages SET deleted = 1, body = '', media = NULL, reactions = '[]' WHERE id = ?", m.id)
        if (m.media) this.dropMedia(m.media)
        this.bump(conv.id)
        return { ok: true }
      }
      if (c.path[2] === 'react') {
        const { emoji } = await c.body()
        if (!EMOJI.includes(emoji) || m.deleted) fail(400, 'That reaction can’t be used.')
        this.limit('react:' + me.id, 60, 60)
        // Read again: another reaction may have arrived while this one was being received.
        const list = JSON.parse(this.row('SELECT reactions FROM messages WHERE id = ?', m.id).reactions)
        const had = list.find((r) => r.users.includes(me.id))?.emoji
        const next = list.map((r) => ({ ...r, users: r.users.filter((u) => u !== me.id) })).filter((r) => r.users.length)
        if (had !== emoji) {
          const r = next.find((r) => r.emoji === emoji)
          if (r) r.users.push(me.id)
          else next.push({ emoji, users: [me.id] })
        }
        this.sql.exec('UPDATE messages SET reactions = ? WHERE id = ? AND deleted = 0', JSON.stringify(next), m.id)
        this.bump(conv.id)
        return { ok: true }
      }
    }
    return null
  }

  add(conv, me, body, media = null) {
    const { id } = this.row("INSERT INTO messages (conv, sender, kind, body, sent, media) VALUES (?, ?, 'msg', ?, ?, ?) RETURNING id", conv.id, me.id, body, now(), media)
    this.sql.exec('UPDATE members SET read = ? WHERE conv = ? AND user = ?', id, conv.id, me.id)
    this.bump(conv.id)
    return id
  }

  async send(conv, me, b) {
    const body = typeof b.body === 'string' ? b.body.trim() : ''
    if (!body) fail(400, 'Type a message first.')
    const max = conv.kind === 'global' ? GLOBAL_CHARS : CHARS
    if (body.length > max) fail(400, 'Messages can be up to ' + max + ' characters.')
    if (conv.kind === 'global' && me.role === 'owner' && body.startsWith('!')) return { notice: await this.command(conv, me, body) }
    this.limit('send:' + me.id, 20, 20, 'You’re sending messages too fast.')
    return { id: this.add(conv, me, body) }
  }

  // What the owner can type in Global Chat. Commands are never posted.
  async command(conv, me, body) {
    const [, name, rest] = /^!(\S*)\s*([\s\S]*)$/.exec(body)
    if (name === 'announce') {
      if (rest) this.sql.exec("INSERT OR REPLACE INTO facts VALUES ('announcement', ?)", JSON.stringify({ by: me.display, body: rest }))
      else this.sql.exec("DELETE FROM facts WHERE key = 'announcement'")
      this.bump(conv.id)
      return rest ? 'Announcement posted.' : 'Announcement removed.'
    }
    if (['ban', 'unban', 'mod', 'unmod', 'reset'].includes(name)) {
      const u = this.row('SELECT * FROM users WHERE username = ?', rest.trim().replace(/^@/, ''))
      if (!u) return 'No one has that username.'
      if (u.id === me.id) return 'You can’t do that to your own account.'
      if (name === 'ban' || name === 'unban') {
        this.sql.exec('UPDATE users SET banned = ? WHERE id = ?', name === 'ban' ? 1 : 0, u.id)
        if (name === 'ban') this.signOutEverywhere(u.id)
        return u.username + (name === 'ban' ? ' is banned and signed out.' : ' can sign in again.')
      }
      if (name === 'reset') {
        const password = pick('abcdefghjkmnpqrstuvwxyz23456789', 12)
        const salt = random(16)
        const hash = await hashPassword(password, salt)
        this.sql.exec('UPDATE users SET salt = ?, hash = ? WHERE id = ?', hex(salt), hash, u.id)
        this.signOutEverywhere(u.id)
        return 'New password for ' + u.username + ': ' + password
      }
      this.sql.exec('UPDATE users SET role = ? WHERE id = ?', name === 'mod' ? 'mod' : '', u.id)
      this.sessions.clear()
      this.bump(conv.id)
      return u.username + (name === 'mod' ? ' can now remove messages here.' : ' is no longer a moderator.')
    }
    return '!announce text (or nothing, to remove it) · !ban name · !unban name · !mod name · !unmod name · !reset name (gives them a new password)'
  }

  dropMedia(id) {
    this.sql.exec('DELETE FROM chunks WHERE media = ?', id)
    this.sql.exec('DELETE FROM media WHERE id = ?', id)
  }

  dropConv(id) {
    for (const f of this.all('SELECT id FROM media WHERE conv = ?', id)) this.dropMedia(f.id)
    this.sql.exec('DELETE FROM messages WHERE conv = ?', id)
    this.sql.exec('DELETE FROM convs WHERE id = ?', id)
  }

  async takeMedia(c, me) {
    const conv = this.conv(c.path[1], me)
    if (conv.kind === 'global') fail(400, 'Photos and videos can’t be sent in Global Chat.')
    this.limit('media:' + me.id, 20, 300, 'You’re sending files too fast.')
    const declared = Number(c.request.headers.get('content-length'))
    if (declared > LIMIT.video) fail(413, 'Videos can be up to 25 MB.')
    const day = this.row('SELECT COALESCE(SUM(size), 0) AS n FROM media WHERE user = ? AND created > ?', me.id, now() - 86400).n
    if (day + (declared || 0) > LIMIT.mediaDaily) fail(429, 'You’ve sent a lot today. Try again tomorrow.')
    const name = str(c.url.searchParams.get('name'), 100) || 'File'
    const caption = str(c.url.searchParams.get('caption'), CHARS)
    // The free plan holds 1 GB, so the oldest files make room for new ones.
    const total = this.row('SELECT COALESCE(SUM(size), 0) AS n FROM media').n
    let extra = total + (declared || LIMIT.video) - LIMIT.mediaTotal
    if (extra > 0) for (const f of this.all('SELECT id, size FROM media ORDER BY id LIMIT 200')) { if (extra <= 0) break; this.dropMedia(f.id); extra -= f.size }

    const { id } = this.row("INSERT INTO media (conv, user, mime, size, name, created) VALUES (?, ?, '', 0, ?, ?) RETURNING id", conv.id, me.id, name, now())
    try {
      // Written a piece at a time so a 25 MB video never sits in memory whole.
      const piece = new Uint8Array(MB)
      let filled = 0, size = 0, n = 0, mime = null
      const flush = () => {
        if (!filled) return
        if (n === 0) mime = sniff(piece) ?? fail(415, 'Only photos (JPEG, PNG, GIF, WebP) and videos (MP4, MOV, WebM) can be sent.')
        this.sql.exec('INSERT INTO chunks VALUES (?, ?, ?)', id, n++, piece.slice(0, filled))
        filled = 0
      }
      for await (let part of c.request.body ?? []) {
        size += part.byteLength
        if (size > LIMIT.video) fail(413, 'Videos can be up to 25 MB.')
        while (part.byteLength) {
          const take = Math.min(part.byteLength, MB - filled)
          piece.set(part.subarray(0, take), filled)
          filled += take
          part = part.subarray(take)
          if (filled === MB) flush()
        }
      }
      flush()
      if (!size) fail(400, 'That file is empty.')
      if (mime.startsWith('image/') && size > LIMIT.image) fail(413, 'Photos can be up to 10 MB.')
      this.conv(conv.id, me) // still in the conversation
      this.sql.exec('UPDATE media SET mime = ?, size = ? WHERE id = ?', mime, size, id)
      return { id: this.add(conv, me, caption, id) }
    } catch (e) {
      this.dropMedia(id)
      throw e
    }
  }

  sendMedia(id, me) {
    const f = this.row('SELECT * FROM media WHERE id = ? AND size > 0', id) ?? fail(404, 'That file is gone.')
    const conv = this.conv(f.conv, me)
    const m = this.row('SELECT id FROM messages WHERE conv = ? AND media = ?', f.conv, id)
    if (!m || m.id <= conv.cleared) fail(404, 'That file is gone.')
    let n = 0
    const body = new ReadableStream({
      pull: (ctl) => {
        const piece = this.row('SELECT data FROM chunks WHERE media = ? AND n = ?', id, n++)
        if (piece) ctl.enqueue(new Uint8Array(piece.data))
        else ctl.close()
      },
    })
    return new Response(body, { headers: { ...CORS, 'content-type': f.mime, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, no-store' } })
  }

  // ---- FaceTime ----

  tidyRooms() {
    const t = Date.now()
    for (const r of this.rooms.values()) {
      for (const m of r.members.values()) {
        if (m.state === 'ringing' && t - m.rang > RING_MS) m.state = 'missed'
        if (m.state === 'joined' && t - m.seen > GONE_MS) m.state = 'left'
      }
      if (![...r.members.values()].some((m) => m.state === 'joined')) r.ended ??= t
      if (r.ended && t - r.ended > 60000) this.rooms.delete(r.id)
    }
  }

  ringingFor(user) {
    this.tidyRooms()
    for (const r of this.rooms.values()) if (!r.ended && r.members.get(user)?.state === 'ringing') return { id: r.id, caller: r.caller, video: r.video, count: r.members.size }
    return null
  }

  ring(room, users) {
    for (const u of users) {
      room.members.set(u.id, { ...this.person(u), state: 'ringing', joinedAt: 0, rang: Date.now(), seen: 0 })
      for (const wake of this.ringers.get(u.id) ?? []) wake()
    }
  }

  async room(c) {
    const me = await this.me(c)
    if (c.at('GET', 'ring')) {
      const wait = Math.min(25, Math.max(0, Number(c.url.searchParams.get('wait')) || 0))
      let room = this.ringingFor(me.id)
      if (!room && wait) {
        await this.hold(this.ringers, me.id, wait)
        room = this.ringingFor(me.id)
      }
      return { room }
    }
    if (c.at('POST', 'start')) {
      const b = await c.body()
      const others = this.find(b.usernames, me, PEOPLE_IN_CALL - 1)
      if (others.length >= PEOPLE_IN_CALL) fail(400, 'Calls can have up to ' + PEOPLE_IN_CALL + ' people.')
      this.limit('call:' + me.id, 15, 300, 'Too many calls. Wait a bit and try again.')
      this.tidyRooms()
      const t = Date.now()
      const id = (this.lastRoom = Math.max(t, this.lastRoom + 1))
      const room = { id, caller: { username: me.username, display: me.display }, video: !!b.video, members: new Map(), signals: [], next: 1, ended: null }
      room.members.set(me.id, { ...this.person(me), state: 'joined', joinedAt: t, seen: t })
      this.rooms.set(id, room)
      this.ring(room, others)
      return { id }
    }
    if (!/^\d{1,15}$/.test(c.path[0] ?? '')) return null
    this.tidyRooms()
    const room = this.rooms.get(Number(c.path[0]))
    const mine = room?.members.get(me.id) ?? fail(404, 'That call has ended.')
    if (c.at('GET', '#')) {
      mine.seen = Date.now()
      const after = Number(c.url.searchParams.get('after')) || 0
      room.signals = room.signals.filter((s) => s.to !== me.id || s.id > after)
      const joined = mine.state === 'joined'
      return {
        status: room.ended ? 'ended' : 'active',
        members: [...room.members.values()].map(({ id, username, display, state, joinedAt }) => ({ id, username, display, state, joinedAt })),
        signals: joined ? room.signals.filter((s) => s.to === me.id).map(({ id, from, kind, payload }) => ({ id, from, kind, payload })) : [],
      }
    }
    if (c.at('POST', '#', 'join')) {
      if (room.ended) fail(410, 'That call has ended.')
      const t = Date.now()
      const latest = Math.max(...[...room.members.values()].map((m) => m.joinedAt))
      Object.assign(mine, { state: 'joined', joinedAt: Math.max(t, latest + 1), seen: t })
      room.signals = room.signals.filter((s) => s.to !== me.id)
      return { joinedAt: mine.joinedAt }
    }
    if (c.at('POST', '#', 'decline')) { if (mine.state === 'ringing') mine.state = 'declined'; return { ok: true } }
    if (c.at('POST', '#', 'leave')) { if (mine.state === 'joined') mine.state = 'left'; this.tidyRooms(); return { ok: true } }
    if (c.at('POST', '#', 'invite')) {
      if (mine.state !== 'joined') fail(403, 'You’re not in that call.')
      this.limit('call:' + me.id, 15, 300, 'Too many calls. Wait a bit and try again.')
      const others = this.find((await c.body()).usernames, me, PEOPLE_IN_CALL).filter((u) => !['joined', 'ringing'].includes(room.members.get(u.id)?.state))
      const active = [...room.members.values()].filter((m) => ['joined', 'ringing'].includes(m.state)).length
      if (active + others.length > PEOPLE_IN_CALL) fail(400, 'Calls can have up to ' + PEOPLE_IN_CALL + ' people.')
      this.ring(room, others)
      return { ok: true }
    }
    if (c.at('POST', '#', 'signal')) {
      const b = await c.body()
      if (mine.state !== 'joined' || room.members.get(b.to)?.state !== 'joined') fail(409, 'They’re not in the call.')
      if (!Array.isArray(b.items) || b.items.length > 100) fail(400, 'That request was not understood.')
      for (const { kind, payload } of b.items) {
        if (!['offer', 'answer', 'candidate'].includes(kind) || JSON.stringify(payload ?? null).length > 200000) fail(400, 'That request was not understood.')
        if (room.signals.length >= 2000) fail(429, 'Too many connection messages.')
        room.signals.push({ id: room.next++, from: me.id, to: b.to, kind, payload })
      }
      return { ok: true }
    }
    return null
  }

  // Waits until something happens for this key, or the time is up.
  hold(map, key, seconds) {
    return new Promise((done) => {
      const set = map.get(key) ?? map.set(key, new Set()).get(key)
      const end = () => { clearTimeout(timer); set.delete(end); if (!set.size && map.get(key) === set) map.delete(key); done() }
      const timer = setTimeout(end, seconds * 1000)
      set.add(end)
    })
  }

  // ---- Online chess. No account needed: the secret "seat" given to each player proves who they are. ----

  game(code) {
    code = String(code).toUpperCase()
    let g = this.games.get(code)
    if (!g) {
      const r = /^[A-Z0-9]{6}$/.test(code) ? this.row('SELECT data FROM games WHERE code = ?', code) : null
      g = r ? JSON.parse(r.data) : fail(404, 'No game with that code.')
      if (this.games.size > 200) this.games.clear()
      this.games.set(code, g)
    }
    return g
  }

  save(g) {
    g.ver++
    this.games.set(g.code, g)
    this.sql.exec('INSERT OR REPLACE INTO games VALUES (?, ?, ?)', g.code, JSON.stringify(g), now())
    for (const wake of this.watchers.get(g.code) ?? []) wake()
  }

  newGame(fen0, minutes, increment, players) {
    this.sql.exec('DELETE FROM games WHERE touched < ?', now() - 7 * 86400)
    let code
    do code = pick('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6)
    while (this.row('SELECT code FROM games WHERE code = ?', code))
    const g = { code, ver: 0, fen0, moves: [], players, result: null, offer: null, rematch: null, next: null, minutes, increment, left: minutes ? { w: minutes * 60000, b: minutes * 60000 } : null, since: null }
    this.save(g)
    return g
  }

  turn(g) { return (g.fen0.split(' ')[1] === 'b') !== (g.moves.length % 2 === 1) ? 'b' : 'w' }

  // Time each side has left right now. The clock starts with the first move.
  clock(g) {
    if (!g.left) return null
    const left = { ...g.left }
    if (g.since) left[this.turn(g)] = Math.max(0, left[this.turn(g)] - (Date.now() - g.since))
    return { ...left, running: !!g.since }
  }

  show(g) {
    const name = (p) => (p ? { name: p.name } : null)
    return { code: g.code, ver: g.ver, fen0: g.fen0, moves: g.moves, white: name(g.players.w), black: name(g.players.b), result: g.result, offer: g.offer, rematch: g.rematch, next: g.next, clock: this.clock(g) }
  }

  finish(g, winner, reason) {
    g.left = g.left && (({ w, b }) => ({ w, b }))(this.clock(g))
    g.since = null
    g.offer = null
    g.result = { winner, reason }
  }

  board(g) {
    const board = new Chess(g.fen0)
    for (const m of g.moves) board.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    return board
  }

  flagged(g) {
    const side = this.turn(g)
    if (g.result || !g.since || this.clock(g)[side] > 0) return false
    this.finish(g, side === 'w' ? 'b' : 'w', 'timeout')
    this.save(g)
    return true
  }

  seat(g, seat) {
    const color = ['w', 'b'].find((k) => g.players[k] && typeof seat === 'string' && same(g.players[k].seat, seat))
    return color ?? fail(403, 'You’re not playing in this game.')
  }

  async chess(c) {
    if (c.at('POST', 'new')) {
      const b = await c.body()
      this.limit('chess:' + c.ip, 200, 3600)
      let fen0 = new Chess().fen()
      if (b.fen) try { fen0 = new Chess(String(b.fen).slice(0, 100)).fen() } catch { fail(400, 'That position can’t be played.') }
      const number = (v, max) => Math.min(max, Math.max(0, Number(v) || 0))
      const color = b.color === 'w' || b.color === 'b' ? b.color : random(1)[0] & 1 ? 'w' : 'b'
      const seat = hex(random(16))
      const players = { w: null, b: null }
      players[color] = { name: str(b.name, 40) || 'Guest', seat }
      const g = this.newGame(fen0, number(b.minutes, 180), number(b.increment, 60), players)
      return { code: g.code, seat, color, game: this.show(g) }
    }
    if (c.at('GET', '*')) {
      let g = this.game(c.path[0])
      if (Number(c.url.searchParams.get('v')) === g.ver) {
        await this.hold(this.watchers, g.code, 25)
        g = this.game(g.code)
      }
      this.flagged(g)
      return { game: this.show(g) }
    }
    if (!c.at('POST', '*', '*')) return null
    const b = await c.body()
    const g = this.game(c.path[0])
    if (c.path[1] === 'join') {
      this.limit('chess-join:' + c.ip, 300, 3600)
      const free = g.players.w ? (g.players.b ? null : 'b') : 'w'
      if (!free || g.result) return { seat: null, color: null, game: this.show(g) }
      const seat = hex(random(16))
      g.players[free] = { name: str(b.name, 40) || 'Guest', seat }
      this.save(g)
      return { seat, color: free, game: this.show(g) }
    }
    const color = this.seat(g, b.seat)
    if (c.path[1] === 'move') {
      if (this.flagged(g) || g.result) return { game: this.show(g) }
      if (!g.players.w || !g.players.b) fail(409, 'Wait for someone to join.')
      if (b.ply !== g.moves.length || this.turn(g) !== color) fail(409, 'It’s not your move.')
      const text = String(b.move ?? '')
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(text)) fail(400, 'That move isn’t allowed.')
      const board = this.board(g)
      let move
      try { move = board.move({ from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] }) } catch { fail(400, 'That move isn’t allowed.') }
      if (g.left) {
        g.left = { w: this.clock(g).w, b: this.clock(g).b }
        if (g.since) g.left[color] += g.increment * 1000
        g.since = Date.now()
      }
      g.moves.push(move.lan)
      if (g.offer && g.offer !== color) g.offer = null
      if (board.isCheckmate()) this.finish(g, color, 'checkmate')
      else if (board.isStalemate()) this.finish(g, null, 'stalemate')
      else if (board.isInsufficientMaterial()) this.finish(g, null, 'insufficient material')
      else if (board.isThreefoldRepetition()) this.finish(g, null, 'repetition')
      else if (board.isDrawByFiftyMoves()) this.finish(g, null, '50-move rule')
      this.save(g)
      return { game: this.show(g) }
    }
    if (c.path[1] === 'act') {
      const other = color === 'w' ? 'b' : 'w'
      if (b.act === 'flag') { this.flagged(g); return { game: this.show(g) } }
      if (b.act === 'rematch') {
        if (!g.result) fail(409, 'This game isn’t over.')
        if (!g.players[other]) fail(409, 'There’s no one to play again.')
        if (!g.next) {
          // Both sides keep their seat and swap colors.
          if (g.rematch === other) g.next = this.newGame(g.fen0, g.minutes, g.increment, { w: g.players.b, b: g.players.w }).code
          else g.rematch = color
          this.save(g)
        }
        return { game: this.show(g) }
      }
      if (this.flagged(g) || g.result) return { game: this.show(g) }
      if (b.act === 'resign') this.finish(g, other, 'resignation')
      else if (b.act === 'abort') {
        if (g.moves.length > 1) fail(409, 'It’s too late to abort. You can resign.')
        this.finish(g, null, 'aborted')
      } else if (b.act === 'offer') g.offer = g.offer === other ? (this.finish(g, null, 'agreement'), null) : color
      else if (b.act === 'accept' && g.offer === other) this.finish(g, null, 'agreement')
      else if (b.act === 'decline' && g.offer === other) g.offer = null
      else fail(409, 'That can’t be done right now.')
      this.save(g)
      return { game: this.show(g) }
    }
    return null
  }
}
