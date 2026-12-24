// TEST SCENE - not the game. It checks movement, camera, sound and how many
// moving characters a device can handle. The real game will replace this file.
import { CONFIG } from './config.js';
import { ctx, view, snap } from './view.js';
import { input, stick } from './input.js';
import { sprites } from './assets.js';
import { playSound } from './audio.js';

const FRAME = 16; // characters are 16x16, two walking frames side by side

const player = { x: 0, y: 0, left: false, moving: false, time: 0 };
const enemies = [];
const gifts = [];
export const stats = { gifts: 0, get enemies() { return enemies.length; } };

const random = (min, max) => min + Math.random() * (max - min);

// --- Trees: at most one per map cell, and always fully inside its own cell,
// so two trees can never cover each other. Same positions every time.
const CELL = 72;
const TREE = { w: 28, h: 38 };
const GAP = 8;

function hash(x, y, seed) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// x is the middle of the trunk, y the bottom of it
function treeAt(cx, cy) {
  if (cx >= -1 && cx <= 0 && cy >= -1 && cy <= 0) return null; // keep the start clear
  if (hash(cx, cy, 1) > 0.45) return null;
  return {
    tree: true,
    x: cx * CELL + TREE.w / 2 + Math.floor(hash(cx, cy, 2) * (CELL - TREE.w - GAP)),
    y: cy * CELL + TREE.h + Math.floor(hash(cx, cy, 3) * (CELL - TREE.h - GAP)),
  };
}

function touchesTree(x, y) {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  for (let j = cy - 1; j <= cy + 1; j++) {
    for (let i = cx - 1; i <= cx + 1; i++) {
      const tree = treeAt(i, j);
      if (tree && Math.abs(tree.x - x) < TREE.w / 2 + 10 && y > tree.y - TREE.h - 4 && y < tree.y + 16) return true;
    }
  }
  return false;
}

// Picks a spot that isn't on a tree or on another gift
function placeGift(gift) {
  for (let tries = 0; tries < 40; tries++) {
    const angle = random(0, Math.PI * 2);
    const distance = random(50, 110);
    gift.x = player.x + Math.cos(angle) * distance;
    gift.y = player.y + Math.sin(angle) * distance;
    const onGift = gifts.some((g) => g !== gift && Math.hypot(g.x - gift.x, g.y - gift.y) < 24);
    if (!onGift && !touchesTree(gift.x, gift.y)) return;
  }
}
for (let i = 0; i < 6; i++) {
  const gift = {};
  placeGift(gift);
  gifts.push(gift);
}

export function addEnemies(count) {
  const radius = Math.hypot(view.w, view.h) / 2 + 16;
  for (let i = 0; i < count; i++) {
    const angle = random(0, Math.PI * 2);
    const distance = radius + random(0, 80);
    enemies.push({
      x: player.x + Math.cos(angle) * distance,
      y: player.y + Math.sin(angle) * distance,
      speed: CONFIG.enemySpeed * random(0.7, 1.3),
      ring: random(18, 90), // stops at this distance so the crowd stays visible
      time: random(0, 1),
      left: false,
    });
  }
}
export function clearEnemies() { enemies.length = 0; }

export function update(dt) {
  player.moving = input.x !== 0 || input.y !== 0;
  player.x += input.x * CONFIG.playerSpeed * dt;
  player.y += input.y * CONFIG.playerSpeed * dt;
  if (input.x) player.left = input.x < 0;
  if (player.moving) player.time += dt;

  for (const enemy of enemies) {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy) || 1;
    enemy.left = dx < 0;
    enemy.time += dt;
    if (distance > enemy.ring) {
      enemy.x += dx / distance * enemy.speed * dt;
      enemy.y += dy / distance * enemy.speed * dt;
    }
  }

  for (const gift of gifts) {
    const distance = Math.hypot(gift.x - player.x, gift.y - player.y);
    if (distance < 14) {
      stats.gifts++;
      playSound('pickup', random(0.95, 1.1));
      placeGift(gift);
    } else if (distance > 260) {
      placeGift(gift); // walked too far away from it
    }
  }
}

function treesNear(camX, camY, list) {
  for (let cy = Math.floor(camY / CELL); cy <= (camY + view.h) / CELL; cy++) {
    for (let cx = Math.floor(camX / CELL); cx <= (camX + view.w) / CELL; cx++) {
      const tree = treeAt(cx, cy);
      if (tree) list.push(tree);
    }
  }
}

function drawCharacter(sprite, who, frame, camX, camY) {
  const x = snap(who.x - camX);
  const y = snap(who.y - camY);
  if (x < -FRAME || y < -FRAME || x > view.w + FRAME || y > view.h + FRAME * 2) return;
  ctx.fillStyle = 'rgba(40, 60, 110, 0.25)';
  ctx.fillRect(x - 5, y - 1, 10, 2);
  if (who.left) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, frame * FRAME, 0, FRAME, FRAME, -8, -FRAME, FRAME, FRAME);
    ctx.restore();
  } else {
    ctx.drawImage(sprite, frame * FRAME, 0, FRAME, FRAME, x - 8, y - FRAME, FRAME, FRAME);
  }
}

export function draw() {
  // The player's spot on screen never changes; the world moves smoothly around it
  const camX = snap(player.x) - snap(view.w / 2);
  const camY = snap(player.y) - snap(view.h / 2 + 8);

  const tile = sprites.ground.width;
  for (let y = Math.floor(camY / tile) * tile; y < camY + view.h; y += tile) {
    for (let x = Math.floor(camX / tile) * tile; x < camX + view.w; x += tile) {
      ctx.drawImage(sprites.ground, snap(x - camX), snap(y - camY));
    }
  }

  for (const gift of gifts) {
    ctx.drawImage(sprites.gift, snap(gift.x - camX) - 6, snap(gift.y - camY) - 12);
  }

  // Lower on the screen = in front
  const things = [player, ...enemies];
  treesNear(camX, camY, things);
  things.sort((a, b) => a.y - b.y);
  for (const thing of things) {
    if (thing.tree) {
      const { width, height } = sprites.tree;
      ctx.drawImage(sprites.tree, snap(thing.x - camX) - width / 2, snap(thing.y - camY) - height);
    } else if (thing === player) {
      drawCharacter(sprites.elf, player, player.moving ? Math.floor(player.time * 8) % 2 : 0, camX, camY);
    } else {
      drawCharacter(sprites.snowman, thing, Math.floor(thing.time * 4) % 2, camX, camY);
    }
  }

  if (stick.active) drawStick();
}

function drawStick() {
  const s = view.cssScale;
  const radius = CONFIG.joystickRadius;
  let dx = stick.x - stick.startX;
  let dy = stick.y - stick.startY;
  const length = Math.hypot(dx, dy);
  if (length > radius) { dx *= radius / length; dy *= radius / length; }

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(20, 26, 51, 0.55)';
  ctx.beginPath();
  ctx.arc(stick.startX / s, stick.startY / s, radius / s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(179, 39, 62, 0.8)';
  ctx.beginPath();
  ctx.arc((stick.startX + dx) / s, (stick.startY + dy) / s, radius / s * 0.42, 0, Math.PI * 2);
  ctx.fill();
}
