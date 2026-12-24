// Draws the game world, layer by layer, and the minimap.
import { data, run } from './state.js';
import { ctx, view, snap } from './view.js';
import { sprites } from './assets.js';
import { settings } from './save.js';
import { stick, JOYSTICK_RADIUS } from './input.js';
import { propsIn, hash } from './world.js';
import { camera, drawRings, drawParticles, drawNumbers, drawStorm } from './effects.js';
import { drawWarnings, drawEnemyShots, drawHeld, drawLinks } from './hazards.js';
import { drawShot, drawAuras, drawCharging } from './weapons.js';
import { MAP_REACH } from './pickups.js';

let time = 0;

export function render(dt) {
  time += dt;
  const { player } = run;
  const wobble = settings.shake ? camera.shake : 0;
  camera.x = snap(player.x) - snap(view.w / 2) + snap((Math.random() - 0.5) * wobble);
  camera.y = snap(player.y) - snap(view.h / 2 + 18) + snap((Math.random() - 0.5) * wobble);

  drawGround();
  drawAuras(time);
  drawWarnings(time);
  drawRings();
  drawPickups();
  drawStanding();
  drawCharging();
  drawParticles();
  drawLights();
  drawStorm(dt);
  drawEnemyShots((x, y, radius, alpha) => glow(x, y, radius, alpha, 'danger')); // above the snow, so you always see them
  drawEdges();
  drawNumbers();
  drawHealthBar();
  if (stick.active) drawStick();
}

function drawGround() {
  const { image } = sprites.ground;
  const size = image.width;
  for (let y = Math.floor(camera.y / size) * size; y < camera.y + view.h; y += size) {
    for (let x = Math.floor(camera.x / size) * size; x < camera.x + view.w; x += size) {
      ctx.drawImage(image, snap(x - camera.x), snap(y - camera.y));
    }
  }
  const cell = 150; // scattered details: bones, twigs, footprints, broken ornaments
  const { image: decals, w, h, frames } = sprites.decals;
  for (let cy = Math.floor(camera.y / cell); cy <= (camera.y + view.h) / cell; cy++) {
    for (let cx = Math.floor(camera.x / cell); cx <= (camera.x + view.w) / cell; cx++) {
      const roll = hash(cx, cy, 20);
      if (roll > 0.5) continue;
      ctx.drawImage(decals, Math.floor(roll * 2 * frames) * w, 0, w, h,
        snap(cx * cell + hash(cx, cy, 21) * 110 - camera.x), snap(cy * cell + hash(cx, cy, 22) * 120 - camera.y), w, h);
    }
  }
}

function drawPickups() {
  for (const b of run.baubles) {
    const x = b.x - camera.x;
    const y = b.y - camera.y;
    if (x < -20 || y < -20 || x > view.w + 20 || y > view.h + 20) continue;
    const { image, w, h } = sprites[data.game.xpBaubles[b.kind].sprite];
    ctx.drawImage(image, snap(x - w / 2), snap(y - h / 2 + Math.sin(b.age * 4) * 2));
  }
  for (const gift of run.gifts) {
    const x = gift.x - camera.x;
    const y = gift.y - camera.y;
    if (x < -40 || y < -40 || x > view.w + 40 || y > view.h + 40) continue;
    const { image, w, h } = sprites['pickup_' + gift.kind];
    glow(x, y - 14, 34 + Math.sin(gift.age * 3) * 4, 0.5);
    ctx.drawImage(image, snap(x - w / 2), snap(y - h + 2 - Math.abs(Math.sin(gift.age * 2.5)) * 5));
  }
}

// Everything that stands on the ground, from back to front
const standing = [];
let bossCount = 0;
function drawStanding() {
  standing.length = 0;
  bossCount = run.enemies.filter((e) => e.info.boss).length;
  propsIn(camera.x - 90, camera.y - 10, camera.x + view.w + 90, camera.y + view.h + 180, standing);
  for (const e of run.enemies) {
    if (Math.abs(e.x - camera.x - view.w / 2) < view.w / 2 + 90 && Math.abs(e.y - camera.y - view.h / 2) < view.h / 2 + 130) standing.push(e);
  }
  for (const s of run.shots) standing.push(s);
  standing.push(run.player);
  standing.sort((a, b) => a.y - b.y);
  for (const thing of standing) {
    if (thing.prop) drawProp(thing);
    else if (thing.kind) drawShot(thing);
    else if (thing === run.player) drawPlayer();
    else drawEnemy(thing);
  }
}

function drawProp({ info, x, y }) {
  const { image, w, h } = sprites[info.sprite];
  const { player } = run;
  // Let Santa shine through when he walks behind something
  const hidden = player.y < y && player.y > y - h + 10 && Math.abs(player.x - x) < w / 2 + 6;
  if (hidden) ctx.globalAlpha = 0.5;
  ctx.drawImage(image, snap(x - w / 2 - camera.x), snap(y - h - camera.y));
  ctx.globalAlpha = 1;
}

function drawCharacter(sprite, look, left, frame, x, y, size = 1) {
  const { w, h } = sprite;
  const wide = w > 64 ? w * 0.34 * size : 14;
  ctx.fillStyle = 'rgba(10, 14, 40, 0.32)';
  ctx.fillRect(snap(x - wide), snap(y - 3), wide * 2, 5);
  ctx.fillRect(snap(x - wide * 0.7), snap(y - 4), wide * 1.4, 7);
  ctx.drawImage(sprite[look][left ? 1 : 0], frame * w, 0, w, h, snap(x - w * size / 2), snap(y - h * size + 4), w * size, h * size);
}

function drawPlayer() {
  const { player, character } = run;
  const frame = player.moving ? Math.floor(player.time * 9) % 4 : 4 + Math.floor(time * 2) % 2;
  drawCharacter(sprites[character.sprite], player.hurt > 0 ? 'white' : 'normal', player.left, frame, player.x - camera.x, player.y - camera.y);
}

function drawEnemy(e) {
  if (e.hidden) return;
  const sprite = sprites[e.info.sprite];
  const look = e.flash > 0 ? 'white' : e.frozen > 0 || e.slowTime > 0 ? 'ice' : 'normal';
  const frame = e.asleep ? 5 : e.windup > 0 || e.dash || e.pose > 0 ? 4 : Math.floor(e.time * 7) % 4;
  const x = e.x - camera.x + (e.windup > 0 ? Math.sin(time * 60) : 0);
  const y = e.y - camera.y;
  if (e.info.boss) glow(x, y - 30, e.radius * 4.5, 0.4, 'danger');
  if (e.iceRadius) { // Dark Santa's own icy ground
    ctx.fillStyle = 'rgba(130, 30, 170, 0.28)';
    ctx.strokeStyle = 'rgba(255, 70, 120, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, e.iceRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c58cff';
    for (let i = 0; i < 16; i++) {
      const angle = i / 16 * Math.PI * 2 - time * 0.3;
      const r = e.iceRadius * (i % 2 ? 0.97 : 0.75);
      ctx.fillRect(snap(x + Math.cos(angle) * r) - 1, snap(y + Math.sin(angle) * r) - 5, 4, 9);
    }
  }
  if (e.asleep && Math.sin(time * 1.7 + e.time * 9) > 0.97) return drawCharacter(sprite, look, false, 0, x, y); // a quick peek
  if (e.dash) { // a trail behind a charge
    for (const [back, alpha] of [[0.12, 0.2], [0.06, 0.4]]) {
      ctx.globalAlpha = alpha;
      drawCharacter(sprite, 'normal', e.left, frame, x - e.dash.x * back, y - e.dash.y * back, e.size);
    }
    ctx.globalAlpha = 1;
  }
  drawCharacter(sprite, look, e.left && !e.asleep, frame, x, y, e.size);
  if (e.info.boss) drawTell(e, sprite, frame, x, y);
  if (e.haste || e.armor || e.regen) { // strengthened by a support enemy
    ctx.fillStyle = e.haste ? '#ff6a5a' : e.armor ? '#8fb4ff' : '#7dff9a';
    const rise = (time * 24 + e.x) % 16;
    ctx.fillRect(snap(x - 16), snap(y - 20 - rise), 2, 6);
    ctx.fillRect(snap(x + 14), snap(y - 12 - rise), 2, 6);
  }
  if (e.windup > 0 && !e.info.charge) { // about to shoot
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(snap(x - 3), snap(y - 78), 6, 14);
    ctx.fillStyle = '#ff4a3a';
    ctx.fillRect(snap(x - 2), snap(y - 77), 4, 7);
    ctx.fillRect(snap(x - 2), snap(y - 68), 4, 3);
  }
}

// What a boss is about to do, shown on the boss himself: he flashes, and you
// can see him spin the chain or raise the birch
function drawTell(e, sprite, frame, x, y) {
  if (bossCount > 1) { // which health bar belongs to whom
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(snap(x - 26), snap(y + 8), 52, 6);
    ctx.fillStyle = '#e8404a';
    ctx.fillRect(snap(x - 25), snap(y + 9), 50 * Math.max(0, e.hp / e.maxHp), 4);
  }
  if (!e.tell) return;
  const { kind, age, angle } = e.tell;
  const t = Math.min(1, age / e.tell.time);
  ctx.globalAlpha = 0.2 + 0.35 * t * (0.5 + 0.5 * Math.sin(age * 34));
  drawCharacter(sprite, 'white', e.left, frame, x, y, e.size);
  ctx.globalAlpha = 1;
  glow(x, y - 44, 60 + 70 * t, 0.35 + 0.5 * t, 'fire');
  const side = Math.cos(angle) < 0 ? -1 : 1;
  if (kind === 'chain') { // whirls it above his head, faster and faster
    const turn = age * 9 + age * age * 9;
    const cx = x + side * 26;
    const cy = y - 112;
    ctx.strokeStyle = 'rgba(255, 170, 80, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 30, 0, turn - 2.4, turn);
    ctx.stroke();
    const ex = cx + Math.cos(turn) * 62;
    const ey = cy + Math.sin(turn) * 30;
    const out = Math.atan2(ey - cy, ex - cx);
    drawLinks(cx, cy, out, Math.hypot(ex - cx, ey - cy));
    drawHeld('chain_hook', ex, ey, out, 1, -8);
  }
  if (kind === 'birch') { // pulls it back, then it comes down
    const back = angle - side * (0.9 + 0.9 * t);
    drawHeld('birch', x, y - 40, back + Math.sin(age * 50) * 0.04, 1.15, 14);
  }
  if (kind === 'claws') {
    for (let i = -1; i <= 1; i++) {
      const cx = x + Math.cos(angle) * 58 + -Math.sin(angle) * i * 15;
      const cy = y - 26 + Math.sin(angle) * 40 + Math.cos(angle) * i * 15;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * 30 * t, cy + Math.sin(angle) * 30 * t);
      ctx.stroke();
    }
  }
}

// --- Light and darkness ---
const lights = {};
function lightPicture(kind) {
  if (!lights[kind]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    const color = kind === 'danger' ? '255, 60, 50' : kind === 'fire' ? '255, 120, 40' : '255, 190, 100';
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${color}, 0.75)`);
    g.addColorStop(0.4, `rgba(${color}, 0.25)`);
    g.addColorStop(1, `rgba(${color}, 0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    lights[kind] = canvas;
  }
  return lights[kind];
}
function glow(x, y, radius, alpha, kind = 'warm') {
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(lightPicture(kind), x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function drawLights() {
  const { player } = run;
  const flicker = 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 23) * 0.02;
  glow(player.x - camera.x + (player.left ? -14 : 14), player.y - camera.y - 16, 130 * flicker, 0.4);
  for (const thing of standing) {
    if (thing.prop && thing.info.light) glow(thing.x - camera.x, thing.y - camera.y - thing.info.light, 95 * flicker, 0.55);
  }
}

let edges = null;
let edgesKey = '';
function drawEdges() {
  const key = view.w + 'x' + view.h;
  if (edgesKey !== key) {
    edgesKey = key;
    edges = {};
    for (const [name, color, strength] of [['dark', '6, 8, 26', 0.72], ['red', '190, 10, 25', 0.85]]) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(view.w / 8);
      canvas.height = Math.ceil(view.h / 8);
      const c = canvas.getContext('2d');
      c.scale(canvas.width / 2, canvas.height / 2);
      const g = c.createRadialGradient(1, 1, 0.55, 1, 1, 1.42);
      g.addColorStop(0, `rgba(${color}, 0)`);
      g.addColorStop(1, `rgba(${color}, ${strength})`);
      c.fillStyle = g;
      c.fillRect(0, 0, 2, 2);
      edges[name] = canvas;
    }
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(edges.dark, 0, 0, view.w, view.h);
  const health = run.player.hp / run.stats.maxHp;
  const danger = health < 0.35 && !run.over ? (0.35 - health) * 1.8 * (0.75 + Math.sin(time * 6) * 0.25) : 0;
  const red = Math.min(1, camera.flash + danger);
  if (red > 0) {
    ctx.globalAlpha = red;
    ctx.drawImage(edges.red, 0, 0, view.w, view.h);
    ctx.globalAlpha = 1;
  }
  ctx.imageSmoothingEnabled = false;
}

function drawHealthBar() {
  const { player, stats } = run;
  const x = snap(player.x - camera.x) - 20;
  const y = snap(player.y - camera.y) + 7;
  ctx.fillStyle = '#0a0a18';
  ctx.fillRect(x - 1, y - 1, 42, 6);
  ctx.fillStyle = '#4a1420';
  ctx.fillRect(x, y, 40, 4);
  ctx.fillStyle = '#e8404a';
  ctx.fillRect(x, y, 40 * Math.max(0, player.hp / stats.maxHp), 4);
}

function drawStick() {
  const s = view.cssScale;
  let dx = stick.x - stick.startX;
  let dy = stick.y - stick.startY;
  const length = Math.hypot(dx, dy);
  if (length > JOYSTICK_RADIUS) { dx *= JOYSTICK_RADIUS / length; dy *= JOYSTICK_RADIUS / length; }
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(230, 240, 255, 0.4)';
  ctx.beginPath();
  ctx.arc(stick.startX / s, stick.startY / s, JOYSTICK_RADIUS / s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(230, 240, 255, 0.45)';
  ctx.beginPath();
  ctx.arc((stick.startX + dx) / s, (stick.startY + dy) / s, JOYSTICK_RADIUS / s * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

// --- Minimap: presents, houses and explored ground. Normal enemies stay hidden. ---
const mini = document.getElementById('minimap');
const mc = mini.getContext('2d');
const GIFT_COLORS = { health: '#63e07a', boost: '#5aa0ff', upgrade: '#ffd84a', magnet: '#c98aff' };

export function drawMinimap() {
  const size = mini.width;
  const { player } = run;
  const scale = size / 2 / MAP_REACH;
  const toMap = (v, center) => (v - center) * scale + size / 2;
  mc.fillStyle = '#0b1026';
  mc.fillRect(0, 0, size, size);
  const { areaSize } = data.game.mapGifts;
  mc.fillStyle = '#26335f';
  const x0 = Math.floor((player.x - MAP_REACH) / areaSize);
  const y0 = Math.floor((player.y - MAP_REACH) / areaSize);
  for (let y = y0; y <= y0 + 4; y++) {
    for (let x = x0; x <= x0 + 4; x++) {
      if (run.areas.has(x + ',' + y)) mc.fillRect(toMap(x * areaSize, player.x), toMap(y * areaSize, player.y), areaSize * scale + 0.5, areaSize * scale + 0.5);
    }
  }
  mc.fillStyle = '#8a6a50';
  for (const p of propsIn(player.x - MAP_REACH, player.y - MAP_REACH, player.x + MAP_REACH, player.y + MAP_REACH)) {
    if (p.info.box) mc.fillRect(toMap(p.x, player.x) - 4, toMap(p.y, player.y) - 6, 8, 7);
  }
  for (const gift of run.gifts) dot(toMap(gift.x, player.x), toMap(gift.y, player.y), 7, GIFT_COLORS[gift.kind]);
  for (const e of run.enemies) if (e.info.boss) dot(toMap(e.x, player.x), toMap(e.y, player.y), 10, '#ff3a3a');
  dot(size / 2, size / 2, 7, '#ffffff');
}
function dot(x, y, size, color) {
  mc.fillStyle = '#0a0a18';
  mc.fillRect(x - size / 2 - 1.5, y - size / 2 - 1.5, size + 3, size + 3);
  mc.fillStyle = color;
  mc.fillRect(x - size / 2, y - size / 2, size, size);
}
