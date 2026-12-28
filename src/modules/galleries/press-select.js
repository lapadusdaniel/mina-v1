// Press and hold on a photo selects it. One tracker per photo tile.
export const PRESS_HOLD_MS = 500
export const PRESS_MOVE_TOLERANCE_PX = 10
const EMULATED_MOUSE_MS = 1000

export function createPressSelect({ onSelect, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null
  let start = null
  let fired = false
  let lastTouchAt = -Infinity

  const cancel = () => {
    if (timer) clearTimer(timer)
    timer = null
    start = null
  }
  const begin = (point) => {
    cancel()
    fired = false
    start = point
    timer = setTimer(() => {
      timer = null
      fired = true
      onSelect()
    }, PRESS_HOLD_MS)
  }

  return {
    cancel,
    touchStart(point, touches = 1) {
      lastTouchAt = now()
      if (touches > 1) cancel()
      else begin(point)
    },
    // Phones send mouse events after a touch; those are not a second press.
    mouseDown(point) {
      if (now() - lastTouchAt < EMULATED_MOUSE_MS) return
      begin(point)
    },
    // A finger that moves is scrolling, not selecting.
    move(point) {
      if (start && Math.hypot(point.x - start.x, point.y - start.y) > PRESS_MOVE_TOLERANCE_PX) cancel()
    },
    end() {
      if (lastTouchAt > -Infinity) lastTouchAt = now()
      cancel()
    },
    // True once after a hold: the click from letting go must not undo the selection.
    swallowClick() {
      const swallow = fired
      fired = false
      return swallow
    },
  }
}
