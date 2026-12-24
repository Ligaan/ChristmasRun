// Starts everything: loading, start screen, game loop, buttons and pausing.
import { CONFIG } from './config.js';
import { view } from './view.js';
import { input, updateInput, resetInput } from './input.js';
import { sound, unlockAudio, pauseAudio, playSound, startMusic, setMuted } from './audio.js';
import { loadAssets } from './assets.js';
import * as scene from './testscene.js';

const $ = (id) => document.getElementById(id);
let running = false;
let lastTime = 0;

// --- Saving (can be blocked in private browsing, so never rely on it) ---
let save = { visits: 0, muted: false };
let saveWorks = true;
try {
  save = { ...save, ...JSON.parse(localStorage.getItem(CONFIG.saveKey) || '{}') };
} catch { /* start fresh */ }
function store() {
  try { localStorage.setItem(CONFIG.saveKey, JSON.stringify(save)); } catch { saveWorks = false; }
}
save.visits++;
store();

// --- Stats box ---
let frames = 0;
let statsTime = 0;
function updateStats(now) {
  frames++;
  if (now - statsTime < 500) return;
  const fps = Math.round(frames * 1000 / (now - statsTime));
  frames = 0;
  statsTime = now;
  $('stats').textContent = [
    'v' + window.GAME_VERSION,
    'FPS ' + fps,
    'Snowmen ' + scene.stats.enemies,
    'Gifts ' + scene.stats.gifts,
    'Input ' + input.device,
    'Audio ' + (sound.muted ? 'muted' : sound.state),
    'Visits ' + (saveWorks ? save.visits : 'not saved'),
    'View ' + Math.round(view.w) + 'x' + Math.round(view.h) + ' @' + view.scale,
  ].join('\n');
}

// --- Loop ---
function loop(now) {
  requestAnimationFrame(loop);
  // Cap long gaps, so nothing jumps after a hiccup
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  if (running && !document.hidden) {
    updateInput();
    scene.update(dt);
  }
  scene.draw();
  updateStats(now);
}

// --- Buttons ---
function button(id, action) {
  $(id).addEventListener('click', () => {
    action();
    playSound('click');
    $(id).blur(); // so the space bar doesn't press it again
  });
}
function showMuted() {
  setMuted(save.muted);
  $('btn-sound').textContent = save.muted ? 'Sound off' : 'Sound on';
}
button('btn-add', () => scene.addEnemies(100));
button('btn-clear', () => scene.clearEnemies());
button('btn-sound', () => { save.muted = !save.muted; store(); showMuted(); });

const root = document.documentElement;
if (document.fullscreenEnabled && root.requestFullscreen) { // not available on iPhone
  $('btn-full').hidden = false;
  button('btn-full', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.requestFullscreen().catch(() => {});
  });
}

// --- Pause when the tab or app is hidden ---
document.addEventListener('visibilitychange', () => {
  resetInput();
  if (document.hidden) pauseAudio();
  else if (running) unlockAudio();
});

// --- Start ---
function start() {
  if (running) return;
  running = true;
  unlockAudio();
  startMusic('music');
  $('start').hidden = true;
  $('hud').hidden = false;
}

$('start-version').textContent = 'v' + window.GAME_VERSION;
showMuted();
try {
  await loadAssets();
  $('start-text').textContent = 'Tap or press any key to start';
  $('start').addEventListener('click', start);
  window.addEventListener('keydown', start, { once: true });
  requestAnimationFrame(loop);
} catch (err) {
  $('start-text').textContent = err.message;
}
