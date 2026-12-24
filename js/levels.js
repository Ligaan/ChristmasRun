// Levelling up and which upgrades you can choose from.
import { data, run, addWeapon, addTrinket, updateStats, maxLevel } from './state.js';

export function xpNeeded(level = run.level) {
  const { first, step, curve, steep = 0 } = data.game.levels;
  return Math.round(first + step * level + curve * level ** 2 + steep * level ** 3);
}

export function checkLevelUp() {
  while (run.xp >= xpNeeded()) {
    run.xp -= xpNeeded();
    run.level++;
    run.pendingChoices++;
  }
}

function shuffled(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function optionsFor(kind, owned, all, slots) {
  const list = owned.filter((o) => o.level < maxLevel(o)).map((o) => ({ kind, id: o.id, info: o.info, level: o.level + 1 }));
  if (owned.length < slots) {
    for (const [id, info] of Object.entries(all)) {
      if (!owned.some((o) => o.id === id)) list.push({ kind, id, info, level: 1 });
    }
  }
  return shuffled(list);
}

// Two abilities and one trinket if possible, otherwise whatever is left.
// An empty list means everything is maxed.
export function makeChoices() {
  const { slots } = data.game;
  const weapons = optionsFor('weapon', run.weapons, data.weapons, slots.weapons);
  const trinkets = optionsFor('trinket', run.trinkets, data.trinkets, slots.trinkets);
  const choices = [...weapons.splice(0, 2), ...trinkets.splice(0, 1)];
  const rest = [...weapons, ...trinkets];
  while (choices.length < 3 && rest.length) choices.push(rest.shift());
  if (choices.length && choices.length < 3) choices.push({ kind: 'passive', level: run.passives + 1, info: { name: 'Santa Training', icon: 'icon_santa' } });
  return choices;
}

export function applyChoice(choice) {
  const hpBefore = run.stats.maxHp;
  if (choice.kind === 'passive') run.passives++;
  else {
    const owned = choice.kind === 'weapon' ? run.weapons : run.trinkets;
    const item = owned.find((o) => o.id === choice.id);
    if (item) item.level++;
    else if (choice.kind === 'weapon') addWeapon(choice.id);
    else addTrinket(choice.id);
  }
  updateStats();
  run.player.hp += Math.max(0, run.stats.maxHp - hpBefore); // extra health comes filled
}

// --- Text on the upgrade cards ---
const LABELS = {
  damage: 'Damage', cooldown: 'Cooldown', count: 'Amount', pierce: 'Hits', radius: 'Size', charge: 'Charge time',
  range: 'Range', knockback: 'Push', slow: 'Slow', width: 'Width', size: 'Size',
};
const show = (name, v) => name === 'slow' ? Math.round(v * 100) + '%' : name === 'size' ? Math.round(v * 100) + '%'
  : name === 'cooldown' || name === 'charge' ? v + 's' : v;

export function describe(choice) {
  const { kind, info, level } = choice;
  if (kind === 'passive') return ['A tiny bit better at everything'];
  if (kind === 'trinket') {
    const value = (v) => (info.mode === 'add' && info.stat === 'regen' ? '+' + v + '/s' : (v > 0 ? '+' : '') + Math.round(v * 100) + '%');
    const now = info.levels[level - 1];
    return [info.description, level > 1 ? value(info.levels[level - 2]) + ' > ' + value(now) : value(now)];
  }
  if (level === 1) return [info.description];
  if (level === 10) return ['MAX: ' + info.maxText];
  const lines = [];
  for (const [name, label] of Object.entries(LABELS)) {
    if (!Array.isArray(info[name])) continue;
    const before = info[name][level - 2];
    const after = info[name][level - 1];
    if (before !== after) lines.push(label + ' ' + show(name, before) + ' > ' + show(name, after));
  }
  return lines;
}
