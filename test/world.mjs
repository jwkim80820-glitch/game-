import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.test', { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(8500)
  let errors = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log(e)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 460))
  })
  await p.goto(new URL('../index.html', import.meta.url).href)
  const click = (a) =>
    p
      .locator('[data-act="' + a + '"]')
      .first()
      .click()
  const shot = async (n) => {
    await p.waitForTimeout(1100)
    await p.screenshot({ path: '.test/' + n + '.png' })
    console.log(n)
  }
  await shot('lobby')
  for (let id = 0; id < 3; id++) {
    await click('map' + id)
    if (id) await click('mode1')
    await click('quick')
    await shot('arena' + id)
    await p.keyboard.press('b')
    await p.waitForSelector('.shop')
    if (!id) await shot('shop')
    await click(id ? 'gun18' : 'gun8')
    await click('close')
    await p.waitForTimeout(650)
    await p.keyboard.down('Tab')
    await shot('board' + id)
    await p.keyboard.up('Tab')
    await p.keyboard.press('Escape')
    await click('exit')
  }
  await click('tab2')
  await click('gun19')
  await shot('inspect')
  await p.click('#testGun')
  await p.click('#start')
  await shot('aug')
  assert.equal(errors.length, 0)
} finally {
  await b.close()
}
