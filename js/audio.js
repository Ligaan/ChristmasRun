// Sound effects and looping music. Browsers only allow sound after a tap,
// so unlockAudio() runs on every touch until it works.
import { data } from './state.js';
import { settings } from './save.js';

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audio = AudioCtx ? new AudioCtx() : null;
const buffers = {};
const lastPlayed = {};
const volumes = {}; // one volume knob per kind: music, ability, enemy, ui
let current = null; // the music that is playing
let wanted = null;
let quiet = false;

if (audio) {
  const limiter = audio.createDynamicsCompressor(); // keeps big fights from distorting
  limiter.connect(audio.destination);
  for (const kind of ['music', 'ability', 'enemy', 'ui']) {
    volumes[kind] = audio.createGain();
    volumes[kind].connect(limiter);
  }
}

export function applyVolumes() {
  if (!audio) return;
  for (const [kind, knob] of Object.entries(volumes)) {
    const value = settings[kind] ** 1.5 * (kind === 'music' ? (quiet ? 0.25 : 0.6) : 0.8);
    knob.gain.setTargetAtTime(value, audio.currentTime, 0.05);
  }
}

async function load(name, extension) {
  if (buffers[name]) return buffers[name];
  const res = await fetch('assets/sounds/' + name + extension + '?v=' + window.GAME_VERSION);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const bytes = await res.arrayBuffer();
  buffers[name] = await new Promise((ok, fail) => audio.decodeAudioData(bytes, ok, fail));
  return buffers[name];
}

export async function loadSounds() {
  if (!audio) return;
  applyVolumes();
  await Promise.all(Object.keys(data.assets.sounds).map((name) =>
    load(name, '.wav').catch((err) => console.warn('Sound skipped:', name, err))));
}

export function unlockAudio() {
  if (audio && audio.state !== 'running' && !document.hidden) audio.resume().catch(() => {});
}
window.addEventListener('pointerup', unlockAudio);
window.addEventListener('keydown', unlockAudio);

export function pauseAudio() {
  if (audio && audio.state === 'running') audio.suspend().catch(() => {});
}

// Softer music while a menu is open
export function quietMusic(on) {
  quiet = on;
  applyVolumes();
}

// gap: the same sound can't restart within this many seconds
export function playSound(name, { pitch = 1, volume = 1, gap = 0.05 } = {}) {
  if (!audio || !buffers[name] || audio.state !== 'running') return;
  if (audio.currentTime - (lastPlayed[name] ?? -1) < gap) return;
  lastPlayed[name] = audio.currentTime;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffers[name];
  source.playbackRate.value = pitch * (0.95 + Math.random() * 0.1);
  gain.gain.value = volume;
  source.connect(gain).connect(volumes[data.assets.sounds[name]] || volumes.ui);
  source.start();
}

export function stopMusic() {
  wanted = null;
  if (current) current.source.stop();
  current = null;
}

export async function playMusic(name) {
  if (!audio || wanted === name) return;
  wanted = name;
  try {
    const buffer = await load(name, '.mp3');
    if (wanted !== name) return; // changed while loading
    if (current) current.source.stop();
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // The files have a little extra music on both ends, so this loops without a gap
    source.loopStart = 0.15;
    source.loopEnd = 0.15 + data.assets.music[name].seconds;
    source.connect(volumes.music);
    source.start(0, 0.25);
    current = { name, source };
  } catch (err) {
    wanted = null;
    console.warn('Music skipped:', name, err);
  }
}
