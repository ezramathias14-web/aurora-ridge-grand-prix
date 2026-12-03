// Keyboard and mouse: arrows/WASD to drive, Space to drift, P to pause,
// M to mute, Enter/Space/click to confirm. Mouse clicks are reported with
// canvas coordinates so the title screen's buttons work too.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
};

/** Attach listeners to the canvas; `takeDrive`/`takeActions`/`takeClick` drain. */
export function createInput(canvas, onGesture) {
  const held = new Set();
  let actions = 0;
  let click = null;
  const down = (event) => {
    if (event.repeat) return;
    const key = KEYMAP[event.code];
    if (key) {
      held.add(key);
      if (event.code === 'Space') event.preventDefault();
    } else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (onGesture) onGesture();
  };
  const up = (event) => {
    const key = KEYMAP[event.code];
    if (key) held.delete(key);
  };
  const pointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
    if (onGesture) onGesture();
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('pointerdown', pointer);
  return {
    /** { throttle, brake, steer, drift } from the keys held now. */
    drive() {
      return {
        throttle: held.has('up') ? 1 : 0,
        brake: held.has('down') ? 1 : 0,
        steer: (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0),
        drift: held.has('drift'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      // Space confirms on menus as well as drifting in a race.
      if (held.has('drift')) return taken | ACTION_CONFIRM;
      return taken;
    },
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
