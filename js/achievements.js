// Achievements. Names, texts and goals are in data/achievements.json.
// Each one watches a counter ("count") and unlocks when it reaches "goal".
// The best value ever reached is saved on the player's device.
import { data, run, maxLevel, isHelper } from './state.js';
import { save, store } from './save.js';
import { playSound } from './audio.js';

const $ = (id) => document.getElementById(id);

export const isUnlocked = (id) => !!save.achievements[id];
export const progress = (a) => Math.min(save.best[a.count] || 0, a.goal);

// Test runs in the arena never count, and runs with a helper only if game.json says so
const normalRun = () => run.playing && run.mode === 'normal';
const counts = () => normalRun() && (data.game.helperRunsEarnAchievements || !run.mods.some(isHelper));

function report(count, value) {
  if (value <= (save.best[count] || 0)) return;
  save.best[count] = value;
  for (const [id, a] of Object.entries(data.achievements)) {
    if (a.count === count && value >= a.goal && !isUnlocked(id) && !save.held.includes(id)) unlock(id);
  }
}

export function unlock(id) {
  save.achievements[id] = Date.now();
  store();
  announce(id);
}

// ---------- What gets counted ----------
let slow = 0;
export function trackRun(dt) {
  slow -= dt;
  if (slow > 0) return;
  slow = 0.5;
  if (normalRun()) report('helpersUsed', run.mods.filter(isHelper).length);
  if (!counts()) return;
  let maxed = 0;
  for (const [kind, items] of [['weapon', run.weapons], ['trinket', run.trinkets]]) {
    for (const item of items) {
      report(kind + ':' + item.id, item.level);
      if (item.level >= maxLevel(item)) maxed++;
    }
  }
  report('maxedAtOnce', maxed);
  report('level', run.level);
  report('score', Math.round(run.score));
  report('runKills', run.normalKills);
  report('runMinutes', run.time / 60);
}

export function trackWin() {
  if (!counts()) return;
  report('wins', 1);
  if (!run.goldenGifts) report('winsWithoutGold', 1);
  report('modifiersWon', run.mods.filter((id) => !isHelper(id)).length);
}

export function trackKill(enemy) {
  if (!enemy.info.boss) { run.normalKills++; return; }
  if (!counts()) return;
  report('boss:' + enemy.id, 1);
  if (enemy.id === data.game.extraBoss.enemy) report('darkSantaAbilities', enemy.weapons.length);
}

// "goal": "all" always means all there are, also after you add new ones
export function countGoals(usableWeapons) {
  const all = {
    modifiersWon: Object.keys(data.modifiers).filter((id) => !isHelper(id)).length,
    darkSantaAbilities: usableWeapons,
    maxedAtOnce: data.game.slots.weapons + data.game.slots.trinkets,
  };
  for (const a of Object.values(data.achievements)) if (a.goal === 'all') a.goal = all[a.count];
}

// Time with the game open and in front, menus included
let lastTick = 0;
let unsaved = 0;
export function trackPlayTime(now) {
  const seconds = Math.min((now - lastTick) / 1000, 1);
  lastTick = now;
  if (document.hidden || !document.hasFocus()) return;
  report('playHours', (save.best.playHours || 0) + seconds / 3600);
  unsaved += seconds;
  if (unsaved > 15) { unsaved = 0; store(); }
}

// ---------- Pop-up ----------
const waiting = [];
let showing = false;
export function announce(id) {
  waiting.push(id);
  if (!showing) showNext();
}
function showNext() {
  const id = waiting.shift();
  const a = data.achievements[id];
  showing = !!a;
  $('toast').hidden = !a;
  if (!a) return;
  $('toast').innerHTML = `<img src="assets/sprites/${a.icon}.png?v=${window.GAME_VERSION}" alt=""><span><i>Achievement unlocked</i><b>${a.name}</b><em>${a.text}</em></span>`;
  $('toast').classList.remove('in');
  void $('toast').offsetWidth; // restarts the animation
  $('toast').classList.add('in');
  playSound('achievement');
  setTimeout(showNext, waiting.length > 2 ? 2200 : 4200);
}

// ---------- Developer tools ----------
// Locked by hand stays locked, even if its goal was already reached
export function toggleByHand(id) {
  save.held = save.held.filter((other) => other !== id);
  if (isUnlocked(id)) {
    delete save.achievements[id];
    save.held.push(id);
    store();
  } else unlock(id);
}

export function resetAchievements() {
  save.achievements = {};
  save.best = {};
  save.held = [];
  store();
}
