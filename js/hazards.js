// Warning areas on the ground, enemy shots and thrown bombs. Every special
// attack uses these, so it can always be seen coming.
import { run, clamp, random } from './state.js';
import { ctx, snap } from './view.js';
import { settings } from './save.js';
import { sprites } from './assets.js';
import { playSound } from './audio.js';
import { hurtPlayer } from './combat.js';
import { camera, burst, ring, bloom, shake } from './effects.js';

// shape 'circle': x, y, radius
// shape 'cone':   x, y, radius, angle, arc
// shape 'line':   x, y, angle, length, width
// owner: disappears with this enemy. follow: moves along with the owner.
// then: runs when the warning is over
export function warn(values) {
  const w = { age: 0, time: 1, ...values };
  run.warnings.push(w);
  return w;
}

export function touchesPlayer(w) {
  const { player } = run;
  const dx = player.x - w.x;
  const dy = player.y - w.y;
  const distance = Math.hypot(dx, dy);
  if (w.shape === 'line') {
    const along = dx * Math.cos(w.angle) + dy * Math.sin(w.angle);
    const aside = Math.abs(-dx * Math.sin(w.angle) + dy * Math.cos(w.angle));
    return along > -10 && along < w.length + 8 && aside < w.width / 2 + player.radius * 0.6;
  }
  if (distance > w.radius + player.radius * 0.5) return false;
  if (w.shape !== 'cone' || distance < 26) return true;
  const turn = Math.atan2(dy, dx) - w.angle;
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < w.arc / 2 + 0.08;
}

// A warning that turns into a hit
export function blast({ damage, color = 'ff9030', sound = 'slam', power = 3, after, swing, ...values }) {
  return warn({
    ...values,
    then(w) {
      w.caught = touchesPlayer(w);
      if (w.caught && damage) hurtPlayer(damage, true);
      if (swing) run.swings.push({ kind: swing, x: w.x, y: w.y, radius: w.radius, angle: w.angle ?? random(0, 6), arc: w.arc || Math.PI * 2, age: 0, time: swing === 'spin' ? 0.4 : 0.3 });
      if (w.shape === 'circle') {
        ring(w.x, w.y, w.radius, '#' + color, 0.35, 14);
        ring(w.x, w.y, w.radius * 0.75, '#ffffff', 0.25, 6);
        if (!swing) bloom(w.x, w.y, w.radius, color);
        burst(w.x, w.y - 8, 26, color, 260);
      } else {
        const reach = w.length || w.radius;
        for (let i = 1; i <= 5; i++) burst(w.x + Math.cos(w.angle) * reach * i / 5, w.y + Math.sin(w.angle) * reach * i / 5, 6, color, 190);
      }
      playSound(sound, { gap: 0.08 });
      shake(power);
      after?.(w);
    },
  });
}

// Something thrown in an arc that lands on a marked spot
export function lob(from, x, y, { damage, radius, time = 1.1, sprite = 'shot_lob', size = 1, color = 'ff9030', owner }) {
  run.enemyShots.push({ lob: true, fromX: from.x, fromY: from.y, toX: x, toY: y, x: from.x, y: from.y, age: 0, life: time, sprite, size, spin: 9, height: 0, reach: radius, owner });
  blast({ shape: 'circle', x, y, radius, time, damage, sound: 'explosion', owner, color, lob: true });
}

export function shoot(values) {
  const shot = { age: 0, life: 4, radius: 7, size: 1, spin: 0, turned: 0, ax: 0, ay: 0, again: 0, ...values };
  run.enemyShots.push(shot);
  return shot;
}

export function updateHazards(dt) {
  const { player } = run;
  for (const w of [...run.warnings]) {
    if (w.owner?.dead) { w.done = true; continue; }
    if (w.follow) { w.x = w.owner.x; w.y = w.owner.y; }
    w.age += dt;
    if (w.age < w.time || w.done) continue;
    w.done = true;
    w.then?.(w);
  }
  run.warnings = run.warnings.filter((w) => !w.done);

  for (const s of run.enemyShots) {
    s.age += dt;
    s.life -= dt;
    s.turned += s.spin * dt;
    if (s.lob) {
      const t = clamp(s.age / (s.age + s.life), 0, 1);
      s.x = s.fromX + (s.toX - s.fromX) * t;
      s.y = s.fromY + (s.toY - s.fromY) * t;
      s.height = Math.sin(t * Math.PI) * 95;
      continue;
    }
    s.vx += s.ax * dt;
    s.vy += s.ay * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.again -= dt;
    if (s.again > 0) continue;
    // Long things, like the sleigh, are checked in several places
    for (const along of s.long ? [-s.long, 0, s.long] : [0]) {
      const x = s.x + Math.cos(s.turned) * along;
      const y = s.y + Math.sin(s.turned) * along;
      if (Math.hypot(x - player.x, y - player.y) > s.radius + player.radius - 2) continue;
      hurtPlayer(s.damage, s.through);
      if (s.through) s.again = 0.8;
      else s.life = 0;
      break;
    }
  }
  run.enemyShots = run.enemyShots.filter((s) => s.life > 0);
  for (const chain of run.chains) chain.age += dt;
  run.chains = run.chains.filter((c) => c.age < c.time && !c.owner.dead);
  for (const swing of run.swings) swing.age += dt;
  run.swings = run.swings.filter((s) => s.age < s.time);
}

export function drawWarnings(time) {
  for (const w of run.warnings) {
    const x = w.x - camera.x;
    const y = w.y - camera.y;
    if (w.eyes) drawEyes(x, y, w.age / w.time);
    if (!settings.warnings) continue; // switched off in the settings
    const t = Math.min(1, w.age / w.time);
    const shape = (part) => {
      ctx.beginPath();
      if (w.shape === 'circle') ctx.arc(x, y, w.radius * part, 0, Math.PI * 2);
      if (w.shape === 'cone') { ctx.moveTo(x, y); ctx.arc(x, y, w.radius * part, w.angle - w.arc / 2, w.angle + w.arc / 2); ctx.closePath(); }
      if (w.shape === 'line') {
        const c = Math.cos(w.angle);
        const s = Math.sin(w.angle);
        const h = w.width / 2;
        const l = w.length * part;
        ctx.moveTo(x - s * h, y + c * h);
        ctx.lineTo(x - s * h + c * l, y + c * h + s * l);
        ctx.lineTo(x + s * h + c * l, y - c * h + s * l);
        ctx.lineTo(x + s * h, y - c * h);
        ctx.closePath();
      }
    };
    shape(1);
    ctx.fillStyle = 'rgba(255, 40, 40, 0.16)';
    ctx.fill();
    ctx.strokeStyle = t > 0.7 && Math.sin(time * 40) > 0 ? '#ffffff' : 'rgba(255, 80, 70, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    shape(t); // fills up until it hits
    ctx.fillStyle = 'rgba(255, 50, 40, 0.24)';
    ctx.fill();
  }
}

// The Yule Cat's eyes glow in the blizzard, right above where it will land
function drawEyes(x, y, t) {
  const open = Math.min(1, t * 3);
  for (const side of [-1, 1]) {
    const left = x + side * 14 - 11;
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(snap(left), snap(y - 51 - 7 * open), 22, 14 * open);
    ctx.fillStyle = t > 0.75 ? '#ff5a3a' : '#ffd84a';
    ctx.fillRect(snap(left + 2), snap(y - 51 - 5 * open), 18, 10 * open);
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(snap(left + 9), snap(y - 51 - 5 * open), 4, 10 * open);
  }
}

export function drawEnemyShots(glow) {
  for (const s of run.enemyShots) {
    const { image, w, h } = sprites[s.sprite];
    const x = s.x - camera.x;
    const y = s.y - camera.y;
    ctx.fillStyle = 'rgba(10, 14, 40, 0.35)';
    if (s.walks) { // toy soldiers marching past
      ctx.fillRect(snap(x - 14), snap(y - 3), 28, 6);
      glow(x, y - 24, 40, 0.35);
      const picture = sprites[s.sprite].normal[s.vx < 0 ? 1 : 0];
      ctx.drawImage(picture, Math.floor(s.age * 7) % 4 * w, 0, w, h, snap(x - w / 2), snap(y - h + 4), w, h);
      continue;
    }
    const wide = Math.max(6, s.radius * 0.8);
    if (s.lob) { // its shadow grows on the spot where it will land
      const t = clamp(s.age / (s.age + s.life), 0, 1);
      ctx.fillStyle = 'rgba(8, 8, 26, 0.5)';
      ctx.beginPath();
      ctx.ellipse(s.toX - camera.x, s.toY - camera.y, s.reach * (0.2 + 0.4 * t), s.reach * (0.12 + 0.24 * t), 0, 0, Math.PI * 2);
      ctx.fill();
      glow(x, y - 16 - s.height, 34 * s.size, 0.8);
    } else {
      ctx.fillRect(snap(x - wide), snap(y - 1), wide * 2, 4);
      glow(x, y - 16, Math.max(20, s.radius * 2.2), 0.5);
    }
    ctx.save();
    ctx.translate(snap(x), snap(y - 16 - (s.height || 0)));
    ctx.rotate(s.turned);
    if (s.long && Math.cos(s.turned) < 0) ctx.scale(1, -1);
    ctx.drawImage(image, 0, 0, w, h, -w * s.size / 2, -h * s.size / 2, w * s.size, h * s.size);
    ctx.restore();
  }
  drawSwings();
  for (const chain of run.chains) drawChain(chain);
}

// Big swings: birch switch, claws, or the thief's spinning sack
function drawSwings() {
  for (const s of run.swings) {
    const x = s.x - camera.x;
    const y = s.y - camera.y - 14;
    const t = Math.min(1, s.age / s.time);
    const done = 1 - (1 - t) ** 2;
    const start = s.angle - s.arc / 2;
    const now = start + s.arc * done;
    const parts = 9;
    const lines = s.kind === 'claws' ? [0.62, 0.78, 0.94] : [0.78];
    for (let i = 0; i < parts; i++) { // the trail fades out behind the swing
      const from = Math.max(start, now - s.arc * 0.75 * (i + 1) / parts);
      const to = Math.max(start, now - s.arc * 0.75 * i / parts);
      ctx.globalAlpha = (1 - i / parts) * (t > 0.7 ? (1 - t) / 0.3 : 1);
      for (const part of lines) {
        const width = s.kind === 'claws' ? 11 : s.radius * 0.42;
        ctx.strokeStyle = s.kind === 'birch' ? '#ff5a30' : s.kind === 'claws' ? '#ff3a4a' : '#8f6fd8';
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(x, y, s.radius * part, from, to);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = width * 0.35;
        ctx.beginPath();
        ctx.arc(x, y, s.radius * (part + 0.02), from, to);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (s.kind === 'birch') drawHeld('birch', x, y, now, s.radius / 116, 0);
  }
}

// Draws a long thing that starts at x, y and points in a direction
export function drawHeld(name, x, y, angle, size, from) {
  const { image, w, h } = sprites[name];
  ctx.save();
  ctx.translate(snap(x), snap(y));
  ctx.rotate(angle);
  ctx.drawImage(image, from, -h * size / 2, w * size, h * size);
  ctx.restore();
}

// Shoots out, bites, and comes back
function drawChain(c) {
  const t = c.age / c.time;
  const part = t < 0.22 ? t / 0.22 : t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
  let { angle } = c;
  let length = c.length * part;
  const x = c.owner.x - camera.x;
  const y = c.owner.y - camera.y - 34;
  if (c.caught && t > 0.2) { // stuck to Santa while he is dragged in
    const dx = run.player.x - c.owner.x;
    const dy = run.player.y - 22 - (c.owner.y - 34);
    angle = Math.atan2(dy, dx);
    length = Math.hypot(dx, dy);
  }
  ctx.strokeStyle = 'rgba(255, 120, 40, 0.45)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  ctx.stroke();
  drawLinks(x, y, angle, length);
  drawHeld('chain_hook', x + Math.cos(angle) * length, y + Math.sin(angle) * length, angle, 1.1, -8);
}

export function drawLinks(x, y, angle, length) {
  ctx.save();
  ctx.translate(snap(x), snap(y));
  ctx.rotate(angle);
  for (let i = 0; i < length - 6; i += 13) {
    const flat = (i / 13) % 2;
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(i - 1, flat ? -3.5 : -6, 16, flat ? 7 : 12);
    ctx.fillStyle = flat ? '#8b9cc4' : '#d6e1f4';
    ctx.fillRect(i + 1, flat ? -1.5 : -4, 12, flat ? 3 : 8);
    if (flat) continue;
    ctx.fillStyle = '#2f3653';
    ctx.fillRect(i + 4, -1.5, 6, 3);
  }
  ctx.restore();
}
