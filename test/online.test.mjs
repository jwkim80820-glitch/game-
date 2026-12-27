import test from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '../server.mjs'
import { once } from 'node:events'
import { mkdtempSync, readdirSync } from 'node:fs'
import { WebSocket } from 'ws'
import { Match, standard } from '../src/match.ts'
import { weapons } from '../src/rules.ts'
import { sites, free, layouts } from '../src/maps.ts'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
test('24 pieces with different sound samples', () => {
  assert.equal(weapons.length, 25)
  const files = readdirSync('audio')
  const shots = weapons.filter((_, i) => i !== 3).map((w) => w.sound)
  assert.equal(new Set(shots).size, 24)
  for (const shot of shots) assert(files.includes(shot + '.wav'))
})
test('plant, interrupted defuse checkpoint, time and overtime', () => {
  const m = new Match(standard)
  const [a, b] = m.players
  m.players.forEach((p) => (p.bot = false))
  m.buy(a, 2)
  assert.equal(a.money, 800)
  m.buy(a, 25)
  assert.equal(a.ap, 25)
  m.buy(a, -1)
  assert.equal(a.ap, 0)
  const run = (n) => {
    for (let i = 0; i < n; i++) m.tick()
  }
  run(1801)
  assert.equal(m.phase, 'live')
  Object.assign(a, sites[0])
  a.input.use = true
  run(241)
  assert.equal(m.phase, 'bomb')
  assert.equal(a.money, 1100)
  Object.assign(b, sites[0])
  b.input.use = true
  run(220)
  b.input.use = false
  run(15)
  assert.equal(m.half, 3.5)
  b.input.use = true
  run(211)
  assert.equal(m.winner, 1)
  m.round = 8
  m.begin()
  assert.equal(m.attack, 1)
  m.score = [7, 7]
  m.finish(0, '')
  assert.equal(m.phase, 'end')
  m.begin()
  m.finish(0, '')
  assert.equal(m.phase, 'over')
})
test(
  'three arenas can finish standard bomb matches, team and solo deathmatches',
  { timeout: 120000 },
  () => {
    for (let map = 0; map < 3; map++)
      for (let mode = 0; mode < 3; mode++) {
        const m = new Match({ ...standard, map, mode, target: mode ? 8 : 8 })
        for (const p of m.players) {
          assert.ok(free(map, p.x, p.z))
          p.bot = true
        }
        for (let i = 0; i < 420000 && m.phase !== 'over'; i++) {
          m.tick()
          if (i % 60 === 0) m.events = []
        }
        console.log(map, mode, m.score, m.winner, m.players.map((p) => p.k).join('/'))
        assert.equal(m.phase, 'over')
        assert.ok(m.players.some((p) => p.k > 0))
      }
  },
)
test(
  'two remote players, party, private codes, saved match, backup and reconnect',
  { timeout: 20000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bl-integration-'))
    const server = serve({ dir, port: 0 })
    try {
      await once(server.http, 'listening')
      const url = '127.0.0.1:' + server.http.address().port
      async function client() {
        const s = new WebSocket('ws://' + url)
        const messages = []
        s.on('message', (raw) => messages.push(JSON.parse(raw.toString())))
        await once(s, 'open')
        return {
          send: (type, data = {}) => s.send(JSON.stringify({ type, ...data })),
          close: () => s.close(),
          wait: async (type, check = () => true) => {
            for (let i = 0; i < 250; i++) {
              const idx = messages.findIndex((v) => v.type === type && check(v))
              if (idx >= 0) return messages.splice(idx, 1)[0]
              await new Promise((r) => setTimeout(r, 10))
            }
            throw Error('Missing ' + type + ' ' + JSON.stringify(messages.at(-1)).slice(0, 300))
          },
        }
      }
      const a = await client(),
        b = await client()
      a.send('auth', { name: 'alpha', password: 'local-sample', register: true })
      const token = (await a.wait('auth')).token
      b.send('auth', { name: 'bravo', password: 'local-sample', register: true })
      await b.wait('auth')
      a.send('settings', { settings: { volume: 31 } })
      a.send('chat', { text: 'hello' })
      await b.wait('lobby', (l) => l.chat.length)
      a.send('friend', { name: 'bravo' })
      b.send('friend', { name: 'alpha' })
      await a.wait('lobby', (l) => l.friends[0]?.incoming && l.friends[0]?.added)
      a.send('invite', { id: 2 })
      await b.wait('invite')
      b.send('accept')
      await a.wait('lobby', (l) => l.party.length === 2)
      b.send('unparty')
      await a.wait('lobby', (l) => l.friends[0]?.incoming && l.party.length === 1)
      a.send('create', { mode: 1, map: 0, bots: 0, target: 1, secret: 'secret' })
      const { code } = await a.wait('entered')
      b.send('join', { code, secret: 'oops' })
      await b.wait('error')
      b.send('join', { code, secret: 'secret' })
      await b.wait('entered')
      const room = server.rooms.get(code)
      const [p, q] = room.game.players
      assert.notEqual(p.team, q.team)
      a.send('input', { z: -1, seq: 7, yaw: 0 })
      const st = await b.wait('state', (m) => m.state.players[0].z < 42)
      assert.equal(st.state.players[0].money, undefined)
      assert.ok(st.state.players[0].z > 40)
      // Set up a clear line of sight, then use normal WebSocket fire input.
      Object.assign(p, { x: -21, z: 16 })
      Object.assign(q, { x: -21, z: 11 })
      a.send('input', { fire: true, seq: 8, yaw: 0, pitch: 0 })
      await b.wait('state', (m) => m.state.phase === 'over')
      a.send('leave')
      b.send('leave')
      await a.wait('lobby', (l) => l.stats?.wins === 1)
      await server.snapshot()
      const copy = new DatabaseSync(join(dir, 'backup', readdirSync(join(dir, 'backup'))[0]), {
        readOnly: true,
      })
      assert.equal(copy.prepare('SELECT count(*) n FROM match_players').get().n, 2)
      copy.close()
      a.close()
      await new Promise((r) => setTimeout(r, 100))
      const c = await client()
      c.send('restore', { token })
      assert.equal((await c.wait('auth')).settings.volume, 31)
      assert.equal((await c.wait('lobby', (l) => l.stats?.games === 1)).history[0].k, 1)
      c.close()
      b.close()
    } finally {
      server.close()
    }
  },
)
