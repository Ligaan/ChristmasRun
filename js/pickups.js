// XP baubles and the presents lying around the map.
import { data, run, random, minutes, pick, pickWeighted, updateStats } from './state.js';
import { playSound } from './audio.js';
import { healPlayer } from './combat.js';
import { burst } from './effects.js';
import { hash, isFree } from './world.js';

export const MAP_REACH = 900; // how far around you the map is explored
let tell = () => {};
export const onMessage = (action) => { tell = action; };

// --- XP baubles ---
export function dropBaubles(enemy) {
  if (Math.random() > (data.game.xpDropChance ?? 1)) return;
  let left = Math.max(1, Math.round(enemy.info.xp * (1 + data.game.difficulty.xpPerMinute * enemy.minute)));
  const kinds = data.game.xpBaubles;
  const top = kinds.length - 1;
  // Only the last kind can be worth any amount; the others have fixed values
  if (left >= kinds[top].value) { addBauble(enemy.x, enemy.y, top, left); return; }
  let pieces = 0;
  for (let i = top - 1; i >= 0; i--) {
    while (left >= kinds[i].value && pieces < 5) {
      addBauble(enemy.x + random(-14, 14), enemy.y + random(-10, 10), i, kinds[i].value);
      left -= kinds[i].value;
      pieces++;
    }
  }
}

function colorFor(value) {
  let kind = 0;
  data.game.xpBaubles.forEach((k, i) => { if (value >= k.value) kind = i; });
  return kind;
}

export function addBauble(x, y, kind, value) {
  // Too many on the ground? The one furthest away moves into this one.
  if (run.baubles.length > 320) {
    const { player } = run;
    let far = 0;
    let farthest = -1;
    run.baubles.forEach((b, i) => {
      const distance = Math.abs(b.x - player.x) + Math.abs(b.y - player.y);
      if (distance > far) { far = distance; farthest = i; }
    });
    value += run.baubles[farthest].value;
    run.baubles.splice(farthest, 1);
    kind = colorFor(value);
  }
  run.baubles.push({ x, y, kind, value, age: random(0, 3), flying: false, speed: 0 });
}

export function updateBaubles(dt) {
  const { player, stats } = run;
  for (const b of run.baubles) {
    b.age += dt;
    const dx = player.x - b.x;
    const dy = player.y - b.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (!b.flying && distance < stats.pickupRange) { b.flying = true; b.speed = -140; } // small hop away first
    if (!b.flying) continue;
    b.speed = Math.min(900, b.speed + 1100 * dt);
    b.x += dx / distance * b.speed * dt;
    b.y += dy / distance * b.speed * dt;
    if (distance < 16 + b.speed * dt && b.speed > 0) {
      b.done = true;
      run.xp += b.value * stats.xpGain * run.rules.xp;
      playSound('xp', { pitch: 1 + b.kind * 0.12, gap: 0.04 });
    }
  }
  run.baubles = run.baubles.filter((b) => !b.done);
}

// --- Presents ---
export function dropGift(x, y, kind, always = false) {
  if (run.rules.noGifts && !always) return; // Presentless Night
  run.gifts.push({ x, y, kind, age: 0 });
}

// Each map area gets its presents once, the first time you come near it
export function exploreMap() {
  const { areaSize, chance, weights } = data.game.mapGifts;
  const { player } = run;
  const range = Math.ceil(MAP_REACH / areaSize);
  const ax = Math.floor(player.x / areaSize);
  const ay = Math.floor(player.y / areaSize);
  for (let y = ay - range; y <= ay + range; y++) {
    for (let x = ax - range; x <= ax + range; x++) {
      const key = x + ',' + y;
      if (run.areas.has(key)) continue;
      const middle = Math.hypot((x + 0.5) * areaSize - player.x, (y + 0.5) * areaSize - player.y);
      if (middle > MAP_REACH) continue;
      run.areas.add(key);
      if (run.mode !== 'normal' || hash(x, y, 50) > chance) continue;
      const kinds = Object.entries(weights).map(([kind, weight]) => ({ kind, weight }));
      const { kind } = pickWeighted(kinds, hash(x, y, 51));
      for (let i = 0; i < 12; i++) { // look for a spot that isn't under a tree
        const gx = (x + 0.1 + hash(x, y, 60 + i) * 0.8) * areaSize;
        const gy = (y + 0.1 + hash(x, y, 80 + i) * 0.8) * areaSize;
        if (Math.hypot(gx, gy) < 150 || !isFree(gx, gy, 34)) continue;
        dropGift(gx, gy, kind);
        break;
      }
    }
  }
}

export function updateGifts(dt) {
  const { player } = run;
  for (const gift of run.gifts) {
    gift.age += dt;
    if (Math.hypot(gift.x - player.x, gift.y - player.y) < 30) {
      gift.done = true;
      openGift(gift);
    }
  }
  run.gifts = run.gifts.filter((g) => !g.done);

  const before = run.boosts.length;
  for (const boost of run.boosts) boost.left -= dt;
  run.boosts = run.boosts.filter((b) => b.left > 0);
  if (run.boosts.length !== before) updateStats();
}

function openGift({ x, y, kind }) {
  playSound('gift_open');
  burst(x, y - 14, 24, pick(['f0bd3c', 'e2574a', '63b56a']), 180);
  if (kind === 'health') {
    healPlayer(run.stats.maxHp * data.game.mapGifts.healPart);
  } else if (kind === 'boost') {
    const info = pick(data.game.boosts);
    const active = run.boosts.find((b) => b.stat === info.stat);
    if (active) active.left = info.seconds;
    else run.boosts.push({ ...info, left: info.seconds });
    updateStats();
    tell(info.name + '!');
  } else if (kind === 'magnet') {
    for (const b of run.baubles) if (!b.flying) { b.flying = true; b.speed = 0; }
    tell('All XP comes to you!');
  } else if (kind === 'upgrade') {
    if (!run.won && !run.winIn) run.goldenGifts++; // see the achievement for winning without them
    run.pendingChoices++;
    tell('Free upgrade!');
  }
}
