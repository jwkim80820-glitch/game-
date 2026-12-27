import { createServer } from 'node:http'
import { pipeline } from 'node:stream'
import { WebSocketServer } from 'ws'
import { DatabaseSync, backup } from 'node:sqlite'
import { randomBytes, scrypt, timingSafeEqual, createHash, randomInt } from 'node:crypto'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { existsSync, createReadStream, mkdirSync } from 'node:fs'
import { Match, neutral } from './src/match.ts'
import { maps, modes } from './src/maps.ts'
const hash = (s) => createHash('sha256').update(s).digest('hex')
const text = (s, n = 40) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
const integer = (v, min, max, fallback = min) =>
  Number.isInteger(v) && v >= min && v <= max ? v : fallback
const pass = promisify(scrypt)
export function serve({
  root = process.cwd(),
  dir = join(root, 'data'),
  host = '127.0.0.1',
  port = 4177,
  copyTo = '',
} = {}) {
  mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(join(dir, 'breakline.sqlite'))
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,salt TEXT,password TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS stats(uid INTEGER PRIMARY KEY,k DEFAULT 0,d DEFAULT 0,heads DEFAULT 0,wins DEFAULT 0,games DEFAULT 0,seconds DEFAULT 0,rating DEFAULT 1000);
 CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY,map INTEGER,mode INTEGER,score TEXT,start INTEGER,end INTEGER);
 CREATE TABLE IF NOT EXISTS match_players(mid INTEGER,uid INTEGER,name TEXT,k INTEGER,d INTEGER,a INTEGER,team INTEGER,won INTEGER);
 CREATE TABLE IF NOT EXISTS settings(uid INTEGER PRIMARY KEY,data TEXT);
 CREATE TABLE IF NOT EXISTS friends(uid INTEGER,friend INTEGER,PRIMARY KEY(uid,friend));
 CREATE TABLE IF NOT EXISTS reports(uid INTEGER,subject TEXT,reason TEXT,stamp INTEGER);`)
  const query = (sql, ...a) => db.prepare(sql).all(...a),
    one = (sql, ...a) => db.prepare(sql).get(...a),
    run = (sql, ...a) => db.prepare(sql).run(...a)
  run('DELETE FROM sessions WHERE expires<?', Date.now())
  const rooms = new Map(),
    clients = new Set(),
    chat = []
  const http = createServer((req, res) => {
    const routes = {
      '/': 'index.html',
      '/download': 'download.html',
      '/preview.png': 'preview.png',
      '/setup': 'release/Breakline-Setup.exe',
      '/updates/Breakline-Setup.exe': 'release/Breakline-Setup.exe',
      '/updates/Breakline-Setup.exe.blockmap': 'release/Breakline-Setup.exe.blockmap',
      '/updates/latest.yml': 'release/latest.yml',
    }
    const url = req.url.split('?')[0],
      file = Object.hasOwn(routes, url) && join(root, routes[url])
    if (!file || !existsSync(file)) {
      res.writeHead(404)
      res.end('Unavailable')
      return
    }
    res.setHeader(
      'Content-Type',
      file.endsWith('.png')
        ? 'image/png'
        : file.endsWith('.exe') || file.endsWith('.blockmap')
          ? 'application/octet-stream'
          : file.endsWith('.yml')
            ? 'text/yaml'
            : 'text/html; charset=utf-8',
    )
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // A locked or vanished file, or an aborted download, only ends this response.
    pipeline(createReadStream(file), res, () => {})
  })
  const wss = new WebSocketServer({
    server: http,
    maxPayload: 16384,
    verifyClient: ({ origin, req }) => {
      if (!origin) return true
      try {
        return new URL(origin).host === req.headers.host
      } catch {
        return false
      }
    },
  })
  // ws re-emits server errors here; without a listener the caller never sees them.
  wss.on('error', (e) => console.error(e.message))
  const send = (c, data) => {
    if (c.ws.readyState === 1 && c.ws.bufferedAmount < 200000) c.ws.send(JSON.stringify(data))
  }
  const error = (c, message) => send(c, { type: 'error', message })
  const online = (uid) => [...clients].find((c) => c.uid === uid)
  const stats = (c) => (c.uid ? one('SELECT * FROM stats WHERE uid=?', c.uid) : null)
  function lobby(c) {
    const friends = c.uid
      ? query(
          'SELECT u.name,u.id,EXISTS(SELECT 1 FROM friends f WHERE f.uid=? AND f.friend=u.id) added,EXISTS(SELECT 1 FROM friends f WHERE f.uid=u.id AND f.friend=?) incoming FROM users u WHERE added OR incoming',
          c.uid,
          c.uid,
        ).map((f) => ({ ...f, online: !!online(f.id) }))
      : []
    send(c, {
      type: 'lobby',
      name: c.name,
      uid: c.uid,
      count: clients.size,
      chat,
      party: [...c.party].map((v) => v.name),
      friends,
      rooms: [...rooms.values()]
        .filter((r) => !r.secret && r.game.phase !== 'over')
        .map((r) => ({
          code: r.code,
          count: r.humans.size,
          map: r.game.config.map,
          mode: r.game.config.mode,
        })),
      stats: stats(c),
      history: c.uid
        ? query(
            'SELECT m.*,p.k,p.d,p.a,p.won FROM matches m JOIN match_players p ON m.id=p.mid WHERE p.uid=? ORDER BY m.id DESC LIMIT 10',
            c.uid,
          )
        : [],
      ranks: query(
        'SELECT u.name,s.* FROM users u JOIN stats s ON u.id=s.uid ORDER BY rating DESC,k DESC LIMIT 20',
      ),
    })
  }
  function refresh() {
    for (const c of clients)
      if (!c.room)
        try {
          lobby(c)
        } catch (e) {
          console.error(e)
        }
  }
  function save(r) {
    const m = r.game
    db.exec('BEGIN')
    try {
      const mid = run(
        'INSERT INTO matches(map,mode,score,start,end) VALUES (?,?,?,?,?)',
        m.config.map,
        m.config.mode,
        m.config.mode === 2 ? m.players.map((p) => p.k).join('-') : m.score.join(' : '),
        r.start,
        Date.now(),
      ).lastInsertRowid
      for (const p of m.players) {
        const c = [...r.humans].find((c) => c.p === p),
          win = +(m.winner === (m.config.mode === 2 ? p.id : p.team))
        run(
          'INSERT INTO match_players VALUES(?,?,?,?,?,?,?,?)',
          mid,
          c?.uid || null,
          p.name,
          p.k,
          p.d,
          p.a,
          p.team,
          win,
        )
        if (c?.uid)
          run(
            'UPDATE stats SET k=k+?,d=d+?,heads=heads+?,wins=wins+?,games=games+1,seconds=seconds+?,rating=max(0,rating+?) WHERE uid=?',
            p.k,
            p.d,
            p.heads,
            win,
            Math.round(m.elapsed),
            r.quick && m.winner !== -1 ? (win ? 18 : -14) : 0,
            c.uid,
          )
      }
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      console.error(e)
    }
  }
  function drop(r) {
    rooms.delete(r.code)
    for (const c of r.humans) {
      c.room = c.p = null
      send(c, { type: 'closed', message: '경기 오류로 방이 종료되었습니다.' })
    }
    r.humans.clear()
    refresh()
  }
  function leave(c) {
    const r = c.room
    if (!r) return
    r.humans.delete(c)
    if (!r.humans.size) rooms.delete(r.code)
    else if (r.game.config.bots) {
      c.p.bot = true
      c.p.name = 'BOT ' + (c.p.id + 1)
      c.p.input = neutral()
    } else r.game.players = r.game.players.filter((p) => p !== c.p)
    c.room = c.p = null
  }
  function enter(c, msg) {
    const group = [...c.party]
    if (group[0] !== c || group.some((q) => q.room))
      return error(c, '파티장만 대기 중인 파티로 입장할 수 있습니다.')
    const map = integer(msg.map, 0, 2),
      mode = integer(msg.mode, 0, 2)
    const rating = stats(c)?.rating ?? 1000
    const canFit = (r) =>
      r.game.phase !== 'over' &&
      r.humans.size + group.length <= 8 &&
      (r.game.config.mode === 2 ||
        group.length === 1 ||
        [0, 1].some((t) => [...r.humans].filter((h) => h.p.team === t).length + group.length <= 4))
    let r
    if (msg.type === 'join') {
      r = rooms.get(text(msg.code))
      if (!r || (r.secret && r.secret !== hash(text(msg.secret))) || !canFit(r))
        return error(c, '초대 코드, 비밀번호 또는 빈자리를 확인하세요.')
    } else if (msg.type === 'quick') {
      r = [...rooms.values()]
        .filter(
          (v) =>
            v.quick &&
            v.game.config.map === map &&
            v.game.config.mode === mode &&
            canFit(v) &&
            Math.abs(v.rating - rating) <= 200,
        )
        .sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating))[0]
    }
    const fresh = !r
    if (fresh) {
      if (rooms.size >= 64) return error(c, '방이 가득 찼습니다.')
      let code
      do {
        code = String(randomInt(100000, 1000000))
      } while (rooms.has(code))
      const quick = msg.type === 'quick'
      const config = {
        map,
        mode,
        bots: quick ? 7 : integer(msg.bots, 0, 7, 7),
        target: quick ? (mode ? 30 : 8) : integer(msg.target, 1, 50, mode ? 30 : 8),
        money: quick ? 800 : integer(msg.money, 0, 9000, 800),
        difficulty: integer(msg.difficulty, 0, 2, 1),
        friendly: !quick && msg.friendly === true,
      }
      r = {
        code,
        quick,
        rating,
        humans: new Set(),
        secret: !quick && text(msg.secret) ? hash(text(msg.secret)) : '',
        game: new Match(config, false),
        start: Date.now(),
      }
      rooms.set(code, r)
    }
    const m = r.game
    const counts = [0, 1].map((t) => [...r.humans].filter((h) => h.p.team === t).length)
    const team = counts[0] <= counts[1] ? 0 : 1
    for (const q of group) {
      let bot = m.players.find((p) => p.bot && p.team === team)
      if (!bot && m.players.length === 8) bot = m.players.find((p) => p.bot)
      if (bot) m.players = m.players.filter((p) => p !== bot)
      q.p = m.join(q.name, false, bot ? bot.team : group.length > 1 ? team : -1)
      if (!fresh && !m.config.mode && m.phase !== 'buy') q.p.hp = 0
      q.last = Date.now()
      q.room = r
      r.humans.add(q)
      send(q, { type: 'entered', code: r.code })
    }
    if (fresh) {
      for (let i = 0; i < Math.min(m.config.bots, 8 - group.length); i++) m.join('BOT ' + (i + 1), true)
      m.begin()
    }
    refresh()
  }
  function unparty(c) {
    c.party.delete(c)
    c.party = new Set([c])
    c.invite = null
  }
  function store(c, settings) {
    if (c.uid && settings && typeof settings === 'object')
      run('INSERT OR REPLACE INTO settings VALUES(?,?)', c.uid, JSON.stringify(settings))
  }
  async function handle(c, m) {
    if (!m || typeof m.type !== 'string') return
    if (!c.room && ++c.social > 15) return
    if (m.type === 'leave') {
      leave(c)
      refresh()
      return
    }
    if (c.room) {
      const p = c.p,
        g = c.room.game
      if (m.type === 'input') {
        const k = neutral()
        k.x = integer(m.x, -1, 1, 0)
        k.z = integer(m.z, -1, 1, 0)
        k.yaw = Number.isFinite(m.yaw) ? m.yaw % (2 * Math.PI) : 0
        k.pitch = Number.isFinite(m.pitch) ? Math.min(1.48, Math.max(-1.48, m.pitch)) : 0
        k.seq = integer(m.seq, 0, 1e9)
        for (const a of ['fire', 'aim', 'low', 'slow', 'use']) k[a] = m[a] === true
        p.input = k
        c.last = Date.now()
      } else if (m.type === 'command') g.command(p, m.action, m.value)
      else if (m.type === 'settings') store(c, m.settings)
      return
    }
    if (m.type === 'lobby') {
      lobby(c)
      return
    }
    if (m.type === 'auth' || m.type === 'restore') {
      if (c.auth || c.uid || c.party.size > 1) return
      c.auth = true
      try {
        let user,
          token = text(m.token, 80)
        if (m.type === 'restore') {
          user = one(
            'SELECT u.* FROM sessions s JOIN users u ON u.id=s.uid WHERE token=? AND expires>?',
            hash(token),
            Date.now(),
          )
          if (!user) return lobby(c)
        } else {
          const name = text(m.name, 18),
            pw = text(m.password, 128)
          if (!/^[a-zA-Z0-9가-힣_]{2,16}$/.test(name) || pw.length < 8)
            return error(c, '이름 2~16자, 비밀번호 8자 이상을 입력하세요.')
          user = one('SELECT * FROM users WHERE name=?', name)
          const salt = user?.salt ?? randomBytes(16).toString('hex')
          const digest = await pass(pw, salt, 64)
          if (m.register) {
            if (
              user ||
              !run(
                'INSERT OR IGNORE INTO users(name,salt,password) VALUES(?,?,?)',
                name,
                salt,
                digest.toString('hex'),
              ).changes
            )
              return error(c, '이미 사용 중인 이름입니다.')
            user = one('SELECT * FROM users WHERE name=?', name)
            run('INSERT INTO stats(uid) VALUES(?)', user.id)
          } else if (!user || !timingSafeEqual(Buffer.from(user.password, 'hex'), digest))
            return error(c, '로그인 정보를 확인하세요.')
          token = randomBytes(32).toString('hex')
          run('INSERT INTO sessions VALUES(?,?,?)', hash(token), user.id, Date.now() + 30 * 86400000)
        }
        if (c.room || !clients.has(c)) return
        if (online(user.id)) return error(c, '이미 접속한 계정입니다.')
        c.uid = user.id
        c.name = user.name
        c.token = token
        send(c, {
          type: 'auth',
          token,
          settings: JSON.parse(one('SELECT data FROM settings WHERE uid=?', c.uid)?.data || 'null'),
        })
      } finally {
        c.auth = false
      }
    } else if (m.type === 'logout') {
      run('DELETE FROM sessions WHERE token=?', hash(c.token || ''))
      unparty(c)
      c.uid = 0
      c.name = c.guest
      send(c, { type: 'auth', token: '' })
    } else if (m.type === 'settings') {
      store(c, m.settings)
      return
    } else if (m.type === 'chat' && text(m.text)) {
      chat.push(c.name + '  ·  ' + text(m.text, 120))
      if (chat.length > 30) chat.shift()
    } else if (['create', 'quick', 'join'].includes(m.type)) return enter(c, m)
    else if (m.type === 'friend' && c.uid) {
      const other = one('SELECT id FROM users WHERE name=?', text(m.name))
      if (!other || other.id === c.uid) return error(c, '친구 이름을 확인하세요.')
      run('INSERT OR IGNORE INTO friends VALUES(?,?)', c.uid, other.id)
    } else if (m.type === 'invite' && c.uid) {
      const f = online(m.id)
      if (
        !f ||
        f === c ||
        f.room ||
        !one('SELECT * FROM friends WHERE uid=? AND friend=?', m.id, c.uid) ||
        !one('SELECT * FROM friends WHERE uid=? AND friend=?', c.uid, m.id)
      )
        return error(c, '접속 중인 친구를 선택하세요.')
      f.invite = c
      send(f, { type: 'invite', name: c.name })
    } else if (m.type === 'accept') {
      const q = c.invite
      if (!q || q.room || !clients.has(q) || q.party.size >= 4)
        return error(c, '파티에 참가할 수 없습니다.')
      unparty(c)
      c.party = q.party
      c.party.add(c)
    } else if (m.type === 'unparty') unparty(c)
    else if (m.type === 'report' && text(m.name) && text(m.reason)) {
      run('INSERT INTO reports VALUES(?,?,?,?)', c.uid, text(m.name), text(m.reason, 180), Date.now())
      send(c, { type: 'note', message: '신고를 접수했습니다.' })
    }
    refresh()
  }
  let serial = 0
  wss.on('connection', (ws) => {
    // 64 full rooms need 512 sockets; refuse floods beyond that.
    if (clients.size >= 600) {
      ws.on('error', () => {})
      return ws.close(1013)
    }
    const name = '게스트 ' + ++serial,
      c = { ws, name, guest: name, uid: 0, room: null, rate: 0, social: 0, last: 0 }
    c.party = new Set([c])
    clients.add(c)
    refresh()
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      leave(c)
      unparty(c)
      clients.delete(c)
      refresh()
    })
    ws.on('pong', () => {
      if (c.p) c.p.ping = Date.now() - c.pingAt
      c.alive = true
    })
    ws.on('message', (raw) => {
      if (++c.rate > 155) return ws.close()
      let m
      try {
        m = JSON.parse(raw.toString())
      } catch {
        return
      }
      handle(c, m).catch((e) => {
        console.error(e)
        error(c, '요청을 처리할 수 없습니다.')
      })
    })
  })
  let ticks = 0,
    prev = performance.now(),
    credit = 0
  const timer = setInterval(() => {
    const now = performance.now()
    credit += Math.min(250, now - prev)
    prev = now
    while (credit >= 1000 / 60) {
      credit -= 1000 / 60
      ticks++
      if (ticks % 60 === 0)
        for (const c of clients) {
          c.rate = 0
          c.social = 0
          if (ticks % 180 === 0 && c.ws.readyState === 1) {
            if (c.alive === false) {
              c.ws.terminate()
              continue
            }
            c.alive = false
            c.pingAt = Date.now()
            c.ws.ping()
          }
        }
      for (const r of rooms.values()) {
        if (r.done) continue
        try {
          const m = r.game
          for (const c of r.humans)
            if (Date.now() - c.last > 480)
              c.p.input = { ...neutral(), yaw: c.p.input.yaw, pitch: c.p.input.pitch }
          m.tick()
          if (ticks % 3 === 0 || m.phase === 'over') {
            for (const c of r.humans) send(c, { type: 'state', state: m.snapshot(c.p.id) })
            m.events = []
            if (m.phase === 'over') {
              r.done = true
              save(r)
              refresh()
            }
          }
        } catch (e) {
          console.error(e)
          drop(r)
        }
      }
    }
  }, 5)
  async function snapshot() {
    const dest = copyTo || join(dir, 'backup')
    mkdirSync(dest, { recursive: true })
    return backup(db, join(dest, new Date().toISOString().slice(0, 10) + '.sqlite'))
  }
  const daily = setInterval(() => snapshot().catch(console.error), 86400000)
  http.listen(port, host)
  return {
    http,
    db,
    snapshot,
    rooms,
    close() {
      clearInterval(timer)
      clearInterval(daily)
      for (const c of clients) c.ws.terminate()
      clients.clear()
      rooms.clear()
      wss.close()
      http.close()
      db.close()
    },
  }
}
