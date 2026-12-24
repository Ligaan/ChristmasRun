// Boss fights. A boss is an entry in data/enemies.json with "boss": true and a
// list of moves. Each move there has a "type": one of the functions below.
import { data, run, random, pick } from './state.js';
import { view } from './view.js';
import { playSound } from './audio.js';
import { hurtPlayer, onBossDeath } from './combat.js';
import { burst, ring, shake } from './effects.js';
import { warn, blast, lob, shoot } from './hazards.js';
import { addBauble, dropGift } from './pickups.js';
import { makeEnemy } from './enemies.js';

let tell = () => {};
export const onBossMessage = (action) => { tell = action; };

const aim = (e) => Math.atan2(run.player.y - e.y, run.player.x - e.x);
const later = (e, delay, action) => e.tasks.push({ delay, action });
const isAngry = (e) => e.info.angry && e.hp < e.maxHp * e.info.angry.below;

// ---------- Moves ----------
// Every move gets the boss (e) and its settings (m), and returns how many
// seconds the boss is busy with it.
const moves = {
  // Hits everything around the boss
  circle(e, m) {
    blast({ shape: 'circle', x: e.x, y: e.y, radius: m.radius * e.size, time: m.warning, damage: m.damage, owner: e, follow: true, color: 'd6e1f4', sound: 'whip' });
    return m.warning + 0.25;
  },

  // A wide swing in front of the boss
  cone(e, m) {
    blast({ shape: 'cone', x: e.x, y: e.y, radius: m.radius, angle: aim(e), arc: m.degrees * Math.PI / 180, time: m.warning, damage: m.damage, owner: e, color: 'e2574a', sound: 'whip' });
    return m.warning + 0.25;
  },

  // Storms down a marked line, "times" times in a row
  charge(e, m) {
    const one = m.warning + m.length / m.speed + 0.3;
    for (let i = 0; i < m.times; i++) {
      later(e, i * one, () => {
        const angle = aim(e);
        warn({
          shape: 'line', x: e.x, y: e.y, angle, length: m.length, width: m.width, time: m.warning, owner: e,
          then() {
            e.dash = { x: Math.cos(angle) * m.speed, y: Math.sin(angle) * m.speed, left: m.length / m.speed, damage: m.damage };
            playSound('charge');
          },
        });
      });
    }
    return one * m.times;
  },

  // Throws bombs at and around you
  lobs(e, m) {
    for (let i = 0; i < m.count; i++) {
      later(e, i * 0.18, () => {
        const spread = i === 0 ? 0 : m.spread;
        lob(e, run.player.x + random(-spread, spread), run.player.y + random(-spread, spread), { damage: m.damage, radius: m.radius, time: m.warning, sprite: m.sprite, owner: e });
        playSound('enemy_throw', { pitch: 0.8 });
      });
    }
    return 0.5;
  },

  // A fan of shots with gaps between them
  fan(e, m) {
    later(e, 0.45, () => fan(e, m.count, m.degrees, m.speed, m.damage, m.sprite));
    return 0.7;
  },

  // Rows of toy soldiers march across the screen. Slip through the gaps!
  march(e, m) {
    const sideways = view.w > view.h || Math.random() < 0.5;
    for (let row = 0; row < m.rows; row++) {
      later(e, row * m.pause, () => marchRow(e, m, sideways, Math.random() < 0.5 ? -1 : 1));
    }
    playSound('drum', { pitch: 0.8 });
    tell('The toy soldiers are marching!');
    return 0.9;
  },

  // Vanishes in the snow. Glowing eyes show where the next jump lands.
  pounce(e, m) {
    e.hidden = true;
    run.blizzard = 1;
    burst(e.x, e.y - 30, 30, 'd6e1f4', 220);
    playSound('hiss');
    const one = m.warning + 0.55;
    for (let i = 0; i < m.times; i++) {
      later(e, 0.5 + i * one, () => {
        e.hidden = true;
        blast({
          shape: 'circle', x: run.player.x, y: run.player.y, radius: m.radius, time: m.warning, damage: m.damage, owner: e, eyes: true, color: 'd6e1f4', power: 5,
          after(w) {
            e.x = w.x;
            e.y = w.y;
            e.hidden = false;
            e.pose = 0.4;
            e.touch = 0.5; // the landing itself is the hit
          },
        });
      });
    }
    return 0.5 + one * m.times;
  },

  // A chain that drags you to the boss if it catches you
  chain(e, m) {
    blast({
      shape: 'line', x: e.x, y: e.y, angle: aim(e), length: m.length, width: m.width, time: m.warning, damage: 0, owner: e, color: '9ba8c4', sound: 'chain', power: 2,
      after(w) {
        run.chains.push({ x: w.x, y: w.y, angle: w.angle, length: w.length, left: 0.3 });
        if (!w.caught) return;
        hurtPlayer(m.damage, true);
        run.player.dragged = { x: e.x, y: e.y, left: 0.45, speed: m.dragSpeed };
      },
    });
    return m.warning + 0.4;
  },

  // Calls in normal enemies from outside the screen
  summon(e, m) {
    playSound('boss_roar', { pitch: 1.3 });
    ring(e.x, e.y, 160, '#e2574a', 0.6, 6);
    for (let i = 0; i < m.count; i++) {
      const angle = i / m.count * Math.PI * 2;
      const reach = Math.hypot(view.w, view.h) / 2 + 60;
      makeEnemy(m.enemy, run.player.x + Math.cos(angle) * reach, run.player.y + Math.sin(angle) * reach);
    }
    return 0.7;
  },

  // Dark Santa: the one ability of yours that he picked for this fight
  ability(e, m) {
    return darkAbilities[e.ability](e, m) ?? 0.8;
  },
};

function fan(e, count, degrees, speed, damage, sprite, extra = {}) {
  const middle = aim(e);
  for (let i = 0; i < count; i++) {
    const angle = middle + (count > 1 ? (i / (count - 1) - 0.5) * degrees * Math.PI / 180 : 0);
    shoot({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, damage, sprite, radius: 8, spin: 12, turned: angle, ...extra });
  }
  playSound('enemy_throw');
}

function marchRow(e, m, sideways, way) {
  const { player } = run;
  const across = (sideways ? view.h : view.w) + 80;
  const travel = (sideways ? view.w : view.h) / 2 + 80;
  const step = 50;
  const wave = 420; // one gap in every stretch of this many pixels
  const gapAt = random(0, wave);
  for (let at = -across / 2; at <= across / 2; at += step) {
    const place = ((at + across / 2 + gapAt) % wave);
    if (place < m.gap) continue;
    const x = sideways ? player.x - way * travel : player.x + at;
    const y = sideways ? player.y + at : player.y - way * travel;
    shoot({
      x, y, vx: sideways ? way * m.speed : 0, vy: sideways ? 0 : way * m.speed,
      damage: m.damage, sprite: 'toy_soldier', walks: true, through: true, radius: 12, life: travel * 2 / m.speed, owner: e,
    });
  }
}

// ---------- Dark Santa's version of your abilities ----------
const darkAbilities = {
  candy(e, m) {
    for (let i = 0; i < 4; i++) later(e, i * 0.28, () => fan(e, 3, 34, 250, m.damage, 'shot_dark_candy'));
    return 1.2;
  },
  snowball(e, m) {
    const angle = aim(e);
    warn({
      shape: 'line', x: e.x, y: e.y, angle, length: 620, width: 90, time: 1.1, owner: e,
      then: () => {
        shoot({ x: e.x, y: e.y, vx: Math.cos(angle) * 300, vy: Math.sin(angle) * 300, damage: m.damage * 1.5, sprite: 'snowball', radius: 38, size: 1.05, spin: 8, through: true, dark: true, life: 3 });
        playSound('snow_roll');
      },
    });
    return 1.4;
  },
  hoho(e, m) {
    for (const [i, radius] of [130, 210].entries()) {
      later(e, i * 0.75, () => blast({ shape: 'circle', x: e.x, y: e.y, radius, time: 0.95, damage: m.damage * 1.2, owner: e, follow: true, color: 'b060ff', sound: 'hoho', power: 5 }));
    }
    return 1.9;
  },
  ice(e, m) { // the slowing ice itself is always there, see updateBoss
    for (let i = 0; i < 3; i++) lob(e, run.player.x + random(-110, 110) * (i > 0), run.player.y + random(-110, 110) * (i > 0), { damage: m.damage, radius: 62, time: 1.15, sprite: 'shot_snow', size: 1.6, owner: e });
    playSound('ice');
    return 0.6;
  },
  sleigh(e, m) {
    const angle = random(0, Math.PI * 2);
    const half = Math.hypot(view.w, view.h) / 2 + 120;
    const x = run.player.x - Math.cos(angle) * half;
    const y = run.player.y - Math.sin(angle) * half;
    warn({
      shape: 'line', x, y, angle, length: half * 2, width: 84, time: 1.2, owner: e,
      then: () => shoot({ x, y, vx: Math.cos(angle) * 720, vy: Math.sin(angle) * 720, damage: m.damage * 1.5, sprite: 'sleigh', radius: 34, long: 55, turned: angle, through: true, dark: true, life: half * 2 / 720 }),
    });
    playSound('sleigh', { pitch: 0.7 });
    return 0.9;
  },
  presents(e, m) {
    for (let i = 0; i < 6; i++) {
      later(e, i * 0.16, () => lob(e, run.player.x + random(-150, 150) * (i > 0), run.player.y + random(-150, 150) * (i > 0), { damage: m.damage * 1.2, radius: 60, time: 1.1, sprite: 'shot_present', owner: e }));
    }
    return 1;
  },
  wreath(e, m) {
    for (const turn of [-0.5, 0, 0.5]) { // flies out, slows down and comes back
      const angle = aim(e) + turn;
      const speed = 420;
      shoot({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ax: -Math.cos(angle) * speed * 0.9, ay: -Math.sin(angle) * speed * 0.9, damage: m.damage, sprite: 'wreath', radius: 18, spin: 15, through: true, dark: true, life: 2.2 });
    }
    playSound('wreath');
    return 0.8;
  },
};

// ---------- During the fight ----------
export function startBoss(e) {
  Object.assign(e, { tasks: [], busy: 0, pose: 0, dash: null, hidden: false, cooldown: 2.5, stolen: 0, loot: [], lastMove: null });
  // Only abilities that have a dark version can be picked
  e.ability = pick(Object.keys(data.weapons).filter((id) => darkAbilities[data.weapons[id].behaviour]).map((id) => data.weapons[id].behaviour));
  tell(e.info.name + (e.info.arrives ? ' ' + e.info.arrives : ' is here'));
  playSound('boss_roar');
  shake(6);
}

// Returns how fast the boss walks towards its goal right now
export function updateBoss(e, dt, distance) {
  const { info } = e;
  e.pose -= dt;
  for (const task of [...e.tasks]) {
    task.delay -= dt;
    if (task.delay > 0) continue;
    e.tasks.splice(e.tasks.indexOf(task), 1);
    task.action();
  }

  if (e.dash) {
    const part = Math.min(dt, e.dash.left);
    e.x += e.dash.x * part;
    e.y += e.dash.y * part;
    e.left = e.dash.x < 0;
    e.pose = 0.1;
    if (distance < e.radius + run.player.radius + 4 && !e.dash.hit) { e.dash.hit = true; hurtPlayer(e.dash.damage, true); }
    burst(e.x, e.y, 1, 'd6e1f4', 90);
    e.dash.left -= dt;
    if (e.dash.left <= 0) e.dash = null;
    return 0;
  }

  if (info.steals) steal(e, dt);
  if (info.moves.some((m) => m.type === 'ability') && isAngry(e)) darkIce(e, dt, distance);

  if (!e.angry && isAngry(e)) {
    e.angry = true;
    const usesAbility = info.moves.find((m) => m.type === 'ability');
    tell(usesAbility ? info.name + ' uses ' + Object.values(data.weapons).find((w) => w.behaviour === e.ability).name + '!' : info.name + ' is furious!');
    playSound('boss_roar', { pitch: 1.15 });
    ring(e.x, e.y, 200, '#ff3a3a', 0.6, 10);
    shake(6);
  }

  if (e.busy > 0) { e.busy -= dt; return 0; }
  if (e.hidden) e.hidden = false;
  e.cooldown -= dt;
  if (e.cooldown <= 0 && e.visible) {
    const options = info.moves.filter((m) => (!m.onlyAngry || e.angry) && (m !== e.lastMove || info.moves.length === 1));
    const move = pick(options);
    e.lastMove = move;
    e.busy = moves[move.type](e, move);
    e.pose = Math.min(e.busy, 0.9);
    e.cooldown = info.rest * (e.angry ? info.angry.rest : 1);
  }
  return e.angry ? info.angry.speed : 1;
}

// The Gift Thief grabs XP and presents, and grows with everything he takes
function steal(e, dt) {
  e.look = (e.look || 0) - dt;
  if (e.look <= 0) {
    e.look = 0.4;
    let best = 320;
    e.goal = null;
    if (Math.hypot(run.player.x - e.x, run.player.y - e.y) > 130) {
      for (const thing of [...run.gifts, ...run.baubles]) {
        const d = Math.hypot(thing.x - e.x, thing.y - e.y);
        if (d < best && !thing.flying) { best = d; e.goal = thing; }
      }
    }
  }
  if (e.goal?.done) e.goal = null;
  const reach = e.info.steals.reach * e.size;
  let took = 0;
  for (const b of run.baubles) {
    if (b.flying || Math.hypot(b.x - e.x, b.y - e.y) > reach) continue;
    b.done = true;
    e.stolen += b.value;
    took++;
  }
  for (const g of run.gifts) {
    if (Math.hypot(g.x - e.x, g.y - e.y) > reach) continue;
    g.done = true;
    e.loot.push(g.kind);
    took += 4;
  }
  if (!took) return;
  run.baubles = run.baubles.filter((b) => !b.done);
  run.gifts = run.gifts.filter((g) => !g.done);
  e.size = Math.min(e.info.steals.maxSize, e.size + took * e.info.steals.growth);
  e.radius = e.info.radius * e.size;
  burst(e.x, e.y - 50, 4, 'f0bd3c', 120);
  playSound('xp', { pitch: 0.6 });
}

function darkIce(e, dt, distance) {
  if (e.ability !== 'ice') return;
  e.iceRadius = 150;
  if (distance > e.iceRadius) return;
  run.player.slowed = 0.2;
  e.iceTick = (e.iceTick || 0) - dt;
  if (e.iceTick <= 0) { e.iceTick = 0.6; hurtPlayer(e.damage * 0.2); }
}

onBossDeath((e) => {
  const { info } = e;
  const pieces = 14;
  const each = Math.round((info.xp + e.stolen) / pieces);
  const top = data.game.xpBaubles.length - 1;
  for (let i = 0; i < pieces; i++) {
    const angle = i / pieces * Math.PI * 2;
    const distance = random(30, 110);
    addBauble(e.x + Math.cos(angle) * distance, e.y + Math.sin(angle) * distance, top, each);
  }
  [...info.drops, ...e.loot].forEach((kind, i) => {
    const angle = i * 2.4;
    const distance = 40 + i * 14;
    dropGift(e.x + Math.cos(angle) * distance, e.y + Math.sin(angle) * distance, kind);
  });
  for (let i = 0; i < 4; i++) ring(e.x, e.y, 90 + i * 60, i % 2 ? '#ffe27a' : '#ffffff', 0.4 + i * 0.15, 10);
  burst(e.x, e.y - 40, 60, info.dieColor, 320);
  shake(9);
  playSound('explosion');
  run.enemyShots = [];
  run.chains = [];
  run.blizzard = 0;
  tell(info.name + ' is defeated!');
  if (e.id === data.game.winBoss && run.mode === 'normal' && !run.won) run.winIn = 2.2;
});
