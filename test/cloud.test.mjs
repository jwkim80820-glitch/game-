import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Lobby } from '../cloud/worker.js'

// Stand-ins for the Durable Object storage and sockets.
function setup(env = { SIGNUP: 'open', SESSION_DAYS: '30', MIN_PASSWORD: '8' }) {
  const db = new DatabaseSync(':memory:'),
    sockets = []
  const state = {
    storage: {
      sql: {
        exec(sql, ...args) {
          const rows = args.length || !sql.includes(';') ? db.prepare(sql).all(...args) : (db.exec(sql), [])
          return { toArray: () => rows }
        },
      },
    },
    acceptWebSocket: (ws) => sockets.push(ws),
    getWebSockets: () => sockets,
  }
  const lobby = new Lobby(state, env)
  const connect = () => {
    let held
    const ws = {
      got: [],
      send: (s) => ws.got.push(JSON.parse(s)),
      close() {},
      serializeAttachment: (v) => (held = structuredClone(v)),
      deserializeAttachment: () => structuredClone(held),
      say: (m) => lobby.webSocketMessage(ws, JSON.stringify(m)),
      last: (type) => ws.got.findLast((m) => m.type === type),
    }
    lobby.accept(ws, '203.0.113.1')
    return ws
  }
  return { db, connect }
}
const account = { type: 'auth', name: 'tester', password: 'local-sample' }

test('cloud login: register, restore, settings and logout', async () => {
  const { db, connect } = setup()
  const a = connect()
  await a.say({ ...account, register: true })
  const { token } = a.last('auth')
  assert.ok(token)
  assert.equal(a.last('lobby').name, 'tester')
  assert.equal(a.last('lobby').matches, false)
  await a.say({ type: 'settings', settings: { volume: 12 } })
  const b = connect()
  await b.say({ type: 'restore', token })
  assert.equal(b.last('auth').settings.volume, 12)
  const stored = JSON.stringify(db.prepare('SELECT * FROM users, sessions').all())
  assert.ok(!stored.includes('local-sample') && !stored.includes(token))
  await b.say({ type: 'logout' })
  const c = connect()
  await c.say({ type: 'restore', token })
  assert.equal(c.last('auth'), undefined)
})
test('cloud login: wrong password, duplicate name, closed signup and rate limit', async () => {
  const { connect } = setup()
  await connect().say({ ...account, register: true })
  const a = connect()
  await a.say({ ...account, password: 'wrong-sample' })
  assert.equal(a.last('auth'), undefined)
  await a.say({ ...account, register: true })
  assert.match(a.last('error').message, /이미/)
  for (let i = 0; i < 9; i++) await a.say(account)
  assert.match(a.last('error').message, /10분/)
  const closed = setup({ SIGNUP: 'closed' }).connect()
  await closed.say({ ...account, register: true })
  assert.equal(closed.last('auth'), undefined)
})
