// Lobby panels: the custom match form and typing while the lobby refreshes.
import { chromium } from 'playwright-core'
import { serve } from '../server.mjs'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'

mkdirSync('.test', { recursive: true })
const srv = serve({ dir: mkdtempSync(join(tmpdir(), 'bl-panels-')), port: 0 })
await once(srv.http, 'listening')
const host = '127.0.0.1:' + srv.http.address().port
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const failures = []
const check = (name, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail && '  ' + detail))
  if (!ok) failures.push(name)
}
const other = []
const connect = async () => {
  const ws = new WebSocket('ws://' + host)
  other.push(ws)
  await once(ws, 'open')
  return ws
}
try {
  const errors = []
  const open = async (url) => {
    const p = await b.newPage({ viewport: { width: 1100, height: 680 } })
    p.setDefaultTimeout(20000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(url)
    return p
  }
  const click = (p, a) => p.locator('[data-act="' + a + '"]').first().click()

  // Offline custom match: the chosen kill target must reach the match.
  const p = await open(new URL('../index.html', import.meta.url).href)
  await click(p, 'custom')
  await p.locator('#cfgmode').selectOption({ index: 2 })
  const goal = p.locator('#panel input[type=number]').first()
  check('changing the mode updates the target field', (await goal.inputValue()) === '30', await goal.inputValue())
  await goal.fill('3')
  const repeated = await p.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((n) => n.id)
    return ids.filter((v, i) => ids.indexOf(v) !== i)
  })
  check('element ids are unique', !repeated.length, repeated.join(' '))
  await click(p, 'create')
  await p.waitForSelector('#hud.match')
  await p.waitForFunction(() => document.querySelector('#stats b'))
  const shown = await p.locator('#stats b').last().innerText()
  check('custom kill target is applied', shown === '3', 'HUD shows ' + shown)
  await p.close()

  // Online: a lobby refresh must not erase what is being typed in the party panel.
  const q = await open('http://' + host)
  await q.waitForFunction(() => document.querySelector('#dock').innerText.includes('접속'))
  await click(q, 'account')
  await q.fill('#name', 'typist')
  await q.fill('#password', 'local-example')
  await click(q, 'register')
  await q.waitForFunction(() => document.querySelector('.avatar').textContent.includes('typist'))
  await click(q, 'party')
  await q.locator('#friend').pressSequentially('friendn')
  await connect()
  await q.waitForTimeout(500)
  const typed = await q.locator('#friend').inputValue()
  const focused = await q.evaluate(() => document.activeElement?.id)
  check('friend name survives a lobby refresh', typed === 'friendn' && focused === 'friend', JSON.stringify([typed, focused]))
  await q.close()

  // Joining a room on another map than the selected one (screenshot for shadows).
  const creator = await connect()
  creator.send(JSON.stringify({ type: 'create', map: 2, mode: 1, bots: 0 }))
  await new Promise((r) => setTimeout(r, 300))
  const [room] = srv.rooms.values()
  const j = await open('http://' + host)
  await j.waitForFunction(() => document.querySelector('#dock').innerText.includes('접속'))
  await j.waitForTimeout(800)
  await click(j, 'room')
  await click(j, 'join' + room.code)
  await j.waitForSelector('#hud.match')
  await j.waitForTimeout(2500)
  await j.screenshot({ path: '.test/joined.png' })
  check('no page errors', !errors.length, errors.join(' | '))
} finally {
  other.forEach((ws) => ws.close())
  await b.close()
  srv.close()
}
assert.deepEqual(failures, [])
