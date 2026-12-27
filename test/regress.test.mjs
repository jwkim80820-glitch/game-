import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { serve } from '../server.mjs'
import { Match, standard } from '../src/match.ts'
import { sites, dist } from '../src/maps.ts'

const idle = (config) => {
  const m = new Match({ ...standard, ...config })
  m.players.forEach((p) => (p.bot = false))
  return m
}
test('deathmatch keeps the chosen weapons after respawn', () => {
  const m = idle({ mode: 1, target: 30 })
  const [a, b] = m.players
  m.buy(a, 2)
  m.buy(a, 8)
  m.kill(b, a, false)
  for (let i = 0; i < 200; i++) m.tick()
  assert.equal(a.hp, 100)
  assert.deepEqual(a.guns, [2, 8, 3])
})
test('solo deathmatch does not respawn next to a waiting enemy', () => {
  const m = idle({ mode: 2, target: 30 })
  const [a, b] = m.players
  const home = { x: a.x, z: a.z }
  m.kill(b, a, false)
  Object.assign(b, { x: home.x + 2, z: home.z })
  for (let i = 0; i < 200; i++) m.tick()
  assert.equal(a.hp, 100)
  assert.ok(dist(a, b) > 15, 'distance ' + dist(a, b))
})
test('one bot defuses while the others cover', () => {
  const m = idle({})
  m.phase = 'bomb'
  m.site = 0
  m.time = 45
  const def = m.players.filter((p) => p.team !== m.attack)
  def.forEach((p, i) => {
    p.bot = true
    Object.assign(p, { x: sites[0].x + i * 0.4, z: sites[0].z })
  })
  for (let i = 0; i < 30; i++) m.tick()
  assert.equal(def.filter((p) => p.input.use).length, 1)
  for (let i = 0; i < 450; i++) m.tick()
  assert.equal(m.message, '폭탄 해체')
})
test('an empty attacking team is not reported as eliminated', () => {
  const m = idle({ bots: 0 })
  m.round = 8
  m.begin()
  assert.equal(m.attack, 1)
  m.phase = 'live'
  m.time = 100
  m.tick()
  assert.equal(m.phase, 'live', m.message)
})
test('weapons can be dropped after the bomb is planted', () => {
  const m = idle({})
  m.phase = 'bomb'
  m.site = 0
  m.command(m.players[0], 'drop')
  assert.equal(m.drops.length, 1)
})
test('settings changed during a match are stored', { timeout: 10000 }, async () => {
  const srv = serve({ dir: mkdtempSync(join(tmpdir(), 'bl-regress-')), port: 0 })
  try {
    await once(srv.http, 'listening')
    const ws = new WebSocket('ws://127.0.0.1:' + srv.http.address().port)
    const seen = new Set()
    ws.on('message', (raw) => seen.add(JSON.parse(raw.toString()).type))
    await once(ws, 'open')
    const send = (m) => ws.send(JSON.stringify(m))
    const until = async (type) => {
      for (let i = 0; i < 300 && !seen.has(type); i++) await new Promise((r) => setTimeout(r, 10))
      assert.ok(seen.has(type), type)
    }
    send({ type: 'auth', name: 'setting', password: 'local-sample', register: true })
    await until('auth')
    send({ type: 'create', mode: 1, map: 0, bots: 0 })
    await until('entered')
    send({ type: 'settings', settings: { volume: 12 } })
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(JSON.parse(srv.db.prepare('SELECT data FROM settings').get()?.data ?? '{}').volume, 12)
  } finally {
    srv.close()
  }
})
