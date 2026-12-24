// One step of the game: move, fight, collect, level up, win or lose.
import { data, run, newRun, minutes } from './state.js';
import { input, updateInput, resetInput } from './input.js';
import { settings, recordRun } from './save.js';
import { playMusic, playSound, quietMusic } from './audio.js';
import { blockByProps } from './world.js';
import { healPlayer } from './combat.js';
import { updateEffects, clearEffects, burst } from './effects.js';
import { updateSpawning, updateEnemies, updateEnemyShots } from './enemies.js';
import { updateWeapons } from './weapons.js';
import { updateBaubles, updateGifts, exploreMap, onMessage } from './pickups.js';
import { checkLevelUp, makeChoices, applyChoice } from './levels.js';

// The menus fill these in (see ui.js)
export const events = { message() {}, levelUp() {}, victory() {}, gameOver() {}, started() {} };
onMessage((text) => events.message(text));

export function startRun(mode = 'normal') {
  newRun(mode);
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
  if (!run.playing || run.paused) return;
  if (run.over) { // let the last effects finish behind the menu
    updateEffects(dt);
    return;
  }
  run.time += dt;
  movePlayer(dt);
  if (run.autoSpawn) updateSpawning(dt, events.message);
  updateEnemies(dt);
  updateWeapons(dt);
  updateEnemyShots(dt);
  updateBaubles(dt);
  updateGifts(dt);
  updateEffects(dt);
  exploreMap();

  if (run.player.hp <= 0) { endRun(); return; }
  checkLevelUp();
  if (run.pendingChoices) nextChoice();
  else if (run.mode === 'normal' && !run.won && minutes() >= data.game.victoryMinute) win();
}

function movePlayer(dt) {
  const { player, stats } = run;
  updateInput();
  player.moving = input.x !== 0 || input.y !== 0;
  player.x += input.x * stats.speed * dt;
  player.y += input.y * stats.speed * dt;
  if (input.x) player.left = input.x < 0;
  if (player.moving) player.time += dt;
  blockByProps(player, player.radius * 0.8);
  player.hurt -= dt;
  player.safe -= dt;
  healPlayer(stats.regen * dt, false);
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
    id: run.id, score: run.score, time: Math.floor(run.time), kills: run.kills, level: run.level, won: run.won,
    items: [...run.weapons, ...run.trinkets].map((i) => i.info.icon),
  });
}

function win() {
  run.won = true;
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
