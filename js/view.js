// Fits the pixel-art canvas to any screen, with sharp whole-number scaling.
import { CONFIG } from './config.js';

const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d', { alpha: false });

export const view = { w: 0, h: 0, scale: 1, cssScale: 1 };

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const cssW = window.innerWidth;
  const cssH = window.innerHeight;
  if (!cssW || !cssH) return;

  view.scale = Math.max(1, Math.round(Math.min(cssW, cssH) * dpr / CONFIG.viewShortSide));
  view.cssScale = view.scale / dpr;
  view.w = Math.ceil(cssW / view.cssScale);
  view.h = Math.ceil(cssH / view.cssScale);

  canvas.width = view.w;
  canvas.height = view.h;
  canvas.style.width = view.w * view.cssScale + 'px';
  canvas.style.height = view.h * view.cssScale + 'px';
  ctx.imageSmoothingEnabled = false;
}

window.addEventListener('resize', resize);
// iPhones sometimes report the old size right after rotating
window.addEventListener('orientationchange', () => setTimeout(resize, 300));
resize();
