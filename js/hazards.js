// Warning areas on the ground, enemy shots and thrown bombs. Every special
// attack uses these, so it can always be seen coming.
import { run, clamp } from './state.js';
import { ctx, snap } from './view.js';
import { sprites, darkPicture } from './assets.js';
import { playSound } from './audio.js';
import { hurtPlayer } from './combat.js';
import { camera, burst, ring, shake } from './effects.js';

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
export function blast({ damage, color = 'ff9030', sound = 'slam', power = 3, after, ...values }) {
  return warn({
    ...values,
    then(w) {
      w.caught = touchesPlayer(w);
      if (w.caught && damage) hurtPlayer(damage, true);
      if (w.shape === 'circle') {
        ring(w.x, w.y, w.radius, '#' + color, 0.28, 10);
        burst(w.x, w.y - 8, 16, color, 200);
      } else {
        const reach = w.length || w.radius;
        for (let i = 1; i <= 5; i++) burst(w.x + Math.cos(w.angle) * reach * i / 5, w.y + Math.sin(w.angle) * reach * i / 5, 4, color, 150);
      }
      playSound(sound, { gap: 0.08 });
      shake(power);
      after?.(w);
    },
  });
}

// Something thrown in an arc that lands on a marked spot
export function lob(from, x, y, { damage, radius, time = 1.1, sprite = 'shot_lob', size = 1, owner }) {
  run.enemyShots.push({ lob: true, fromX: from.x, fromY: from.y, toX: x, toY: y, x: from.x, y: from.y, age: 0, life: time, sprite, size, spin: 9, height: 0 });
  blast({ shape: 'circle', x, y, radius, time, damage, sound: 'explosion', owner });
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
  for (const chain of run.chains) chain.left -= dt;
  run.chains = run.chains.filter((c) => c.left > 0);
}

export function drawWarnings(time) {
  for (const w of run.warnings) {
    const x = w.x - camera.x;
    const y = w.y - camera.y;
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
    if (w.eyes) {
      ctx.fillStyle = '#0a0a18';
      ctx.fillRect(snap(x - 25), snap(y - 58), 22, 14);
      ctx.fillRect(snap(x + 3), snap(y - 58), 22, 14);
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(snap(x - 23), snap(y - 56), 18, 10);
      ctx.fillRect(snap(x + 5), snap(y - 56), 18, 10);
      ctx.fillStyle = '#0a0a18';
      ctx.fillRect(snap(x - 15), snap(y - 56), 3, 10);
      ctx.fillRect(snap(x + 12), snap(y - 56), 3, 10);
    }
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
    if (!s.lob) {
      ctx.fillRect(snap(x - wide), snap(y - 1), wide * 2, 4);
      glow(x, y - 16, Math.max(20, s.radius * 2.2), 0.5);
    }
    ctx.save();
    ctx.translate(snap(x), snap(y - 16 - (s.height || 0)));
    ctx.rotate(s.turned);
    if (s.long && Math.cos(s.turned) < 0) ctx.scale(1, -1);
    ctx.drawImage(s.dark ? darkPicture(s.sprite) : image, 0, 0, w, h, -w * s.size / 2, -h * s.size / 2, w * s.size, h * s.size);
    ctx.restore();
  }
  // Krampus' chain
  for (const b of run.chains) {
    const n = Math.floor(b.length / 12);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#9ba8c4' : '#4c5677';
      ctx.fillRect(snap(b.x - camera.x + Math.cos(b.angle) * i * 12) - 4, snap(b.y - 24 - camera.y + Math.sin(b.angle) * i * 12) - 4, 8, 8);
    }
  }
}
