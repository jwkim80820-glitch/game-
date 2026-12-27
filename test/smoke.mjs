import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.test', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 350))
  })
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    window.plays = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.plays.push(this.buffer.duration)
      return start.apply(this, args)
    }
  })
  await page.goto(new URL('../index.html#range', import.meta.url).href)
  const shot = async (n) => {
    await page.screenshot({ path: '.test/' + n + '.png' })
    console.log(n)
  }
  await page.waitForTimeout(1200)
  await shot('menu')
  await page.click('#start', { timeout: 8000 })
  await page.waitForTimeout(1200)
  await shot('play')
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('#ammo').innerText.startsWith('29'), null, {
    timeout: 5000,
  })
  assert.match(await page.locator('#stats').innerText(), /100%/)
  await page.mouse.down({ button: 'right' })
  await page.waitForTimeout(1200)
  await shot('ads')
  await page.mouse.up({ button: 'right' })
  await page.keyboard.press('b')
  await page.waitForTimeout(1200)
  await shot('awm')
  await page.keyboard.press('2')
  await page.waitForTimeout(1200)
  await shot('pistol')
  await page.keyboard.press('1')
  await page.waitForTimeout(800)
  await page.keyboard.press('b')
  await page.waitForTimeout(900)
  await page.keyboard.press('r')
  await page.waitForFunction(() => document.querySelector('#ammo').innerText.startsWith('30'), null, {
    timeout: 14000,
  })
  await page.keyboard.down('d')
  await page.waitForFunction(() => document.querySelector('#speed').innerText.startsWith('5.4'), null, {
    timeout: 4000,
  })
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => document.querySelector('#speed').innerText.startsWith('3.2'), null, {
    timeout: 4000,
  })
  await page.keyboard.down('Control')
  await page.waitForFunction(() => document.querySelector('#speed').innerText.startsWith('1.8'), null, {
    timeout: 4000,
  })
  await page.keyboard.up('Shift')
  await page.waitForFunction(() => document.querySelector('#speed').innerText.startsWith('2.7'), null, {
    timeout: 4000,
  })
  await page.keyboard.up('Control')
  await page.keyboard.up('d')
  console.log('Audio samples played', await page.evaluate(() => window.plays))
  assert.ok(await page.evaluate(() => window.plays.length >= 5))
  await page.keyboard.press('t')
  await page.keyboard.down('a')
  await page.waitForTimeout(3300)
  await page.keyboard.up('a')
  await page.keyboard.down('w')
  await page.waitForTimeout(4400)
  await page.keyboard.up('w')
  await page.evaluate(() =>
    window.dispatchEvent(new MouseEvent('mousemove', { movementX: 624, movementY: 145 })),
  )
  await page.waitForTimeout(500)
  await shot('catwalk')
  await page.keyboard.press('Escape')
  await page.click('#leave', { timeout: 5000 })
  await page.locator('#modes button').nth(2).click()
  await page.click('#start')
  await page.waitForFunction(
    () =>
      document.querySelector('#stats').innerText.includes('/ 30') &&
      document.querySelector('#info').innerText === '',
    null,
    { timeout: 18000 },
  )
  await page.mouse.down()
  await page.mouse.up()
  await page.waitForTimeout(600)
  assert.match(await page.locator('#stats').innerText(), /1 \/ 30/)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
