// Eye candy: particles, damage numbers, screen shake and the snowstorm.
import { data, run, random } from './state.js';
import { settings } from './save.js';
import { ctx, view, snap } from './view.js';

let particles = [];
let numbers = [];
let rings = [];
export const camera = { x: 0, y: 0, shake: 0, flash: 0 };

export function clearEffects() {
  particles = [];
  numbers = [];
  rings = [];
  camera.shake = camera.flash = 0;
}

export function burst(x, y, count, color, speed) {
  if (particles.length > 380) return;
  for (let i = 0; i < count; i++) {
    const angle = random(0, Math.PI * 2);
    const force = speed * random(0.3, 1);
    particles.push({
      x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force - speed * 0.4,
      life: random(0.25, 0.6), size: random(1.5, 4.5), color: '#' + color,
    });
  }
}

// A ring that grows from nothing to full size
export function ring(x, y, radius, color, time = 0.35, width = 5, follow = false) {
  rings.push({ x, y, radius, color, time, width, age: 0, follow });
}

// A bright flash on the ground where something exploded
export function bloom(x, y, radius, color) {
  rings.push({ x, y, radius, color: '#' + color, time: 0.32, age: 0, filled: true });
}

export function number(x, y, text, color) {
  if (!settings.numbers || numbers.length > 70) return;
  numbers.push({ x: x + random(-8, 8), y, picture: textPicture(String(text), color), age: 0 });
}

export function shake(amount) {
  if (settings.shake) camera.shake = Math.max(camera.shake, amount);
}
export function flashScreen(amount) { camera.flash = Math.max(camera.flash, amount); }

// Drawing text is slow, so every different number is drawn once and reused
const pictures = new Map();
function textPicture(text, color) {
  const key = text + color;
  let canvas = pictures.get(key);
  if (!canvas) {
    if (pictures.size > 600) pictures.clear();
    canvas = document.createElement('canvas');
    canvas.width = text.length * 8 + 4;
    canvas.height = 12;
    const c = canvas.getContext('2d');
    c.font = '8px Pixel, monospace';
    c.textBaseline = 'top';
    c.fillStyle = '#0a0a18';
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [2, 2], [0, 0], [2, 0], [0, 2]]) c.fillText(text, 1 + dx, 1 + dy);
    c.fillStyle = color;
    c.fillText(text, 2, 2);
    pictures.set(key, canvas);
  }
  return canvas;
}

export function updateEffects(dt) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const n of numbers) n.age += dt;
  numbers = numbers.filter((n) => n.age < 0.7);
  for (const r of rings) r.age += dt;
  rings = rings.filter((r) => r.age < r.time);
  camera.shake = Math.max(0, camera.shake - dt * 14);
  camera.flash = Math.max(0, camera.flash - dt * 1.6);
}

export function drawRings() {
  for (const r of rings) {
    const t = r.age / r.time;
    const x = r.follow ? run.player.x : r.x;
    const y = r.follow ? run.player.y : r.y;
    if (r.filled) {
      for (const [color, size, strength] of [[r.color, 1, 0.65], ['#fff6c0', 0.6, 0.9]]) {
        ctx.globalAlpha = (1 - t) * strength;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(r.x - camera.x, r.y - camera.y, r.radius * size * (0.6 + 0.4 * t), 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }
    ctx.globalAlpha = 1 - t * t;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width * (1 - t * 0.6);
    ctx.beginPath();
    ctx.arc(x - camera.x, y - camera.y, r.radius * (1 - (1 - t) ** 2), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawParticles() {
  for (const p of particles) {
    ctx.fillStyle = p.color;
    const size = p.life < 0.15 ? p.size * 0.5 : p.size;
    ctx.fillRect(snap(p.x - camera.x), snap(p.y - camera.y), size, size);
  }
}

export function drawNumbers() {
  for (const n of numbers) {
    const rise = 26 * (1 - (1 - n.age / 0.7) ** 2);
    const size = n.age < 0.08 ? 1.5 : 1;
    ctx.globalAlpha = n.age > 0.5 ? (0.7 - n.age) / 0.2 : 1;
    ctx.drawImage(n.picture, snap(n.x - camera.x - n.picture.width * size / 2), snap(n.y - camera.y - rise), n.picture.width * size, n.picture.height * size);
  }
  ctx.globalAlpha = 1;
}

// --- Snowstorm ---
const flakes = Array.from({ length: 900 }, () => ({
  x: Math.random(), y: Math.random(), depth: random(0.45, 1.5), sway: random(0, 6),
}));
let stormTime = 0;
let windX = 0;
let windY = 0;
let fogPicture = null;

function makeFog() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = random(0, 256);
    const y = random(0, 256);
    const r = random(35, 85);
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) { // repeats without visible edges
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(205, 220, 250, 0.28)');
        g.addColorStop(1, 'rgba(205, 220, 250, 0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 256);
      }
    }
  }
  return canvas;
}

export function drawStorm(dt) {
  if (!settings.storm) return;
  const { flakes: count, wind, fog, gustEverySeconds } = data.game.storm;
  stormTime += dt;
  // Every so often a gust hits: faster snow and thicker fog
  run.blizzard = Math.max(0, (run.blizzard || 0) - dt * 0.18);
  const gust = Math.max(0, Math.sin(stormTime * Math.PI * 2 / gustEverySeconds)) ** 6 + run.blizzard * 1.2;
  const speed = wind * (1 + gust * 1.8);
  windX -= speed * dt;
  windY += speed * 0.55 * dt;

  fogPicture ||= makeFog();
  const size = 512;
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = Math.min(1, fog * (1 + gust * 1.3) * 2.2);
  const fx = ((windX * 0.5 - camera.x) % size + size) % size - size;
  const fy = ((windY * 0.3 - camera.y) % size + size) % size - size;
  for (let y = fy; y < view.h; y += size) {
    for (let x = fx; x < view.w; x += size) ctx.drawImage(fogPicture, x, y, size, size);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;

  const total = Math.min(flakes.length, Math.round(count * (view.w * view.h) / 500000 * (1 + gust * 0.8)));
  const w = view.w + 40;
  const h = view.h + 40;
  ctx.fillStyle = '#eaf2ff';
  for (let i = 0; i < total; i++) {
    const f = flakes[i];
    const x = (((f.x * w + windX * f.depth - camera.x * f.depth + Math.sin(stormTime * 2 + f.sway) * 8) % w) + w) % w - 20;
    const y = (((f.y * h + windY * f.depth - camera.y * f.depth) % h) + h) % h - 20;
    const s = f.depth > 1.25 ? 3 : f.depth > 0.75 ? 2 : 1;
    ctx.fillRect(x, y, s + (2 + gust * 6) * f.depth, s); // streaks in the wind
  }
}

export const warmFog = () => { fogPicture ||= makeFog(); };
