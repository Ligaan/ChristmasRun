// The endless map: trees, rocks and houses, and what they block.
import { data, run, pickWeighted } from './state.js';
import { sprites } from './assets.js';

const CELL = 180; // at most one prop per cell, always inside it, so they never overlap
const cache = new Map();
let cacheRun = null;

export function hash(x, y, seed) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + run.seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// x is the middle of the prop, y is where it touches the ground
function propAt(cx, cy) {
  if (cacheRun !== run.id) { cache.clear(); cacheRun = run.id; }
  const key = cx + ',' + cy;
  let prop = cache.get(key);
  if (prop === undefined) {
    prop = null;
    const nearStart = cx >= -1 && cx <= 0 && cy >= -1 && cy <= 0;
    if (!nearStart && hash(cx, cy, 1) < data.game.propChance) {
      const info = pickWeighted(data.game.props, hash(cx, cy, 2));
      const { w, h } = sprites[info.sprite];
      prop = {
        prop: true, info,
        x: cx * CELL + w / 2 + Math.floor(hash(cx, cy, 3) * (CELL - w - 8)),
        y: cy * CELL + h + Math.floor(hash(cx, cy, 4) * (CELL - h - 8)),
      };
    }
    if (cache.size > 4000) cache.clear();
    cache.set(key, prop);
  }
  return prop;
}

export function propsIn(x0, y0, x1, y1, list = []) {
  for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      const prop = propAt(cx, cy);
      if (prop) list.push(prop);
    }
  }
  return list;
}

// Pushes a character out of props. Returns the push direction, or null.
const near = [];
export function blockByProps(who, radius) {
  near.length = 0;
  propsIn(who.x - 110, who.y - 60, who.x + 110, who.y + 100, near);
  let push = null;
  for (const { info, x, y } of near) {
    // Houses block with a box, everything else with a circle around the base
    const baseY = y - 5;
    let px = x;
    let py = baseY;
    let size = info.radius || 0;
    if (info.box) {
      px = Math.max(x - info.box[0] / 2, Math.min(who.x, x + info.box[0] / 2));
      py = Math.max(baseY - info.box[1], Math.min(who.y, baseY));
      size = 0;
    }
    let dx = who.x - px;
    let dy = who.y - py;
    let distance = Math.hypot(dx, dy);
    if (distance >= size + radius) continue;
    if (distance < 0.01) { dx = 0; dy = who.y > baseY - 20 ? 1 : -1; distance = 1; if (info.box) py = dy > 0 ? baseY : baseY - info.box[1]; }
    who.x = px + dx / distance * (size + radius);
    who.y = py + dy / distance * (size + radius);
    push = { x: dx / distance, y: dy / distance };
  }
  return push;
}

export function isFree(x, y, radius) {
  return !blockByProps({ x, y }, radius);
}
