// The editable JSON files (data), and everything about the current run (run).
export const data = {};
const FILES = ['assets', 'game', 'characters', 'weapons', 'trinkets', 'enemies', 'modifiers', 'achievements'];

export async function loadData() {
  // Always read fresh, so switching something on or off works right away
  const build = await fetch('data/build.json?t=' + Date.now(), { cache: 'no-store' });
  data.build = build.ok ? await build.json() : {};
  await Promise.all(FILES.map(async (name) => {
    const res = await fetch('data/' + name + '.json?v=' + window.GAME_VERSION);
    if (!res.ok) throw new Error('Missing file: data/' + name + '.json');
    try {
      data[name] = await res.json();
    } catch (err) {
      throw new Error('Typing mistake in data/' + name + '.json: ' + err.message);
    }
    for (const key of Object.keys(data[name])) if (key.startsWith('_')) delete data[name][key];
  }));
}

export const random = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function pickWeighted(list, roll = Math.random()) {
  let left = roll * list.reduce((sum, item) => sum + item.weight, 0);
  for (const item of list) if ((left -= item.weight) < 0) return item;
  return list[list.length - 1];
}

export const run = { playing: false };

export const isHelper = (id) => !!data.modifiers[id].helper;

// Switches one on or off. Opposites, like half and double health, can't be on together.
export function toggleModifier(mods, id) {
  if (mods.includes(id)) return mods.filter((other) => other !== id);
  return [...mods.filter((other) => other !== data.modifiers[id].opposite), id];
}

// What the chosen modifiers do together
export function rulesFor(mods) {
  const rules = { gameSpeed: 1, enemies: 1, xp: 1, phaseSpeed: 1, enemyHealth: 1, enemyDamage: 1, oneHit: false, noGifts: false, score: 1 };
  for (const id of mods) {
    const { effects, score } = data.modifiers[id];
    for (const [name, value] of Object.entries(effects)) {
      if (value === true) rules[name] = true;
      else rules[name] *= value;
    }
    // Double damage is no extra challenge if one hit kills you anyway
    if (!(effects.enemyDamage && mods.some((other) => data.modifiers[other].effects.oneHit))) rules.score *= score;
  }
  return rules;
}

export function newRun(mode, mods = [], characterId = 'santa') {
  const character = data.characters[characterId];
  Object.assign(run, {
    mode,                       // 'normal' or 'arena'
    playing: true, paused: false, over: false, won: false,
    id: Date.now(), seed: Math.floor(Math.random() * 1e9),
    mods, rules: rulesFor(mods),
    time: 0,                    // what the clock shows
    ticks: 0,                   // the same, but runs faster with Double Speed
    goldenGifts: 0,             // opened before the last boss died
    testSpeed: 1, kills: 0,
    normalKills: 0,             // without bosses
    score: 0,
    level: 1, xp: 0, pendingChoices: 0, passives: 0,
    character,
    player: { x: 0, y: 0, hp: 0, radius: character.radius, left: false, moving: false, time: 0, hurt: 0 },
    weapons: [], trinkets: [], boosts: [], stats: {},
    enemies: [], shots: [], enemyShots: [], warnings: [], chains: [], swings: [], baubles: [], gifts: [],
    areas: new Set(),           // map areas that already got their presents
    seen: new Set(),            // enemy kinds that have appeared
    spawnTimer: 0,
    bossesSent: 0, extraBosses: 0, blizzard: 0, winIn: 0, bossTurn: 0,
    god: false, autoSpawn: mode === 'normal', freezeEnemies: false,
  });
  addWeapon(character.startingWeapon);
  updateStats();
  run.player.hp = run.stats.maxHp;
}

// The minute that decides which enemies and bosses come and how strong they are
export const minutes = () => run.time / 60 * run.rules.phaseSpeed;

export function addWeapon(id) { run.weapons.push({ id, level: 1, info: data.weapons[id], timer: 0.4 }); }
export function addTrinket(id) { run.trinkets.push({ id, level: 1, info: data.trinkets[id] }); }

// (base + additions) x trinkets x extra levels x boosts
export function updateStats() {
  const { stats, passivePerLevel } = run.character;
  for (const name of Object.keys(stats)) {
    let add = 0;
    let multiply = 1;
    for (const { info, level } of run.trinkets) {
      if (info.stat !== name) continue;
      if (info.mode === 'add') add += info.levels[level - 1];
      else multiply *= 1 + info.levels[level - 1];
    }
    const passive = (passivePerLevel[name] || 0) * run.passives;
    multiply *= name === 'cooldown' ? Math.max(0.5, 1 + passive) : 1 + passive;
    for (const boost of run.boosts) if (boost.stat === name) multiply *= boost.multiply;
    run.stats[name] = (stats[name] + add) * multiply;
  }
  run.stats.defence = Math.min(run.stats.defence, data.game.defenceCap);
}

// One number of an ability at its level, with Santa's stats included
const SCALED_BY = {
  damage: 'damage', cooldown: 'cooldown', charge: 'cooldown',
  radius: 'area', width: 'area', size: 'area', range: 'area',
};
export function weaponStat(weapon, name) {
  const value = weapon.info[name];
  const base = Array.isArray(value) ? value[weapon.level - 1] : value;
  return SCALED_BY[name] ? base * run.stats[SCALED_BY[name]] : base;
}
export const maxLevel = (item) => (item.info || item).levels?.length || 10;
