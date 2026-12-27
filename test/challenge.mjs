import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await p.addInitScript(() => {
    const arc = CanvasRenderingContext2D.prototype.arc
    CanvasRenderingContext2D.prototype.arc = function (x, y, ...args) {
      if (this.canvas.id === 'radar') window.lastDot = [x, y]
      return arc.call(this, x, y, ...args)
    }
  })
  await p.goto(new URL('../index.html#range', import.meta.url).href)
  await p.locator('#modes button').nth(2).click()
  await p.click('#start')
  await p.waitForFunction(
    () =>
      document.querySelector('#stats').innerText.includes('/ 30') &&
      !document.querySelector('#info').innerText,
  )
  let yaw = 0
  for (let i = 1; i <= 30; i++) {
    const [x, z] = await p.evaluate(() => window.lastDot)
    const desired = -Math.atan2(x, 10 - z)
    const dx = Math.round((yaw - desired) / 0.0019)
    await p.evaluate((dx) => window.dispatchEvent(new MouseEvent('mousemove', { movementX: dx })), dx)
    yaw -= dx * 0.0019
    await p.mouse.down()
    await p.mouse.up()
    if (i === 30) break
    await p.waitForFunction(
      (n) => document.querySelector('#stats').textContent.includes(' ' + n + ' / 30'),
      i,
      { timeout: 3500 },
    )
    await p.waitForTimeout(650)
  }
  await p.waitForSelector('#retry', { timeout: 4000 })
  const result = await p.locator('#content').innerText()
  console.log(result)
  assert.match(result, /100%/)
  await p.reload()
  await p.locator('#modes button').nth(2).click()
  assert.match(await p.locator('#tip').innerText(), /최고 기록/)
  console.log('Best time persisted')
} finally {
  await browser.close()
}
