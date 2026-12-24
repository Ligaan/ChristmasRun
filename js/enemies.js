// Spawning, moving and attacking. New enemies only need an entry in
// data/enemies.json and a sprite; this file runs the three types.
import { data, run, random, minutes, pickWeighted } from './state.js';
import { view } from './view.js';
import { playSound } from './audio.js';
import { blockByProps } from './world.js';
import { enemiesNear, hurtPlayer, rebuildGrid } from './combat.js';
import { ring } from './effects.js';

const EDGE = 84; // this far outside the screen, a sprite is completely hidden

export function makeEnemy(id, x, y, minute = minutes()) {
  const info = data.enemies[id];
  const { enemyHealth = 1, hpPerMinute, damagePerMinute } = data.game.difficulty;
  const hp = info.hp * enemyHealth * (1 + hpPerMinute) ** minute;
  const enemy = {
    id, info, x, y, hp, maxHp: hp, minute,
    damage: info.damage * (1 + damagePerMinute) ** minute,
    time: random(0, 1), left: false, visible: false, dead: false,
    flash: 0, pushX: 0, pushY: 0, touch: 0,
    slow: 0, slowTime: 0, frozen: 0,
    haste: 0, armor: 0, regen: 0, buffTime: 0,
    cooldown: random(0.5, 1.5), windup: 0, side: Math.random() < 0.5 ? -1 : 1,
  };
  run.enemies.push(enemy);
  return enemy;
}

// A random spot just outside the screen
function placeOutside(who) {
  const { player } = run;
  const w = view.w / 2 + EDGE;
  const h = view.h / 2 + EDGE;
  if (Math.random() < h / (w + h)) {
    who.x = player.x + (Math.random() < 0.5 ? -w : w);
    who.y = player.y + random(-h, h);
  } else {
    who.x = player.x + random(-w, w);
    who.y = player.y + (Math.random() < 0.5 ? -h : h);
  }
}

export function spawnGroup(id, count, minute) {
  const spot = {};
  placeOutside(spot);
  for (let i = 0; i < count; i++) makeEnemy(id, spot.x + random(-26, 26), spot.y + random(-26, 26), minute);
}

export function spawnRules(minute) {
  const table = data.game.spawning;
  const next = table.findIndex((row) => row.minute > minute);
  if (next === -1) return table[table.length - 1];
  const a = table[Math.max(0, next - 1)];
  const b = table[next];
  const t = b === a ? 0 : (minute - a.minute) / (b.minute - a.minute);
  return {
    perSecond: a.perSecond + (b.perSecond - a.perSecond) * t,
    maxAlive: a.maxAlive + (b.maxAlive - a.maxAlive) * t,
  };
}

export function updateSpawning(dt, announce) {
  const minute = minutes();
  const rules = spawnRules(minute);
  run.spawnTimer += dt * rules.perSecond;
  if (run.spawnTimer < 1) return;
  if (run.enemies.length >= rules.maxAlive) { run.spawnTimer = 1; return; }

  const options = [];
  for (const [id, info] of Object.entries(data.enemies)) {
    if (info.firstMinute > minute || !info.weight) continue;
    // A newcomer always gets the first spawn after its minute
    if (!run.seen.has(id)) {
      run.seen.add(id);
      if (info.firstMinute > 0) announce(info.name + ' joins the hunt');
      spawnGroup(id, info.group);
      run.spawnTimer -= info.group;
      return;
    }
    options.push({ id, weight: info.weight, group: info.group });
  }
  const { id, group } = pickWeighted(options);
  spawnGroup(id, group);
  run.spawnTimer -= group;
}

export function updateEnemies(dt) {
  rebuildGrid();
  const { player } = run;
  const halfW = view.w / 2;
  const halfH = view.h / 2;

  for (const e of run.enemies) {
    if (e.dead) continue;
    const { info } = e;
    e.flash -= dt;
    e.touch -= dt;
    e.slowTime -= dt;
    e.buffTime -= dt;
    if (e.buffTime <= 0) e.haste = e.armor = e.regen = 0;
    if (e.regen) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.regen * dt);

    // Pushed back by an ability
    e.x += e.pushX * dt * 4;
    e.y += e.pushY * dt * 4;
    const fade = Math.exp(-dt * 7);
    e.pushX *= fade;
    e.pushY *= fade;

    let dx = player.x - e.x;
    let dy = player.y - e.y;

    // Left behind? Come back in from the other side of the screen.
    if (Math.abs(dx) > halfW + EDGE + 60) { e.x = player.x + Math.sign(dx) * (halfW + EDGE); e.y += random(-60, 60); dx = player.x - e.x; }
    if (Math.abs(dy) > halfH + EDGE + 60) { e.y = player.y + Math.sign(dy) * (halfH + EDGE); e.x += random(-60, 60); dy = player.y - e.y; }
    e.visible = Math.abs(dx) < halfW - 8 && dy < halfH - 4 && dy > -halfH + 24;

    if (e.frozen > 0) { e.frozen -= dt; continue; }
    if (run.freezeEnemies) continue;

    const distance = Math.hypot(dx, dy) || 1;
    let speed = info.speed * (1 + e.haste) * (e.slowTime > 0 ? 1 - e.slow : 1);
    let dirX = dx / distance;
    let dirY = dy / distance;
    e.left = dx < 0;

    if (info.type === 'ranged') speed *= updateRanged(e, dt, distance, dirX, dirY);
    else if (info.type === 'support') speed *= updateSupport(e, dt, distance);

    // Don't stand inside each other
    let sepX = 0;
    let sepY = 0;
    let checked = 0;
    enemiesNear(e.x, e.y, info.radius * 0.7, (other, d) => {
      if (other === e || checked++ > 6) return;
      const overlap = info.radius * 0.7 + other.info.radius - d;
      sepX += (e.x - other.x) / d * overlap;
      sepY += (e.y - other.y) / d * overlap;
    });
    e.x += dirX * speed * dt + sepX * dt * 5;
    e.y += dirY * speed * dt + sepY * dt * 5;
    e.time += dt * Math.max(0.35, Math.abs(speed) / info.speed);

    // Slide around trees and houses instead of getting stuck behind them
    const push = blockByProps(e, info.radius * 0.8);
    if (push) {
      const facing = dirX * -push.y + dirY * push.x;
      const way = Math.abs(facing) > 0.15 ? Math.sign(facing) : e.side;
      e.x += -push.y * way * speed * dt;
      e.y += push.x * way * speed * dt;
    }

    if (e.touch <= 0 && e.visible && distance < info.radius + player.radius + 2) {
      e.touch = 0.7;
      hurtPlayer(e.damage);
    }
  }
  run.enemies = run.enemies.filter((e) => !e.dead);
}

// Walks into range, stops to aim (that's your warning), then shoots.
// Returns how fast to walk: 1 = towards you, negative = away.
function updateRanged(e, dt, distance, dirX, dirY) {
  const { attack } = e.info;
  if (e.windup > 0) {
    e.windup -= dt;
    if (e.windup <= 0) {
      e.cooldown = attack.cooldown * random(0.85, 1.15);
      if (e.visible) {
        run.enemyShots.push({
          x: e.x, y: e.y, vx: dirX * attack.shotSpeed, vy: dirY * attack.shotSpeed,
          damage: e.damage, radius: attack.shotRadius, sprite: attack.shotSprite, life: 4,
        });
        playSound(attack.sound, { gap: 0.1 });
      }
    }
    return 0;
  }
  e.cooldown -= dt;
  if (!e.visible || distance > attack.range) return 1;
  if (e.cooldown <= 0) e.windup = attack.windup;
  return distance < attack.range * 0.45 ? -0.6 : 0;
}

// Stays behind the others and makes everyone in its circle stronger
function updateSupport(e, dt, distance) {
  const { aura, keepDistance } = e.info;
  e.cooldown -= dt;
  if (e.cooldown <= 0) {
    e.cooldown = 1.1;
    if (e.visible) {
      ring(e.x, e.y, aura.radius, '#' + aura.color, 0.6, 3);
      playSound(aura.sound, { gap: 0.4, volume: 0.6 });
    }
    enemiesNear(e.x, e.y, aura.radius, (other) => {
      if (other === e) return;
      if (aura.effect === 'speed') other.haste = aura.amount;
      if (aura.effect === 'armor') other.armor = aura.amount;
      if (aura.effect === 'regen') other.regen = aura.amount;
      other.buffTime = 1.4;
    });
  }
  if (!e.visible || distance > keepDistance) return 1;
  return distance < keepDistance * 0.6 ? -0.8 : 0;
}

export function updateEnemyShots(dt) {
  const { player } = run;
  for (const s of run.enemyShots) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (Math.hypot(s.x - player.x, s.y - player.y) < s.radius + player.radius - 2) {
      s.life = 0;
      hurtPlayer(s.damage);
    }
  }
  run.enemyShots = run.enemyShots.filter((s) => s.life > 0);
}
