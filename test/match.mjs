// In-match UI: settings from the pause menu, pointer relock and the damage direction marker.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.test', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1100, height: 680 } })
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(new URL('../index.html', import.meta.url).href)
  const click = (a) => p.locator('[data-act="' + a + '"]').first().click()
  const locked = () => p.evaluate(() => !!document.pointerLockElement)
  // Seven opponents, so someone shoots the idle player quickly.
  await click('mode2')
  await click('quick')
  await p.waitForSelector('#hud.match')
  await p.keyboard.press('Escape')
  await p.locator('#panel [data-act=settings]').click()
  await p.locator('#fov').fill('90')
  await p.locator('#modal select').nth(1).selectOption({ label: '점' })
  await p.screenshot({ path: '.test/pause-settings.png' })
  await p.click('#modal #close')
  assert.ok(await p.locator('article.pause').isVisible())
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('breakline-v1')).fov), 90)
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('breakline-v1')).cross), 1)
  await p.locator('article.pause .start').click()
  // Let the real lock settle first: its event would otherwise see the fake null and pause the match.
  await p.waitForFunction(() => document.pointerLockElement)
  // Simulate a browser that refused the lock: the next click has to request it again.
  await p.evaluate(() => {
    window.asked = 0
    document.getElementById('world').requestPointerLock = async () => {
      window.asked++
    }
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null })
  })
  await p.mouse.click(550, 340)
  assert.equal(await p.evaluate(() => window.asked), 1)
  await p.evaluate(() => delete document.pointerLockElement)
  assert.ok(await locked())
  assert.ok(await p.locator('#panel').isHidden(), 'match must not be paused')
  await p.waitForSelector('#threat:not([hidden])', { timeout: 45000 })
  await p.screenshot({ path: '.test/threat.png' })
  assert.match(await p.locator('#threat').getAttribute('style'), /rotate/)
  assert.deepEqual(errors, [])
  console.log('match UI ok')
} finally {
  await b.close()
}
