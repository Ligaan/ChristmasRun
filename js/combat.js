// Everything that deals or takes damage goes through here.
import { data, run, random } from './state.js';
import { playSound } from './audio.js';
import { burst, number, shake, flashScreen } from './effects.js';
import { trackKill } from './achievements.js';
import { dropBaubles } from './pickups.js';

// --- Finding enemies quickly, even with hundreds of them ---
const GRID = 64;
const grid = new Map();
const cellKey = (x, y) => Math.floor(x / GRID) * 65536 + Math.floor(y / GRID);

export function rebuildGrid() {
  grid.clear();
  for (const enemy of run.enemies) {
    const key = cellKey(enemy.x, enemy.y);
    const cell = grid.get(key);
    if (cell) cell.push(enemy);
    else grid.set(key, [enemy]);
  }
}

export function enemiesNear(x, y, radius, action) {
  const reach = radius + 40;
  for (let gx = Math.floor((x - reach) / GRID); gx <= Math.floor((x + reach) / GRID); gx++) {
    for (let gy = Math.floor((y - reach) / GRID); gy <= Math.floor((y + reach) / GRID); gy++) {
      const cell = grid.get(gx * 65536 + gy);
      if (!cell) continue;
      for (const enemy of cell) {
        if (enemy.dead || enemy.hidden || enemy.asleep) continue;
        const dx = enemy.x - x;
        const dy = enemy.y - y;
        const limit = radius + enemy.radius;
        if (dx * dx + dy * dy < limit * limit) action(enemy, Math.hypot(dx, dy) || 0.01);
      }
    }
  }
}

export function closestEnemies(count = 1) {
  const { x, y } = run.player;
  const list = run.enemies.filter((e) => e.visible && !e.dead);
  for (const e of list) e.distance = (e.x - x) ** 2 + (e.y - y) ** 2;
  return list.sort((a, b) => a.distance - b.distance).slice(0, count);
}

// --- Damage ---
// After a long fight a boss gets tired and takes more and more damage, so a
// weak build doesn't get stuck. Only time in which you really hit him counts.
function tiredness(boss) {
  const { afterSeconds, extraPerMinute } = data.game.tiredBoss;
  return 1 + Math.max(0, boss.fought - afterSeconds) / 60 * extraPerMinute;
}

export function hitEnemy(enemy, amount, { fromX, fromY, knockback = 0, quiet = false } = {}) {
  if (enemy.dead) return;
  const critical = Math.random() < 0.08;
  let damage = amount * random(0.9, 1.1) * (critical ? 1.6 : 1);
  if (enemy.armor) damage *= 1 - enemy.armor;
  if (enemy.info.boss) { damage *= tiredness(enemy); enemy.lastHit = run.ticks; }
  enemy.hp -= damage;
  enemy.flash = 0.09;
  if (knockback && fromX !== undefined) {
    const dx = enemy.x - fromX;
    const dy = enemy.y - fromY;
    const distance = Math.hypot(dx, dy) || 1;
    const force = knockback * (1 - enemy.info.knockbackResist);
    enemy.pushX += dx / distance * force;
    enemy.pushY += dy / distance * force;
  }
  number(enemy.x, enemy.y - (enemy.info.boss ? 90 : 46), Math.max(1, Math.round(damage)), critical ? '#ffd84a' : '#ffffff');
  if (!quiet) {
    burst(enemy.x, enemy.y - 20, 3, enemy.info.dieColor, 70);
    playSound('enemy_hit', { gap: 0.07, volume: 0.6 });
  }
  if (enemy.hp <= 0) killEnemy(enemy);
}

let bossDied = () => {};
export const onBossDeath = (action) => { bossDied = action; };

export function killEnemy(enemy, reward = true) {
  if (enemy.dead) return;
  enemy.dead = true;
  if (!reward) return;
  run.kills++;
  run.score += enemy.info.score * run.rules.score;
  burst(enemy.x, enemy.y - 20, 14, enemy.info.dieColor, 150);
  playSound(enemy.info.dieSound, { gap: 0.06 });
  trackKill(enemy);
  if (enemy.info.boss) bossDied(enemy);
  else dropBaubles(enemy);
}

// force: big hits that never get lost in the short pause after another hit
export function hurtPlayer(amount, force = false) {
  const { player, stats } = run;
  if (run.god || run.over || (player.safe > 0 && !force)) return;
  const { enemyDamage, oneHit } = run.rules;
  const damage = oneHit ? Math.ceil(player.hp) : Math.max(1, amount * enemyDamage * (1 - stats.defence));
  player.hp -= damage;
  player.hurt = 0.15;
  player.safe = 0.25; // a tiny pause, so a crowd can't kill you in one frame
  number(player.x, player.y - 60, '-' + Math.round(damage), '#ff5a5a');
  burst(player.x, player.y - 24, 6, 'c02a35', 100);
  shake(3);
  flashScreen(0.35);
  playSound('hurt', { gap: 0.12 });
}

export function healPlayer(amount, show = true) {
  const { player, stats } = run;
  if (player.hp <= 0) return; // too late
  const healed = Math.min(amount, stats.maxHp - player.hp);
  player.hp += healed;
  if (show) number(player.x, player.y - 60, '+' + Math.round(healed), '#7dff9a');
}
