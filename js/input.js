// One movement direction from any device:
// WASD / arrow keys, or dragging anywhere with a finger or the mouse.

export const JOYSTICK_RADIUS = 45; // screen pixels to drag for full speed
const DEAD_ZONE = 6;

const canvas = document.getElementById('game');
const keys = new Set();

// x and y go from -1 to 1. "device" is the last one used.
export const input = { x: 0, y: 0, device: 'none' };
export const stick = { active: false, id: null, startX: 0, startY: 0, x: 0, y: 0 };

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select')) return;
  if (!MOVE_KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  keys.add(e.code);
  input.device = 'keyboard';
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointerdown', (e) => {
  if (stick.active) return;
  Object.assign(stick, { active: true, id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  input.device = e.pointerType || 'touch';
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stick.id) return;
  stick.x = e.clientX;
  stick.y = e.clientY;
});
function release(e) {
  if (e.pointerId === stick.id) resetStick();
}
function resetStick() {
  stick.active = false;
  stick.id = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// Never leave the player running after switching tab or app
export function resetInput() {
  keys.clear();
  resetStick();
}
window.addEventListener('blur', resetInput);

// Block browser gestures: pinch zoom, scroll bounce, right-click menu
for (const name of ['gesturestart', 'contextmenu', 'dblclick']) {
  document.addEventListener(name, (e) => e.preventDefault());
}
document.addEventListener('touchmove', (e) => {
  if (!e.target.closest?.('.menu')) e.preventDefault(); // menus may scroll
}, { passive: false });

export function updateInput() {
  let x = 0;
  let y = 0;
  for (const code of keys) {
    x += MOVE_KEYS[code][0];
    y += MOVE_KEYS[code][1];
  }
  x = Math.sign(x);
  y = Math.sign(y);

  if (stick.active) {
    const dx = stick.x - stick.startX;
    const dy = stick.y - stick.startY;
    if (Math.hypot(dx, dy) > DEAD_ZONE) {
      x = dx / JOYSTICK_RADIUS;
      y = dy / JOYSTICK_RADIUS;
    }
  }

  // Diagonals must not be faster
  const length = Math.hypot(x, y);
  if (length > 1) { x /= length; y /= length; }
  input.x = x;
  input.y = y;
}
