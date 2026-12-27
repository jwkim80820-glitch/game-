import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { serve } from '../server.mjs'
import { Match, standard } from '../src/match.ts'
import { preferences } from '../src/rules.ts'

const fresh = () => mkdtempSync(join(tmpdir(), 'bl-robust-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

test('a survivor who dropped every gun can start the next round', () => {
  const m = new Match({ ...standard })
  m.players.forEach((p) => (p.bot = false))
  const a = m.players[0]
  m.phase = 'live'
  m.command(a, 'drop')
  m.round++
  m.begin()
  assert.ok(a.gun >= 0, 'gun ' + a.gun)
  m.phase = 'live'
  m.time = 100
  m.tick()
})

test('a busy port is reported to the caller instead of throwing', async () => {
  const blocker = createServer().listen(0, '127.0.0.1')
  await once(blocker, 'listening')
  const srv = serve({ dir: fresh(), port: blocker.address().port })
  try {
    const [err] = await once(srv.http, 'error')
    assert.equal(err.code, 'EADDRINUSE')
  } finally {
    srv.close()
    blocker.close()
  }
})

test('a broken room is removed and the server keeps running', async () => {
  const srv = serve({ dir: fresh(), port: 0 })
  const log = console.error
  console.error = () => {}
  try {
    await once(srv.http, 'listening')
    const ws = new WebSocket('ws://127.0.0.1:' + srv.http.address().port)
    const got = []
    ws.on('message', (raw) => got.push(JSON.parse(raw.toString())))
    await once(ws, 'open')
    ws.send(JSON.stringify({ type: 'create', mode: 1 }))
    await sleep(150)
    const [room] = srv.rooms.values()
    room.game.tick = () => {
      throw Error('boom')
    }
    await sleep(150)
    assert.equal(srv.rooms.size, 0)
    assert.ok(got.some((m) => m.type === 'closed'))
    got.length = 0
    ws.send(JSON.stringify({ type: 'lobby' }))
    await sleep(150)
    assert.ok(got.some((m) => m.type === 'lobby'))
    ws.close()
  } finally {
    console.error = log
    srv.close()
  }
})

test('garbage messages in the lobby and in a match are survived', { timeout: 20000 }, async () => {
  const srv = serve({ dir: fresh(), port: 0 })
  const log = console.error
  console.error = () => {}
  try {
    await once(srv.http, 'listening')
    const url = 'ws://127.0.0.1:' + srv.http.address().port
    const bad = [null, 0, -1, 1e999, '', 'x'.repeat(500), [], [1], {}, { a: { b: 1 } }, true]
    const types = ['auth', 'restore', 'logout', 'settings', 'chat', 'create', 'quick', 'join',
      'friend', 'invite', 'accept', 'unparty', 'report', 'leave', 'lobby', 'input', 'command', '__proto__']
    const keys = ['name', 'password', 'token', 'register', 'settings', 'text', 'code', 'secret', 'map',
      'mode', 'bots', 'target', 'money', 'id', 'reason', 'action', 'value', 'x', 'z', 'yaw', 'pitch', 'seq']
    for (const inRoom of [false, true]) {
      for (let n = 0; n < types.length; n += 3) {
        const ws = new WebSocket(url)
        ws.on('error', () => {})
        await once(ws, 'open')
        if (inRoom) ws.send(JSON.stringify({ type: 'create' }))
        for (const type of types.slice(n, n + 3))
          for (const v of bad.slice(0, 4))
            ws.send(JSON.stringify({ type, ...Object.fromEntries(keys.map((k) => [k, v])) }))
        for (const v of bad) ws.send(JSON.stringify(v))
        ws.send('{not json')
        for (const action of ['buy', 'equip', 'reload', 'drop', 'pick'])
          for (const value of bad) ws.send(JSON.stringify({ type: 'command', action, value }))
        await sleep(100)
        ws.close()
      }
    }
    const res = await fetch(url.replace('ws', 'http') + '/%E0%A4%A')
    assert.equal(res.status, 404)
  } finally {
    console.error = log
    srv.close()
  }
})

test('corrupt saved settings fall back to usable values', () => {
  for (const raw of [null, undefined, 0, 'x', [], { keys: null }, { quality: 99, volume: 'loud', fov: NaN }]) {
    const p = preferences(raw)
    assert.ok([0, 1, 2].includes(p.quality))
    assert.ok(p.volume >= 0 && p.volume <= 100 && p.fov >= 55 && p.fov <= 100)
    assert.equal(p.keys.forward, 'KeyW')
  }
  assert.equal(preferences({ volume: 12, keys: { forward: 'KeyI' } }).keys.forward, 'KeyI')
})
