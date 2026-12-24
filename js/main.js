// Starts everything and keeps the game running.
import { run, data, loadData } from './state.js';
import { loadAssets } from './assets.js';
import { resetInput } from './input.js';
import { pauseAudio, unlockAudio, playMusic } from './audio.js';
import { settings } from './save.js';
import { step } from './game.js';
import { render } from './render.js';
import { warmFog } from './effects.js';
import { updateHud, pauseMenu, mainMenu } from './ui.js';
import { usableWeapons } from './bosses.js';
import { trackRun, trackPlayTime, countGoals } from './achievements.js';
import { store } from './save.js';
import * as debug from './debug.js';

const $ = (id) => document.getElementById(id);
let lastTime = 0;
let frames = 0;
let fpsTime = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - lastTime) / 1000, 0.05); // no big jumps after a hiccup
  lastTime = now;
  if (run.playing) {
    step(dt);
    render(run.paused ? 0 : dt);
    updateHud(dt);
    trackRun(dt);
  }
  trackPlayTime(now);
  frames++;
  if (now - fpsTime > 500) {
    $('fps').textContent = run.mode === 'arena' ? Math.round(frames * 1000 / (now - fpsTime)) + ' FPS, ' + run.enemies.length + ' enemies' : '';
    frames = 0;
    fpsTime = now;
  }
}

document.addEventListener('visibilitychange', () => {
  resetInput();
  if (document.hidden) { store(); pauseMenu(); pauseAudio(); } else unlockAudio();
});

const text = $('start-text');
try {
  await loadData();
  countGoals(usableWeapons().length);
  await Promise.all([loadAssets(), document.fonts.load('8px Pixel').catch(() => {})]);
  warmFog();
  text.textContent = 'Tap or press any key';
  const begin = () => {
    window.removeEventListener('keydown', begin);
    $('start').remove();
    unlockAudio();
    playMusic(settings.track);
    mainMenu(debug);
  };
  $('start').addEventListener('click', begin);
  window.addEventListener('keydown', begin);
  requestAnimationFrame(loop);
  window.game = { run, data, step }; // for tinkering in the browser console
} catch (err) {
  text.textContent = err.message;
  console.error(err);
}
