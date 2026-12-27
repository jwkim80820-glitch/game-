import test from 'node:test'
import assert from 'node:assert/strict'
import { movement, damage, defaults, RecordBook, timeText } from '../src/rules.ts'

test('rifle speeds and footstep volume', () => {
  const states = [
    movement(false, false),
    movement(false, true),
    movement(true, false),
    movement(true, true),
  ]
  assert.deepEqual(
    states.map((s) => s.speed),
    [5.4, 3.2, 2.7, 1.8],
  )
  assert.equal(states[1].volume + states[3].volume, 0)
  assert.ok(states[0].volume > states[2].volume && states[2].volume > 0)
})
test('weapon balance and range', () => {
  for (const m of [1, 14, 38, 100, 250]) {
    assert.ok(damage(0, 0, m) >= 100)
    assert.ok(damage(2, 1, m) >= 100)
    assert.ok(damage(2, 2, m) < 100)
  }
  assert.ok(damage(1, 0, 35) < 100)
  assert.ok(damage(3, 1, 2) > 0)
  assert.equal(damage(3, 1, 3), 0)
})
test('record keeping, time display and defaults', () => {
  const s = new RecordBook()
  assert.equal(s.accuracy, 0)
  s.shots = 3
  s.hit(0, true)
  s.hit(2, false)
  assert.deepEqual([s.heads, s.kills, s.accuracy], [1, 1, 67])
  assert.equal(timeText(61.123), '01:01.12')
  assert.equal(timeText(59.999), '01:00.00')
  assert.equal(new Set(Object.values(defaults())).size, Object.keys(defaults()).length)
})
