// BREAKLINE login server for Cloudflare: accounts, sessions and settings only.
// Speaks the same WebSocket messages as server.mjs. Matches stay local bot games.
import { Buffer } from 'node:buffer'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const pass = promisify(scrypt)
const hash = (s) => createHash('sha256').update(s).digest('hex')
const text = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '')

export default {
  fetch(request, env) {
    if (request.headers.get('Upgrade') !== 'websocket') return env.ASSETS.fetch(request)
    const origin = request.headers.get('Origin')
    if (origin && new URL(origin).host !== new URL(request.url).host)
      return new Response('Forbidden', { status: 403 })
    return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(request)
  },
}

export class Lobby {
  constructor(state, env) {
    this.state = state
    this.env = env
    state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,salt TEXT,password TEXT,settings TEXT);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
      CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY,n INTEGER,until INTEGER);`)
  }
  rows(sql, ...args) {
    return this.state.storage.sql.exec(sql, ...args).toArray()
  }
  async fetch(request) {
    const pair = new WebSocketPair()
    this.accept(pair[1], request.headers.get('CF-Connecting-IP') || '')
    return new Response(null, { status: 101, webSocket: pair[0] })
  }
  accept(ws, ip) {
    const guest = '게스트 ' + (1 + Math.floor(Math.random() * 9999))
    // Sleeping sockets keep only their attachment, so everything about a visitor lives there.
    this.state.acceptWebSocket(ws)
    ws.serializeAttachment({ ip, guest, name: guest, uid: 0, token: '' })
  }
  send(ws, data) {
    try {
      ws.send(JSON.stringify(data))
    } catch {}
  }
  lobby(ws) {
    const { uid, name } = ws.deserializeAttachment()
    this.send(ws, {
      type: 'lobby',
      matches: false,
      name,
      uid,
      count: this.state.getWebSockets().length,
      party: [name],
      friends: [],
      rooms: [],
      chat: [],
      history: [],
      ranks: [],
    })
  }
  // Ten password attempts per address in ten minutes.
  allowed(ip) {
    const now = Date.now()
    this.rows('DELETE FROM attempts WHERE until<?', now)
    this.rows(
      'INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET n=n+1',
      ip,
      now + 600000,
    )
    return this.rows('SELECT n FROM attempts WHERE ip=?', ip)[0].n <= 10
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 16384) return ws.close(1009)
    let m
    try {
      m = JSON.parse(raw)
    } catch {
      return
    }
    if (!m || typeof m.type !== 'string') return
    const who = ws.deserializeAttachment()
    const fail = (message) => this.send(ws, { type: 'error', message })
    if (m.type === 'restore') {
      const token = text(m.token, 80)
      const user = this.rows(
        'SELECT u.* FROM sessions s JOIN users u ON u.id=s.uid WHERE s.token=? AND s.expires>?',
        hash(token),
        Date.now(),
      )[0]
      if (user) this.signIn(ws, who, user, token)
      else this.lobby(ws)
    } else if (m.type === 'auth') {
      const name = text(m.name, 18),
        pw = text(m.password, 128),
        min = Number(this.env.MIN_PASSWORD) || 8
      if (!/^[a-zA-Z0-9가-힣_]{2,16}$/.test(name) || pw.length < min)
        return fail('이름 2~16자, 비밀번호 ' + min + '자 이상을 입력하세요.')
      if (!this.allowed(who.ip)) return fail('시도가 많습니다. 10분 뒤에 다시 하세요.')
      if (m.register && this.env.SIGNUP !== 'open') return fail('지금은 회원가입을 받지 않습니다.')
      let user = this.rows('SELECT * FROM users WHERE name=?', name)[0]
      const salt = user?.salt ?? randomBytes(16).toString('hex')
      const digest = await pass(pw, salt, 64)
      if (m.register) {
        // Read again: another registration may have finished while this one was hashing.
        if (this.rows('SELECT 1 FROM users WHERE name=?', name).length)
          return fail('이미 사용 중인 이름입니다.')
        this.rows(
          'INSERT INTO users(name,salt,password) VALUES(?,?,?)',
          name,
          salt,
          digest.toString('hex'),
        )
        user = this.rows('SELECT * FROM users WHERE name=?', name)[0]
      } else if (!user || !timingSafeEqual(Buffer.from(user.password, 'hex'), digest))
        return fail('로그인 정보를 확인하세요.')
      const token = randomBytes(32).toString('hex')
      this.rows('DELETE FROM sessions WHERE expires<?', Date.now())
      this.rows(
        'INSERT INTO sessions VALUES(?,?,?)',
        hash(token),
        user.id,
        Date.now() + (Number(this.env.SESSION_DAYS) || 30) * 86400000,
      )
      this.signIn(ws, who, user, token)
    } else if (m.type === 'logout') {
      this.rows('DELETE FROM sessions WHERE token=?', hash(who.token))
      ws.serializeAttachment({ ...who, uid: 0, name: who.guest, token: '' })
      this.send(ws, { type: 'auth', token: '' })
      this.lobby(ws)
    } else if (m.type === 'settings') {
      if (who.uid && m.settings && typeof m.settings === 'object')
        this.rows('UPDATE users SET settings=? WHERE id=?', JSON.stringify(m.settings), who.uid)
    } else fail('온라인 대전·채팅·친구는 아직 지원하지 않습니다.')
  }
  signIn(ws, who, user, token) {
    ws.serializeAttachment({ ...who, uid: user.id, name: user.name, token })
    this.send(ws, { type: 'auth', token, settings: JSON.parse(user.settings || 'null') })
    this.lobby(ws)
  }
  webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code)
    } catch {}
  }
}
