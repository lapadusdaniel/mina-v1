import test from 'node:test'
import assert from 'node:assert/strict'
import { createOpenGuard, photoKeysOfGallery } from '../../src/modules/galleries/open-guard.js'
import { createPressSelect, PRESS_HOLD_MS } from '../../src/modules/galleries/press-select.js'
import { activationErrorKey } from '../../src/modules/galleries/activation-error.js'

test('only the last opened gallery may show its photos', () => {
  const guard = createOpenGuard()
  const first = guard.start()
  const second = guard.start()
  assert.equal(first(), false)
  assert.equal(second(), true)
  guard.cancel()
  assert.equal(second(), false)
})

test('photos of another gallery are never deleted from the open one', () => {
  const own = 'galerii/a/originals/1.jpg'
  assert.deepEqual(photoKeysOfGallery('a', [own, 'galerii/ab/originals/1.jpg', 'galerii/b/originals/1.jpg']), [own])
  assert.deepEqual(photoKeysOfGallery('', [own]), [])
})

function tracker() {
  let time = 0
  let pending = null
  let selected = 0
  const press = createPressSelect({
    onSelect: () => { selected += 1 },
    now: () => time,
    setTimer: (run, ms) => { pending = { run, at: time + ms }; return pending },
    clearTimer: () => { pending = null },
  })
  const wait = (ms) => {
    time += ms
    if (pending && pending.at <= time) { const { run } = pending; pending = null; run() }
  }
  return { press, wait, count: () => selected }
}

test('holding the mouse selects once and letting go keeps the selection', () => {
  const { press, wait, count } = tracker()
  press.mouseDown({ x: 5, y: 5 })
  wait(PRESS_HOLD_MS)
  press.cancel()
  assert.equal(count(), 1)
  assert.equal(press.swallowClick(), true)
  assert.equal(press.swallowClick(), false)
})

test('scrolling with a finger on a photo does not select it', () => {
  const { press, wait, count } = tracker()
  press.touchStart({ x: 5, y: 5 })
  press.move({ x: 5, y: 40 })
  wait(PRESS_HOLD_MS)
  press.touchStart({ x: 5, y: 5 })
  press.end()
  wait(PRESS_HOLD_MS)
  press.touchStart({ x: 5, y: 5 }, 2)
  wait(PRESS_HOLD_MS)
  assert.equal(count(), 0)
})

test('mouse events a phone sends after a hold do not undo the selection', () => {
  const { press, wait, count } = tracker()
  press.touchStart({ x: 5, y: 5 })
  press.move({ x: 8, y: 6 })
  wait(PRESS_HOLD_MS + 2000)
  press.end()
  press.mouseDown({ x: 5, y: 5 })
  assert.equal(count(), 1)
  assert.equal(press.swallowClick(), true)
})

test('the Free limit has its own message', () => {
  assert.equal(activationErrorKey({ code: 'functions/resource-exhausted' }, 'x'), 'galleries.free_limit_reached')
  assert.equal(activationErrorKey(new Error('net'), 'x'), 'x')
})
