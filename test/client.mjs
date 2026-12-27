import { chromium } from 'playwright-core'
import { serve } from '../server.mjs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const srv = serve({ dir: mkdtempSync(join(tmpdir(), 'bl-test-')), port: 0 })
await once(srv.http, 'listening')
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const url = 'http://127.0.0.1:' + srv.http.address().port
  const users = []
  for (const name of ['GuestOne', 'GuestTwo']) {
    const p = await b.newPage({ viewport: { width: 1100, height: 680 } })
    p.setDefaultTimeout(16000)
    p.on('pageerror', console.error)
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]')
        .first()
        .click()
    await p.goto(url)
    await p.waitForFunction(() => document.querySelector('#dock').innerText.includes('접속'))
    await click('account')
    await p.fill('#name', name)
    await p.fill('#password', 'local-example')
    await click('register')
    await p.waitForFunction((n) => document.querySelector('.avatar').textContent.includes(n), name)
    await p.reload()
    await p.waitForFunction((n) => document.querySelector('.avatar').textContent.includes(n), name)
    users.push({ p, click })
  }
  for (const { p, click } of users) {
    await p.bringToFront()
    await click('mode1')
    await click('quick')
    await p.waitForFunction(() => document.getElementById('hint').innerText.includes('방'))
    console.log(await p.locator('#hint').innerText())
  }
  assert.equal(srv.rooms.size, 1)
  const room = [...srv.rooms.values()][0]
  assert.equal(room.humans.size, 2)
  const { p } = users[1]
  await p.mouse.down()
  await p.waitForTimeout(500)
  await p.mouse.up()
  console.log(
    await p.locator('#ammo').innerText(),
    await p.evaluate(() => !!document.pointerLockElement),
  )
  assert.ok(parseInt(await p.locator('#ammo').innerText()) < 30)
  await p.screenshot({ path: '.test/online.png' })
} finally {
  await b.close()
  srv.close()
}
