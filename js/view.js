// Fits the pixel-art canvas to any screen, with sharp whole-number scaling.

// How many game pixels fit on the SHORT side of the screen.
// Smaller = more zoomed in. Sprites always scale by whole numbers to stay sharp.
const SHORT_SIDE = 480;

const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d', { alpha: false });

// w/h: visible area in game pixels. scale: screen pixels per game pixel.
export const view = { w: 0, h: 0, scale: 1, cssScale: 1 };

// Rounds a game position to a whole SCREEN pixel. Rounding to whole GAME pixels
// makes the world jump several screen pixels at a time, which looks like shaking.
export const snap = (value) => Math.round(value * view.scale) / view.scale;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  if (!cssW || !cssH) return;

  // The canvas uses the screen's full resolution; sprites are scaled up when drawn
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = canvas.width / dpr + 'px';
  canvas.style.height = canvas.height / dpr + 'px';

  view.scale = Math.max(1, Math.round(Math.min(canvas.width, canvas.height) / SHORT_SIDE));
  view.cssScale = view.scale / dpr;
  view.w = canvas.width / view.scale;
  view.h = canvas.height / view.scale;
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
}

window.addEventListener('resize', resize);
// iPhones sometimes report the old size right after rotating
window.addEventListener('orientationchange', () => setTimeout(resize, 300));
resize();
