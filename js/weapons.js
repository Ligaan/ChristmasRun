// The abilities. Numbers come from data/weapons.json. To add an ability:
// add it there, then add a function with the same "behaviour" name below.
import { run, random, pick, weaponStat } from './state.js';
import { ctx, view, snap } from './view.js';
import { sprites } from './assets.js';
import { playSound } from './audio.js';
import { hitEnemy, enemiesNear, closestEnemies } from './combat.js';
import { burst, ring, shake, camera } from './effects.js';
import { dropGift } from './pickups.js';

const LIFT = 18; // flying things are drawn this far above the ground

// Returns true once per cooldown, but only if there is something to hit
function ready(weapon, dt, needsTarget = true) {
  weapon.timer -= dt;
  if (weapon.timer > 0) return false;
  if (needsTarget && !run.enemies.some((e) => e.visible && !e.dead)) { weapon.timer = 0.1; return false; }
  weapon.timer += weaponStat(weapon, 'cooldown');
  if (weapon.timer < 0) weapon.timer = 0;
  return true;
}

// For things that pass through enemies: lets each one be hit again after "again" seconds
function mayHit(shot, enemy, again = Infinity) {
  const last = shot.hits.get(enemy);
  if (last !== undefined && shot.age - last < again) return false;
  shot.hits.set(enemy, shot.age);
  return true;
}

function addShot(kind, values) {
  const shot = { kind, age: 0, hits: new Map(), done: false, ...values };
  run.shots.push(shot);
  return shot;
}

// ---------- What each ability does ----------
const behaviours = {
  candy(weapon, dt) {
    if (!ready(weapon, dt)) return;
    const { player } = run;
    const [target] = closestEnemies();
    const aim = Math.atan2(target.y - player.y, target.x - player.x);
    const count = weaponStat(weapon, 'count');
    for (let i = 0; i < count; i++) {
      const angle = aim + (i - (count - 1) / 2) * 0.2;
      const speed = weaponStat(weapon, 'speed');
      addShot('candy', {
        x: player.x, y: player.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, spin: angle,
        damage: weaponStat(weapon, 'damage'), pierce: weaponStat(weapon, 'pierce'), size: run.stats.area, life: 1.6,
      });
    }
    playSound('candy_throw');
  },

  snowball(weapon, dt) {
    const { player } = run;
    if (weapon.charging === undefined) {
      if (ready(weapon, dt)) weapon.charging = 0;
      return;
    }
    weapon.charging += dt / weaponStat(weapon, 'charge');
    if (weapon.charging < 1) return;
    const [target] = closestEnemies();
    if (!target) { weapon.charging = 1; return; } // hold it until there is someone to hit
    weapon.charging = undefined;
    const angle = Math.atan2(target.y - player.y, target.x - player.x);
    const speed = weaponStat(weapon, 'speed');
    addShot('snowball', {
      x: player.x, y: player.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      damage: weaponStat(weapon, 'damage'), radius: weaponStat(weapon, 'radius'),
      pull: weaponStat(weapon, 'pull'), safeArea: weaponStat(weapon, 'pullSafeArea'), life: weaponStat(weapon, 'range') / speed,
    });
    playSound('snow_roll');
  },

  hoho(weapon, dt) {
    if (weapon.echo > 0 && (weapon.echo -= dt) <= 0) laugh(weapon, 0.7);
    if (!ready(weapon, dt)) return;
    laugh(weapon, 1);
    if (weaponStat(weapon, 'echo')) weapon.echo = 0.45;
  },

  ice(weapon, dt) {
    const { player } = run;
    const radius = weaponStat(weapon, 'radius');
    const freeze = weaponStat(weapon, 'freeze');
    weapon.freezeTimer = (weapon.freezeTimer ?? 2) - dt;
    if (freeze && weapon.freezeTimer <= 0) {
      weapon.freezeTimer = weaponStat(weapon, 'freezeEvery');
      enemiesNear(player.x, player.y, radius, (e) => { e.frozen = freeze; });
      ring(player.x, player.y, radius, '#e6fbff', 0.3, 8, true);
      playSound('ice');
    }
    weapon.timer -= dt;
    if (weapon.timer > 0) return;
    weapon.timer = weaponStat(weapon, 'tick');
    enemiesNear(player.x, player.y, radius, (e) => {
      e.slow = weaponStat(weapon, 'slow');
      e.slowTime = 0.7;
      hitEnemy(e, weaponStat(weapon, 'damage'), { quiet: true });
    });
  },

  sleigh(weapon, dt) {
    if (!ready(weapon, dt)) return;
    const target = pick(run.enemies.filter((e) => e.visible && !e.dead));
    const path = sleighPath(target);
    const speed = weaponStat(weapon, 'speed');
    addShot('sleigh', {
      x: path.x, y: path.y, vx: Math.cos(path.angle) * speed, vy: Math.sin(path.angle) * speed, angle: path.angle,
      damage: weaponStat(weapon, 'damage'), radius: weaponStat(weapon, 'width'), life: path.length / speed,
      giftAt: Math.random() < weaponStat(weapon, 'giftChance') ? path.length / speed * random(0.4, 0.6) : 0,
    });
    playSound('sleigh');
  },

  presents(weapon, dt) {
    if (!ready(weapon, dt)) return;
    const targets = closestEnemies(14);
    for (let i = 0; i < weaponStat(weapon, 'count'); i++) {
      const target = pick(targets);
      throwPresent(run.player, target.x, target.y, {
        damage: weaponStat(weapon, 'damage'), radius: weaponStat(weapon, 'radius'), mini: weaponStat(weapon, 'mini'), size: 1,
      });
    }
    playSound('candy_throw', { pitch: 0.7 });
  },

  wreath(weapon, dt) {
    if (!ready(weapon, dt)) return;
    const { player } = run;
    const count = weaponStat(weapon, 'count');
    const targets = closestEnemies(count);
    for (let i = 0; i < count; i++) {
      const target = targets[i % targets.length];
      const angle = Math.atan2(target.y - player.y, target.x - player.x) + (i >= targets.length ? i * 2.1 : 0);
      addShot('wreath', {
        x: player.x, y: player.y, angle, startX: player.x, startY: player.y, phase: 'out',
        damage: weaponStat(weapon, 'damage'), range: weaponStat(weapon, 'range'), size: weaponStat(weapon, 'size'),
        hover: weaponStat(weapon, 'hover'), life: 8,
      });
    }
    playSound('wreath');
  },
};

function laugh(weapon, part) {
  const { player } = run;
  const radius = weaponStat(weapon, 'radius') * (part < 1 ? 1.25 : 1);
  ring(player.x, player.y, radius, '#ffe27a', 0.35, 9, true);
  ring(player.x, player.y, radius * 0.75, '#ffffff', 0.35, 4, true);
  enemiesNear(player.x, player.y, radius, (e) => hitEnemy(e, weaponStat(weapon, 'damage') * part, {
    fromX: player.x, fromY: player.y, knockback: weaponStat(weapon, 'knockback'),
  }));
  shake(2);
  playSound('hoho', { pitch: part < 1 ? 0.85 : 1, gap: 0.3 });
}

// A straight line through the target that crosses at least half the screen
function sleighPath(target) {
  const tx = target.x - run.player.x;
  const ty = target.y - run.player.y;
  const w = view.w / 2;
  const h = view.h / 2;
  let best = null;
  for (let i = 0; i < 30; i++) {
    const angle = random(0, Math.PI * 2);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const toEdge = (c, s) => Math.min(c ? ((c > 0 ? w : -w) - tx) / c : Infinity, s ? ((s > 0 ? h : -h) - ty) / s : Infinity);
    const ahead = toEdge(cos, sin);
    const behind = toEdge(-cos, -sin);
    if (!best || ahead + behind > best.ahead + best.behind) best = { angle, cos, sin, ahead, behind };
    if (ahead + behind >= Math.max(view.w, view.h) * 0.5) { best = { angle, cos, sin, ahead, behind }; break; }
  }
  const outside = 110;
  return {
    angle: best.angle,
    x: target.x - best.cos * (best.behind + outside),
    y: target.y - best.sin * (best.behind + outside),
    length: best.ahead + best.behind + outside * 2,
  };
}

function throwPresent(from, toX, toY, values) {
  addShot('present', { x: from.x, y: from.y, fromX: from.x, fromY: from.y, toX, toY, life: 0.65, ...values });
}

// Pulls an enemy towards something, but never closer to Santa than the safe
// area. Enemies that reach its edge slide around it instead of through him.
function pullEnemy(enemy, to, distance, amount, safeArea) {
  const { player } = run;
  if (enemy.info.boss) return; // too heavy
  const before = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  enemy.x += (to.x - enemy.x) / distance * amount;
  enemy.y += (to.y - enemy.y) / distance * amount;
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const after = Math.hypot(dx, dy) || 0.01;
  const limit = Math.min(before, safeArea); // already inside? then at least no closer
  if (after >= limit) return;
  enemy.x = player.x + dx / after * limit;
  enemy.y = player.y + dy / after * limit;
}

// ---------- How each flying thing moves and hits ----------
const move = {
  candy(s, dt) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.spin += dt * 14;
    enemiesNear(s.x, s.y, 9 * s.size, (e) => {
      if (s.pierce <= 0 || !mayHit(s, e)) return;
      s.pierce--;
      hitEnemy(e, s.damage, { fromX: s.x - s.vx, fromY: s.y - s.vy, knockback: 35 });
    });
    if (s.pierce <= 0) s.done = true;
  },

  snowball(s, dt) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.pull) {
      enemiesNear(s.x, s.y, s.radius * 2.6, (e, distance) => {
        if (distance >= s.radius * 0.6) pullEnemy(e, s, distance, s.pull * dt, s.safeArea);
      });
    }
    enemiesNear(s.x, s.y, s.radius, (e) => {
      if (mayHit(s, e, 0.6)) hitEnemy(e, s.damage, { fromX: s.x - s.vx, fromY: s.y - s.vy, knockback: 50 });
    });
    if (Math.random() < dt * 30) burst(s.x, s.y, 1, 'd6e1f4', 60);
    if (s.age >= s.life) {
      burst(s.x, s.y - LIFT, 26, 'f6faff', 190);
      ring(s.x, s.y, s.radius * 1.5, '#f6faff', 0.25, 6);
      enemiesNear(s.x, s.y, s.radius * 1.4, (e) => hitEnemy(e, s.damage * 0.5, { fromX: s.x, fromY: s.y, knockback: 60 }));
      playSound('snow_burst');
      shake(2);
    }
  },

  sleigh(s, dt) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    for (const along of [-60, -20, 20, 60]) { // it's long, so check four spots
      enemiesNear(s.x + cos * along, s.y + sin * along, s.radius, (e) => {
        if (mayHit(s, e)) hitEnemy(e, s.damage, { fromX: s.x - cos * 90, fromY: s.y - sin * 90, knockback: 120 });
      });
    }
    burst(s.x - cos * 80, s.y - sin * 80, 1, pick(['ffd36b', 'e6fbff']), 60);
    if (s.giftAt && s.age > s.giftAt) {
      s.giftAt = 0;
      dropGift(s.x, s.y, pick(['health', 'boost', 'boost']));
    }
  },

  present(s) {
    const t = Math.min(1, s.age / s.life);
    s.x = s.fromX + (s.toX - s.fromX) * t;
    s.y = s.fromY + (s.toY - s.fromY) * t;
    s.height = Math.sin(t * Math.PI) * 70 * s.size;
    if (t < 1) return;
    enemiesNear(s.x, s.y, s.radius, (e) => hitEnemy(e, s.damage, { fromX: s.x, fromY: s.y, knockback: 90 }));
    burst(s.x, s.y - 10, 18, 'ff9030', 230);
    burst(s.x, s.y - 10, 10, 'ffe27a', 160);
    ring(s.x, s.y, s.radius, '#ff9030', 0.28, 12);
    ring(s.x, s.y, s.radius * 0.7, '#fff0a0', 0.2, 8);
    playSound('explosion', { volume: s.size, pitch: s.size < 1 ? 1.4 : 1 });
    shake(s.size * 3);
    for (let i = 0; i < s.mini; i++) {
      const angle = i / s.mini * Math.PI * 2 + random(0, 1);
      const distance = s.radius * 1.3;
      throwPresent(s, s.x + Math.cos(angle) * distance, s.y + Math.sin(angle) * distance,
        { damage: s.damage * 0.5, radius: s.radius * 0.65, mini: 0, size: 0.6 });
    }
  },

  wreath(s, dt) {
    const { player } = run;
    if (s.phase === 'out') {
      const t = Math.min(1, s.age / 0.55);
      const distance = s.range * (1 - (1 - t) ** 2);
      s.x = s.startX + Math.cos(s.angle) * distance;
      s.y = s.startY + Math.sin(s.angle) * distance;
      if (t >= 1) s.phase = 'hover';
    } else if (s.phase === 'hover') {
      s.hover -= dt;
      if (s.hover <= 0) { s.phase = 'back'; s.speed = 100; }
    } else {
      const dx = player.x - s.x;
      const dy = player.y - s.y;
      const distance = Math.hypot(dx, dy) || 1;
      s.speed = Math.min(620, s.speed + 900 * dt);
      s.x += dx / distance * s.speed * dt;
      s.y += dy / distance * s.speed * dt;
      if (distance < 20) s.done = true;
    }
    enemiesNear(s.x, s.y, 20 * s.size, (e) => {
      if (mayHit(s, e, 0.35)) hitEnemy(e, s.damage, { fromX: s.x, fromY: s.y, knockback: 25 });
    });
  },
};

export function updateWeapons(dt) {
  for (const weapon of run.weapons) behaviours[weapon.info.behaviour](weapon, dt);
  for (const shot of run.shots) {
    shot.age += dt;
    move[shot.kind](shot, dt);
  }
  run.shots = run.shots.filter((s) => !s.done && s.age < s.life);
}

// ---------- Drawing ----------
function drawTurned(name, x, y, angle, size = 1, flipY = 1) {
  const { image, w, h } = sprites[name];
  ctx.save();
  ctx.translate(snap(x), snap(y));
  ctx.rotate(angle);
  ctx.scale(1, flipY);
  ctx.drawImage(image, -w * size / 2, -h * size / 2, w * size, h * size);
  ctx.restore();
}

function shadow(x, y, radius) {
  ctx.fillStyle = 'rgba(10, 14, 40, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawShot(s) {
  const x = s.x - camera.x;
  const y = s.y - camera.y;
  if (s.kind === 'candy') drawTurned('shot_candy', x, y - LIFT, s.spin, s.size);
  if (s.kind === 'snowball') {
    shadow(x, y + s.radius * 0.5, s.radius);
    if (s.pull) {
      ctx.strokeStyle = 'rgba(230, 251, 255, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, s.radius * 2.6 * (1 - (s.age * 1.6) % 1), 0, Math.PI * 2);
      ctx.stroke();
    }
    drawTurned('snowball', x, y - s.radius * 0.3, s.age * 7 * Math.sign(s.vx || 1), s.radius / 39);
  }
  if (s.kind === 'sleigh') {
    shadow(x, y + 30, 70);
    drawTurned('sleigh', x, y - 10, s.angle, s.radius / 36, Math.cos(s.angle) < 0 ? -1 : 1);
  }
  if (s.kind === 'present') {
    shadow(s.toX - camera.x, s.toY - camera.y, s.radius * 0.35 * Math.min(1, s.age / s.life + 0.3));
    drawTurned('shot_present', x, y - LIFT - s.height, s.age * 9, s.size);
  }
  if (s.kind === 'wreath') {
    shadow(x, y + 6, 16 * s.size);
    drawTurned('wreath', x, y - LIFT, s.age * 16, s.size);
  }
}

// Things that belong to Santa himself: the ice (under him)...
export function drawAuras(time) {
  const weapon = run.weapons.find((w) => w.info.behaviour === 'ice');
  if (!weapon) return;
  const x = run.player.x - camera.x;
  const y = run.player.y - camera.y;
  const radius = weaponStat(weapon, 'radius');
  ctx.fillStyle = 'rgba(120, 205, 255, 0.24)';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(205, 243, 255, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(230, 251, 255, 0.85)';
  for (let i = 0; i < 14; i++) { // ice crystals along the edge
    const angle = i / 14 * Math.PI * 2 + time * 0.25;
    const r = radius * (i % 2 ? 0.97 : 0.72);
    ctx.fillRect(snap(x + Math.cos(angle) * r) - 1, snap(y + Math.sin(angle) * r) - 4, 3, 7);
  }
}

// ...and the snowball he is building (in front of him)
export function drawCharging() {
  const weapon = run.weapons.find((w) => w.charging !== undefined);
  if (!weapon) return;
  const { player } = run;
  const size = weaponStat(weapon, 'radius') / 39 * Math.min(1, 0.2 + weapon.charging * 0.8);
  drawTurned('snowball', player.x - camera.x, player.y - camera.y - 66 - size * 30, weapon.charging * 9, size);
}
