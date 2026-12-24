// One step of the game: move, fight, collect, level up, win or lose.
import { data, run, newRun } from './state.js';
import { input, updateInput, resetInput } from './input.js';
import { settings, recordRun } from './save.js';
import { playMusic, playSound, quietMusic } from './audio.js';
import { blockByProps } from './world.js';
import { healPlayer } from './combat.js';
import { updateEffects, clearEffects, burst } from './effects.js';
import { updateSpawning, updateEnemies, bossesAlive } from './enemies.js';
import { updateHazards } from './hazards.js';
import { onBossMessage } from './bosses.js';
import { updateWeapons } from './weapons.js';
import { updateBaubles, updateGifts, exploreMap, onMessage } from './pickups.js';
import { trackWin } from './achievements.js';
import { checkLevelUp, makeChoices, applyChoice } from './levels.js';

// The menus fill these in (see ui.js)
export const events = { message() {}, levelUp() {}, victory() {}, gameOver() {}, started() {} };
onMessage((text) => events.message(text));
onBossMessage((text) => events.message(text));

export function startRun(mode = 'normal') {
  newRun(mode, settings.mods.filter((id) => data.modifiers[id]));
  clearEffects();
  resetInput();
  exploreMap();
  quietMusic(false);
  playMusic(settings.track);
  events.started();
}

export function pause(on) {
  run.paused = on;
  resetInput();
  quietMusic(on);
}

export function step(dt) {
  for (let i = 0; i < (run.testSpeed || 1); i++) tick(dt); // faster in the test arena
}

function tick(dt) {
  if (!run.playing || run.paused) return;
  if (run.over) { // let the last effects finish behind the menu
    updateEffects(dt);
    return;
  }
  run.time += dt;
  // Double Speed: the world takes two steps while the clock takes one
  for (let left = run.rules.gameSpeed; left > 0 && !run.paused && !run.over; left--) moveWorld(dt * Math.min(1, left));
}

function moveWorld(dt) {
  run.ticks += dt;
  movePlayer(dt);
  if (run.autoSpawn) updateSpawning(dt, events.message);
  updateEnemies(dt);
  updateWeapons(dt);
  updateHazards(dt);
  updateBaubles(dt);
  updateGifts(dt);
  updateEffects(dt);
  exploreMap();
  chooseMusic();

  if (run.player.hp <= 0) { endRun(); return; }
  checkLevelUp();
  if (run.pendingChoices) nextChoice();
  else if (run.winIn > 0 && (run.winIn -= dt) <= 0) win(); // the last boss is dead
}

// Bosses have their own music
function chooseMusic() {
  const { bossMusic } = data.game;
  if (!bossesAlive().length) return playMusic(settings.track);
  const other = Object.keys(data.assets.music).find((id) => id !== settings.track);
  return playMusic(bossMusic === settings.track ? other : bossMusic);
}

function movePlayer(dt) {
  const { player, stats } = run;
  updateInput();
  player.moving = input.x !== 0 || input.y !== 0;
  player.slowed = (player.slowed || 0) - dt;
  const speed = stats.speed * (player.slowed > 0 ? 0.55 : 1);
  player.x += input.x * speed * dt;
  player.y += input.y * speed * dt;
  if (player.dragged) drag(player, dt);
  if (input.x) player.left = input.x < 0;
  if (player.moving) player.time += dt;
  blockByProps(player, player.radius * 0.8);
  player.hurt -= dt;
  player.safe -= dt;
  healPlayer(stats.regen * dt, false);
}

// Caught by Krampus' chain
function drag(player, dt) {
  const d = player.dragged;
  const dx = d.x - player.x;
  const dy = d.y - player.y;
  const distance = Math.hypot(dx, dy);
  d.left -= dt;
  if (d.left <= 0 || distance < 70) { player.dragged = null; return; }
  player.x += dx / distance * d.speed * dt;
  player.y += dy / distance * d.speed * dt;
}

// Shows the upgrade menu. If only Santa himself can improve, it happens by itself.
export function nextChoice() {
  while (run.pendingChoices > 0) {
    run.pendingChoices--;
    const choices = makeChoices();
    if (choices.length) {
      pause(true);
      playSound('level_up');
      burst(run.player.x, run.player.y - 30, 30, 'ffe27a', 220);
      events.levelUp(choices, (choice) => {
        applyChoice(choice);
        playSound('choose');
        if (run.pendingChoices > 0) nextChoice();
        else pause(false);
      });
      return;
    }
    applyChoice({ kind: 'passive' });
  }
  if (run.paused) pause(false);
}

export function saveRun() {
  if (run.mode !== 'normal' || !run.score) return 0;
  return recordRun({
    id: run.id, score: Math.round(run.score), bonus: run.rules.score, mods: run.mods, time: Math.floor(run.time), kills: run.kills, level: run.level, won: run.won,
    items: [...run.weapons, ...run.trinkets].map((i) => i.info.icon),
  });
}

function win() {
  run.won = true;
  trackWin();
  pause(true);
  playSound('victory');
  events.victory(saveRun());
}

function endRun() {
  run.over = true;
  run.player.hp = 0;
  burst(run.player.x, run.player.y - 24, 40, 'c02a35', 240);
  quietMusic(true);
  playSound('game_over');
  events.gameOver(saveRun());
}
