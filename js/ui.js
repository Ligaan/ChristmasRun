// All menus and the info on screen while playing.
import { data, run, maxLevel } from './state.js';
import { save, settings, store } from './save.js';
import { spriteUrl } from './assets.js';
import { playSound, playMusic, applyVolumes, quietMusic } from './audio.js';
import { startRun, pause, events, saveRun } from './game.js';
import { xpNeeded, describe } from './levels.js';
import { bossesAlive } from './enemies.js';
import { drawMinimap } from './render.js';

const $ = (id) => document.getElementById(id);
const icon = (name) => `<img src="${spriteUrl(name)}" alt="">`;
export const clock = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
const number = (n) => Math.round(n).toLocaleString('en');

// --- One menu at a time ---
let openedAt = 0;
export function openMenu(html, actions = {}, className = '') {
  const menu = $('menu');
  if (menu.contains(document.activeElement)) document.activeElement.blur();
  menu.innerHTML = `<div class="box ${className}">${html}</div>`;
  menu.hidden = false;
  menu.scrollTop = 0;
  openedAt = performance.now();
  for (const [name, action] of Object.entries(actions)) {
    for (const element of menu.querySelectorAll(`[data-do="${name}"]`)) {
      element.addEventListener('click', () => {
        // Ignore a finger that was still steering when the menu popped up
        if (performance.now() - openedAt < 350) return;
        if (name !== 'choose') playSound('click');
        action(element.dataset);
      });
    }
  }
}
export function closeMenu() { $('menu').hidden = true; $('menu').innerHTML = ''; }
export const menuOpen = () => !$('menu').hidden;
const button = (name, text, extra = '') => `<button data-do="${name}" ${extra}>${text}</button>`;

export function mainMenu(openDebug) {
  if (openDebug) mainMenu.debug = openDebug;
  run.playing = false;
  $('hud').hidden = true;
  $('debug').hidden = true;
  quietMusic(true);
  openMenu(`
    <h1>Christmas<br>Run</h1>
    <p>They want your presents.<br>All of them.</p>
    ${button('play', 'Play', 'class="big"')}
    ${button('scores', 'Best runs')}
    ${button('settings', 'Settings')}
    <div class="row">${button('gallery', 'Gallery', 'class="dim"')}${button('arena', 'Test arena', 'class="dim"')}</div>
    <small>v${window.GAME_VERSION}</small>`,
  {
    play: () => startRun('normal'),
    scores: () => scoresMenu(mainMenu),
    settings: () => settingsMenu(mainMenu),
    gallery: () => mainMenu.debug.gallery(),
    arena: () => startRun('arena'),
  }, 'title');
}

export function scoresMenu(back) {
  const rows = save.runs.map((r, i) => `<tr class="${r.id === run.id ? 'mine' : ''}">
    <td>${i + 1}</td><td>${number(r.score)}</td><td>${clock(r.time)}</td><td>${number(r.kills)}</td><td>${r.level}</td></tr>`).join('');
  openMenu(`<h2>Best runs</h2>
    ${rows ? `<table><tr><th>#</th><th>Score</th><th>Time</th><th>Kills</th><th>Lvl</th></tr>${rows}</table>` : '<p>No runs yet. Go make some.</p>'}
    ${button('back', 'Back')}`, { back: () => back() });
}

export function settingsMenu(back) {
  const slider = (key, label) => `<label>${label}<input type="range" min="0" max="1" step="0.05" value="${settings[key]}" data-key="${key}"></label>`;
  const check = (key, label) => `<label class="check"><input type="checkbox" ${settings[key] ? 'checked' : ''} data-key="${key}">${label}</label>`;
  const tracks = Object.entries(data.assets.music).map(([id, t]) => `<option value="${id}" ${id === settings.track ? 'selected' : ''}>${t.name}</option>`).join('');
  const full = document.fullscreenEnabled ? button('full', 'Full screen on/off') : ''; // iPhones don't have this
  openMenu(`<h2>Settings</h2>
    ${slider('music', 'Music')}${slider('ability', 'Ability sounds')}${slider('enemy', 'Enemy sounds')}${slider('ui', 'Other sounds')}
    <label>Track<select data-key="track">${tracks}</select></label>
    ${check('numbers', 'Damage numbers')}${check('shake', 'Screen shake')}${check('storm', 'Snowstorm')}${check('warnings', 'Show where attacks land')}
    ${full}${button('back', 'Back')}`,
  {
    back: () => back(),
    full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}),
  });
  for (const field of $('menu').querySelectorAll('[data-key]')) {
    field.addEventListener('input', () => {
      const { key } = field.dataset;
      settings[key] = field.type === 'checkbox' ? field.checked : field.type === 'range' ? Number(field.value) : field.value;
      store();
      applyVolumes();
      if (key === 'track') playMusic(settings.track);
    });
    field.addEventListener('change', () => {
      const example = { ability: 'hoho', enemy: 'die_snow', ui: 'level_up' }[field.dataset.key];
      if (example) playSound(example);
    });
  }
}

const loadout = () => [...run.weapons, ...run.trinkets].map((i) =>
  `<span class="item">${icon(i.info.icon)}<b>${i.level >= maxLevel(i) ? 'MAX' : i.level}</b></span>`).join('');

const STAT_NAMES = {
  maxHp: ['Health', number], regen: ['Healing', (v) => v.toFixed(1) + '/s'], damage: ['Damage', percent], speed: ['Speed', number],
  defence: ['Defence', percent], area: ['Size', percent], cooldown: ['Cooldown', percent], pickupRange: ['Pickup range', number], xpGain: ['XP', percent],
};
function percent(v) { return Math.round(v * 100) + '%'; }

export function pauseMenu() {
  if (!run.playing || run.over || menuOpen()) return;
  pause(true);
  showPause();
}
function showPause() {
  const stats = Object.entries(STAT_NAMES).map(([key, [label, show]]) => `<span>${label}</span><b>${show(run.stats[key])}</b>`).join('');
  openMenu(`<h2>Paused</h2>
    <div class="items">${loadout()}</div>
    <div class="stats">${stats}</div>
    ${button('resume', 'Resume', 'class="big"')}
    ${button('settings', 'Settings')}
    <div class="row">${button('restart', 'Restart')}${button('quit', 'Quit')}</div>`,
  {
    resume,
    settings: () => settingsMenu(showPause),
    restart: () => { saveRun(); startRun(run.mode); },
    quit: () => { saveRun(); mainMenu(); },
  });
}
export function resume() { closeMenu(); pause(false); }
export const isPauseMenu = () => menuOpen() && !!$('menu').querySelector('[data-do="resume"]');

const summary = (place) => `
  <div class="score">${number(run.score)}</div>
  ${place ? `<p class="place">${place === 1 ? 'New best run!' : 'Number ' + place + ' of your best runs'}</p>` : ''}
  <div class="stats"><span>Time</span><b>${clock(run.time)}</b><span>Kills</span><b>${number(run.kills)}</b><span>Level</span><b>${run.level}</b></div>
  <div class="items">${loadout()}</div>`;

events.started = () => {
  closeMenu();
  $('hud').hidden = false;
  $('debug').hidden = run.mode !== 'arena';
  $('message').textContent = '';
  lastItems = '';
  if (run.mode === 'arena') mainMenu.debug.arena();
};

events.levelUp = (choices, choose) => {
  const cards = choices.map((c, i) => `
    <button class="card ${c.kind}" data-do="choose" data-index="${i}">
      ${icon(c.info.icon)}
      <span><b>${c.info.name}</b><i>${c.kind === 'passive' ? 'Santa' : c.level === 1 ? 'New ' + (c.kind === 'weapon' ? 'ability' : 'trinket') : 'Level ' + c.level}</i>
      ${describe(c).map((line) => `<em>${line}</em>`).join('')}</span>
    </button>`).join('');
  openMenu(`<h2>Level ${run.level}</h2><p>Choose one</p>${cards}`, {
    choose: ({ index }) => { closeMenu(); choose(choices[index]); },
  }, 'levelup');
};

events.victory = (place) => openMenu(`<h2>You survived!</h2>${summary(place)}
  ${button('go', 'Keep going', 'class="big"')}
  <div class="row">${button('restart', 'Restart')}${button('quit', 'Main menu')}</div>`,
{ go: resume, restart: () => startRun('normal'), quit: () => mainMenu() });

events.gameOver = (place) => setTimeout(() => {
  if (!run.over) return;
  openMenu(`<h2>They got you</h2>${summary(place)}
    ${button('restart', 'Try again', 'class="big"')}
    <div class="row">${button('scores', 'Best runs')}${button('quit', 'Main menu')}</div>`,
  { restart: () => startRun(run.mode), scores: () => scoresMenu(() => events.gameOver(place)), quit: () => mainMenu() });
}, 900);

let messageTimer = 0;
events.message = (text) => {
  $('message').textContent = text;
  $('message').classList.remove('pop');
  void $('message').offsetWidth; // restarts the animation
  $('message').classList.add('pop');
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $('message').textContent = ''; }, 2600);
};

// --- Info while playing ---
let lastItems = '';
let slow = 0;
export function updateHud(dt) {
  if (!run.playing) return;
  $('xp-fill').style.transform = `scaleX(${Math.min(1, run.xp / xpNeeded())})`;
  slow -= dt;
  if (slow > 0) return;
  slow = 0.1;
  $('level').textContent = 'LV ' + run.level;
  $('time').textContent = clock(run.time);
  $('kills').textContent = number(run.score);
  const items = JSON.stringify([...run.weapons, ...run.trinkets].map((i) => [i.id, i.level]));
  if (items !== lastItems) { lastItems = items; $('items').innerHTML = loadout(); }
  updateBossBars();
  $('boosts').textContent = run.boosts.map((b) => b.name + ' ' + Math.ceil(b.left)).join('\n');
  drawMinimap();
}

// One bar per boss, first come first. With more than three, bosses of the same
// kind share a bar.
let barsKey = '';
function updateBossBars() {
  const bosses = bossesAlive();
  const groups = [];
  for (const boss of bosses) {
    const same = bosses.length > 3 && groups.find((g) => g[0].id === boss.id);
    if (same) same.push(boss);
    else groups.push([boss]);
  }
  const box = $('bosses');
  const key = groups.map((g) => g[0].id + g.length + (g[0].weapons || []).map((w) => w.info.icon)).join();
  if (key !== barsKey) {
    barsKey = key;
    box.className = groups.length > 1 ? 'many' : '';
    box.innerHTML = groups.map((g) => `<div class="boss"><span>${g[0].info.name}${g.length > 1 ? ' x' + g.length : ''}
      ${g[0].weapons.map((w) => icon('dark_' + w.info.icon)).join('')}</span><div class="bar"><div></div></div></div>`).join('');
  }
  box.style.marginBottom = run.mode === 'arena' ? '56px' : ''; // room for the test tools
  groups.forEach((g, i) => {
    const part = g.reduce((sum, b) => sum + Math.max(0, b.hp), 0) / g.reduce((sum, b) => sum + b.maxHp, 0);
    box.children[i].querySelector('.bar div').style.transform = `scaleX(${part})`;
  });
}

$('btn-pause').addEventListener('click', () => {
  $('btn-pause').blur(); // so Space and Enter don't press it again
  playSound('click'); pauseMenu(); });
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (isPauseMenu()) resume();
    else pauseMenu();
  }
  const cards = $('menu').querySelectorAll('.card');
  if (/^(Digit|Numpad)[1-3]$/.test(e.code) && cards.length) cards[Number(e.code.slice(-1)) - 1]?.click();
});
