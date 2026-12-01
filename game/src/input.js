// Keyboard + mouse input. Movement is WASD or arrows; the mouse aims the
// axe and clicking swings it. Number keys craft, E eats a berry, C cooks
// at a fire, F stokes a fire, Shift sprints, P pauses, M mutes.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_COOK = 8;
export const ACTION_STOKE = 16;
export const ACTION_MUTE = 32;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let swingQueued = false;
  const craftQueue = [];

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      swingQueued = true;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyE') actions |= ACTION_EAT;
    if (event.code === 'KeyC') actions |= ACTION_COOK;
    if (event.code === 'KeyF') actions |= ACTION_STOKE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'Digit1') craftQueue.push('torch');
    if (event.code === 'Digit2') craftQueue.push('campfire');
    if (event.code === 'Digit3') craftQueue.push('wall');
    if (event.code === 'Digit4') craftQueue.push('snare');
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    mouseDown = true;
    swingQueued = true;
    onMouseMove(event);
  }

  function onMouseUp(event) {
    if (event.button === 0) mouseDown = false;
  }

  function onBlur() {
    keys.clear();
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);

  return {
    /** Normalised WASD / arrow movement vector. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    isSprinting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
    /** True once per click / Space press. */
    takeSwing() {
      const s = swingQueued;
      swingQueued = false;
      return s;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    takeCrafts() {
      return craftQueue.splice(0, craftQueue.length);
    },
    /** Test hooks: pretend a key is held, or queue a swing. */
    __hold(code) {
      keys.add(code);
    },
    __release(code) {
      keys.delete(code);
    },
    __queueSwing() {
      swingQueued = true;
    },
    __setMouse(x, y) {
      mouseX = x;
      mouseY = y;
    },
  };
}
