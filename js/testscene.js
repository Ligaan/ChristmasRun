// TEST SCENE - not the game. It checks movement, camera, sound and how many
// moving characters a device can handle. The real game will replace this file.
import { CONFIG } from './config.js';
import { ctx, view } from './view.js';
import { input, stick } from './input.js';
import { sprites } from './assets.js';
import { playSound } from './audio.js';

const FRAME = 16; // characters are 16x16, two walking frames side by side

const player = { x: 0, y: 0, left: false, moving: false, time: 0 };
const enemies = [];
const gifts = [];
export const stats = { gifts: 0, get enemies() { return enemies.length; } };

const random = (min, max) => min + Math.random() * (max - min);

function placeGift(gift) {
  const angle = random(0, Math.PI * 2);
  const distance = random(50, 110);
  gift.x = player.x + Math.cos(angle) * distance;
  gift.y = player.y + Math.sin(angle) * distance;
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

// Same tree positions every time, without storing a map
function treesNear(camX, camY, list) {
  const cell = 72;
  for (let cy = Math.floor(camY / cell) - 1; cy <= (camY + view.h) / cell + 1; cy++) {
    for (let cx = Math.floor(camX / cell) - 1; cx <= (camX + view.w) / cell + 1; cx++) {
      const n = Math.abs(Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453) % 1;
      if (n > 0.45 || (cx === 0 && cy === 0)) continue;
      list.push({ tree: true, x: cx * cell + n * 90, y: cy * cell + (n * 977 % 1) * 40 });
    }
  }
}

function drawCharacter(sprite, who, frame, camX, camY) {
  const x = Math.round(who.x - camX);
  const y = Math.round(who.y - camY);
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
  const camX = Math.round(player.x - view.w / 2);
  const camY = Math.round(player.y - 8 - view.h / 2);

  const tile = sprites.ground.width;
  for (let y = Math.floor(camY / tile) * tile; y < camY + view.h; y += tile) {
    for (let x = Math.floor(camX / tile) * tile; x < camX + view.w; x += tile) {
      ctx.drawImage(sprites.ground, x - camX, y - camY);
    }
  }

  for (const gift of gifts) {
    ctx.drawImage(sprites.gift, Math.round(gift.x - camX) - 6, Math.round(gift.y - camY) - 12);
  }

  // Lower on the screen = in front
  const things = [player, ...enemies];
  treesNear(camX, camY, things);
  things.sort((a, b) => a.y - b.y);
  for (const thing of things) {
    if (thing.tree) {
      const { width, height } = sprites.tree;
      ctx.drawImage(sprites.tree, Math.round(thing.x - camX) - width / 2, Math.round(thing.y - camY) - height);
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
