// Tools for testing: the gallery (look at and listen to everything) and the
// controls of the test arena.
import { data, run, pick, rulesFor, addWeapon, addTrinket, updateStats, maxLevel } from './state.js';
import { sprites, spriteUrl } from './assets.js';
import { playSound, playMusic, stopMusic, quietMusic } from './audio.js';
import { openMenu, mainMenu } from './ui.js';
import { settings } from './save.js';
import { spawnGroup, spawnExtraBoss } from './enemies.js';
import { killEnemy } from './combat.js';
import { dropGift } from './pickups.js';
import { makeChoices, applyChoice } from './levels.js';
import { nextChoice } from './game.js';

const $ = (id) => document.getElementById(id);

// ---------- Gallery ----------
const usedBy = (group) => Object.entries(data[group]).map(([id, info]) => ({ id, sprite: info.sprite || info.icon, info }));
const spriteList = (test) => Object.keys(data.assets.sprites).filter(test).map((id) => ({ id, sprite: id }));
const isProp = (id) => data.game.props.some((p) => p.sprite === id) || id === 'decals' || id === 'ground';
const isItem = (id) => /^(shot_|dark_(?!santa)|xp|pickup_|snowball|wreath|sleigh|birch|chain_hook|ach_|mod_|boss_)/.test(id);

const TABS = {
  Santa: () => usedBy('characters'),
  Enemies: () => usedBy('enemies').filter((e) => !e.info.boss),
  Bosses: () => usedBy('enemies').filter((e) => e.info.boss),
  Abilities: () => usedBy('weapons'),
  Trinkets: () => usedBy('trinkets'),
  Items: () => spriteList(isItem),
  Map: () => spriteList(isProp),
  Sounds: null,
};

let timer = 0;
export function gallery(tab = 'Santa') {
  clearInterval(timer);
  const tabs = Object.keys(TABS).map((t) => `<button data-do="tab" data-tab="${t}" class="${t === tab ? 'on' : ''}">${t}</button>`).join('');
  let body;
  if (tab === 'Sounds') {
    const music = Object.entries(data.assets.music).map(([id, m]) => `<button data-do="music" data-id="${id}">${m.name}</button>`).join('');
    const sounds = Object.entries(data.assets.sounds).map(([id, kind]) => `<button data-do="sound" data-id="${id}">${id}<i>${kind}</i></button>`).join('');
    body = `<h3>Music</h3><div class="grid">${music}<button data-do="stop">Stop</button></div><h3>Sounds</h3><div class="grid">${sounds}</div>`;
  } else {
    body = TABS[tab]().map(({ id, sprite, info }) => `<div class="entry">
      <canvas data-sprite="${sprite}"></canvas>
      <div><b>${info?.name || id}</b><i>${id}${sprite === id ? '' : ' / ' + sprite}.png, ${sprites[sprite].w}x${sprites[sprite].h}, ${sprites[sprite].frames} frame(s)</i>
      ${info ? `<pre>${JSON.stringify(info, null, 1).replace(/\[\s+([^\]]*?)\s+\]/g, (m, t) => '[' + t.replace(/\s+/g, ' ') + ']').replace(/[{}"]/g, '').replace(/,\n/g, '\n')}</pre>` : ''}</div>
    </div>`).join('');
  }
  openMenu(`<div class="tabs">${button('back', 'Back')}${tabs}</div>${body}`, {
    back: () => { clearInterval(timer); playMusic(settings.track); mainMenu(); },
    tab: ({ tab: t }) => gallery(t),
    sound: ({ id }) => playSound(id),
    music: ({ id }) => { quietMusic(false); stopMusic(); playMusic(id); },
    stop: () => stopMusic(),
  }, 'gallery');

  let frame = 0;
  const animate = () => {
    for (const canvas of $('menu').querySelectorAll('canvas')) {
      const { image, w, h, frames } = sprites[canvas.dataset.sprite];
      if (canvas.width !== w) { canvas.width = w; canvas.height = h; const zoom = w > 90 ? 1 : 2; canvas.style.width = w * zoom + 'px'; }
      const c = canvas.getContext('2d');
      c.clearRect(0, 0, w, h);
      c.drawImage(image, (frame % frames) * w, 0, w, h, 0, 0, w, h);
    }
    frame++;
  };
  animate();
  timer = setInterval(animate, 200);
}
const button = (name, text) => `<button data-do="${name}">${text}</button>`;

// ---------- Test arena ----------
let arenaMods = null; // null: the ones chosen in the main menu
export function arena() {
  const options = (group) => Object.entries(data[group]).map(([id, info]) => `<option value="${id}">${info.name}</option>`).join('');
  // Dark Santa is listed once per stage: stage 1 is his first visit, and so on
  const enemyOptions = Object.entries(data.enemies).map(([id, info]) => (id === data.game.extraBoss.enemy
    ? Array.from({ length: 10 }, (_, i) => `<option value="${id}:${i + 1}">Stage ${i + 1}: ${info.name}</option>`).join('')
    : `<option value="${id}">${info.name}</option>`)).join('');
  $('debug').innerHTML = `
    <button id="d-toggle">Test tools</button>
    <div id="d-panel" class="menu">
      <div class="row"><select id="d-enemy">${enemyOptions}</select></div>
      <div class="row"><button data-n="1">Spawn 1</button><button data-n="10">10</button><button data-n="50">50</button></div>
      <label>Modifiers</label><div id="d-mods"></div><p id="d-modtext"></p>
      <label>Strength of minute <input id="d-minute" type="number" min="0" max="60" value="0"></label>
      <div class="row"><select id="d-item"><optgroup label="Abilities">${options('weapons')}</optgroup><optgroup label="Trinkets">${options('trinkets')}</optgroup></select></div>
      <div class="row"><button id="d-minus">Level -</button><button id="d-plus">Level +</button><button id="d-max">Max</button></div>
      <div class="row"><select id="d-gift">${Object.keys(data.game.mapGifts.weights).map((k) => `<option>${k}</option>`).join('')}</select><button id="d-drop">Drop</button></div>
      <div class="row"><button id="d-level">Level up</button><button id="d-heal">Heal</button><button id="d-clear">Kill all</button></div>
      <label class="check"><input type="checkbox" id="d-god">Can't be hurt</label>
      <label class="check"><input type="checkbox" id="d-freeze">Enemies stand still</label>
      <label>Play a normal run from minute <input id="d-from" type="number" min="0" max="90" value="15"></label>
      <label class="check"><input type="checkbox" id="d-build" checked>With a fitting build</label>
      <div class="row"><button id="d-start">Start</button><button id="d-stop">Stop</button></div>
      <div class="row"><button data-speed="1">Speed 1x</button><button data-speed="2">2x</button><button data-speed="4">4x</button></div>
    </div>`;
  // Buttons and lists must not keep the keyboard, or Space and Enter would press
  // them again while you play (that is how one cat became three)
  const release = () => { if (document.activeElement?.type !== 'number') document.activeElement?.blur(); };
  $('debug').onclick = (e) => { if (e.target.tagName !== 'SELECT' && e.target.tagName !== 'OPTION') release(); };
  $('debug').addEventListener('change', release);
  const minute = () => Number($('d-minute').value) || 0;
  $('d-toggle').onclick = () => { $('d-panel').hidden = !$('d-panel').hidden; };
  for (const b of $('debug').querySelectorAll('[data-n]')) {
    b.onclick = () => {
      const [id, stage] = $('d-enemy').value.split(':');
      if (!stage) spawnGroup(id, Number(b.dataset.n), minute());
      else for (let i = 0; i < Number(b.dataset.n); i++) spawnExtraBoss(Number(stage));
    };
  }

  // Modifiers can be switched during the fight. Your choice for normal runs in
  // the main menu stays as it is.
  const showMods = () => {
    $('d-mods').innerHTML = Object.entries(data.modifiers).map(([id, m]) =>
      `<button data-mod="${id}" class="${run.mods.includes(id) ? 'on' : ''}" aria-label="${m.name}" title="${m.name}"><img src="${spriteUrl(m.icon)}" alt=""></button>`).join('');
    $('d-modtext').textContent = run.mods.length ? run.mods.map((id) => data.modifiers[id].name).join(', ') : 'None';
    for (const b of $('d-mods').children) b.onclick = () => setMods(run.mods.includes(b.dataset.mod) ? run.mods.filter((id) => id !== b.dataset.mod) : [...run.mods, b.dataset.mod]);
  };
  const setMods = (mods) => {
    const minuteNow = run.time * run.rules.phaseSpeed;
    arenaMods = mods;
    run.mods = mods;
    run.rules = rulesFor(mods);
    run.time = minuteNow / run.rules.phaseSpeed; // stay in the same phase
    showMods();
  };
  if (arenaMods) setMods(arenaMods); // still on after a restart
  else showMods();

  const change = (amount) => {
    const id = $('d-item').value;
    const kind = data.weapons[id] ? 'weapons' : 'trinkets';
    const item = run[kind].find((i) => i.id === id);
    const top = maxLevel(data[kind][id]);
    if (!item && amount > 0) { // no slot limit here
      (kind === 'weapons' ? addWeapon : addTrinket)(id);
      if (amount > 1) run[kind].at(-1).level = top;
    } else if (item) {
      item.level = Math.min(top, item.level + amount);
      if (item.level < 1) run[kind] = run[kind].filter((i) => i !== item);
    }
    updateStats();
  };
  $('d-minus').onclick = () => change(-1);
  $('d-plus').onclick = () => change(1);
  $('d-max').onclick = () => change(99);
  $('d-drop').onclick = () => dropGift(run.player.x + 70, run.player.y, $('d-gift').value, true);
  $('d-level').onclick = () => { if (!run.paused) { run.level++; run.pendingChoices++; nextChoice(); } };
  $('d-heal').onclick = () => { run.player.hp = run.stats.maxHp; };
  $('d-clear').onclick = () => { for (const e of run.enemies) killEnemy(e, false); };
  $('d-god').onchange = (e) => { run.god = e.target.checked; };
  $('d-freeze').onchange = (e) => { run.freezeEnemies = e.target.checked; };
  $('d-start').onclick = () => startAt(Number($('d-from').value) || 0, $('d-build').checked);
  $('d-stop').onclick = () => { startAt(0, false); run.autoSpawn = false; };
  for (const b of $('debug').querySelectorAll('[data-speed]')) b.onclick = () => { run.testSpeed = Number(b.dataset.speed); };
}

// Jumps to a minute of a normal run: right enemies, right bosses, and if you
// like a random build with as many upgrades as people usually have by then
export function startAt(minute, withBuild) {
  const { bosses, extraBoss, typicalUpgrades } = data.game;
  for (const list of ['enemies', 'shots', 'enemyShots', 'warnings', 'chains', 'swings', 'baubles', 'gifts']) run[list] = [];
  run.time = minute * 60 / run.rules.phaseSpeed;
  run.bossesSent = bosses.filter((b) => b.minute < minute).length;
  run.extraBosses = Math.max(0, Math.ceil((minute - extraBoss.firstMinute) / extraBoss.everyMinutes));
  run.seen = new Set(Object.keys(data.enemies).filter((id) => data.enemies[id].firstMinute < minute));
  run.spawnTimer = 0;
  run.autoSpawn = true;
  if (withBuild) {
    const next = typicalUpgrades.findIndex(([m]) => m > minute);
    const [m0, n0] = typicalUpgrades.at(next === -1 ? -1 : next - 1);
    const [m1, n1] = typicalUpgrades.at(next);
    const count = Math.round(next === -1 ? n1 : n0 + (n1 - n0) * (minute - m0) / (m1 - m0));
    run.weapons.length = 0;
    run.trinkets.length = 0;
    run.passives = 0;
    addWeapon(run.character.startingWeapon);
    for (let i = 0; i < count; i++) {
      const choices = makeChoices();
      if (choices.length) applyChoice(pick(choices));
    }
    run.level = count + 1;
    run.xp = 0;
  }
  updateStats();
  run.player.hp = run.stats.maxHp;
}
