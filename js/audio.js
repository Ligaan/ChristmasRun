// Sound effects and looping music.
//
// iPhones are strict about this: sound may only start during a tap, silent mode
// mutes games unless they ask for "playback", and after a call or app switch the
// sound can get stuck. So everything is set up in the first tap, and rebuilt
// during a later tap if it got stuck.
import { data } from './state.js';
import { settings } from './save.js';

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const KINDS = ['music', 'ability', 'enemy', 'ui'];
let audio = null;
let volumes = {};     // one volume knob per kind
const files = {};     // downloaded, not unpacked yet
const buffers = {};   // ready to play
let lastPlayed = {};
let current = null;   // the music that is playing
let wanted = null;
let quiet = false;
let lastTap = { at: 0, soundTime: -1 };

export const canPlayInSilentMode = 'audioSession' in navigator; // iPhone and iPad only

export function applySilentMode() {
  if (canPlayInSilentMode) navigator.audioSession.type = settings.silentMode ? 'playback' : 'ambient';
}

// Older iPhones don't know the setting above. There, a silent sound in a normal
// audio player does the same job.
let helper = null;
function startHelper() {
  const old = !canPlayInSilentMode && /iP(hone|ad|od)/.test(navigator.userAgent);
  if (!old || !settings.silentMode) return;
  if (!helper) {
    const bytes = new Uint8Array(44 + 8000).fill(128); // one second of silence
    const view = new DataView(bytes.buffer);
    const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); view.setUint32(4, 36 + 8000, true); text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
    text(36, 'data'); view.setUint32(40, 8000, true);
    helper = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
    helper.loop = true;
  }
  helper.play().catch(() => {});
}

function build() {
  if (audio) audio.close().catch(() => {});
  applySilentMode(); // has to come before the sound starts
  audio = new AudioCtx();
  volumes = {};
  lastPlayed = {};
  const limiter = audio.createDynamicsCompressor(); // keeps big fights from distorting
  limiter.connect(audio.destination);
  for (const kind of KINDS) {
    volumes[kind] = audio.createGain();
    volumes[kind].gain.value = volumeOf(kind);
    volumes[kind].connect(limiter);
  }
  current = null;
  for (const name of Object.keys(files)) unpack(name);
}

const volumeOf = (kind) => settings[kind] ** 1.5 * (kind === 'music' ? (quiet ? 0.25 : 0.6) : 0.8);

export function applyVolumes() {
  if (audio) for (const kind of KINDS) volumes[kind].gain.setTargetAtTime(volumeOf(kind), audio.currentTime, 0.05);
}

async function download(name, extension) {
  const res = await fetch('assets/sounds/' + name + extension + '?v=' + window.GAME_VERSION);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.arrayBuffer();
}

const decode = (bytes) => new Promise((ok, fail) => {
  const promise = audio.decodeAudioData(bytes, ok, fail);
  promise?.catch?.(() => {}); // already reported through fail
});

async function unpack(name) {
  const bytes = files[name];
  delete files[name];
  try {
    buffers[name] = await decode(bytes);
  } catch (err) {
    console.warn('Sound skipped:', name, err);
  }
}

// Only downloads. Unpacking has to wait for the first tap.
export async function loadSounds() {
  if (!AudioCtx) return;
  await Promise.all(Object.keys(data.assets.sounds).map(async (name) => {
    try {
      files[name] = await download(name, '.wav');
      if (audio) unpack(name);
    } catch (err) {
      console.warn('Sound skipped:', name, err); // the game still works without it
    }
  }));
}

// Runs on every tap and key press
function onTap() {
  if (!AudioCtx || document.hidden) return;
  const now = performance.now();
  if (!audio) {
    build();
  } else if (now - lastTap.at > 1000) {
    // Not running a second after the last try, or running without the clock moving: stuck
    if (audio.state !== 'running' && lastTap.tried) build();
    else if (audio.state === 'running' && audio.currentTime === lastTap.soundTime) build();
  } else if (audio.state === 'running') {
    return; // one tap gives several events
  }
  if (audio.state !== 'running') audio.resume().catch(() => {});
  startHelper();
  // Playing something, even silence, during the tap is what really unlocks it
  const blip = audio.createBufferSource();
  blip.buffer = audio.createBuffer(1, 1, 22050);
  blip.connect(audio.destination);
  blip.start();
  lastTap = { at: now, soundTime: audio.currentTime, tried: audio.state !== 'running' };
  if (wanted && !current) { // the music was waiting for this, or got lost with the old sound
    const name = wanted;
    wanted = null;
    playMusic(name);
  }
}
for (const name of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(name, onTap, true);

// Back from another app: often enough by itself, otherwise the next tap fixes it
export function unlockAudio() {
  if (!audio) return;
  applySilentMode();
  if (audio.state !== 'running') audio.resume().catch(() => {});
  if (helper) helper.play().catch(() => {});
}

export function pauseAudio() {
  helper?.pause();
  if (audio && audio.state === 'running') audio.suspend().catch(() => {});
}

// For the line in the settings menu
export function soundStatus() {
  if (!AudioCtx) return 'not supported by this browser';
  if (!audio) return 'waiting for a tap';
  const ready = Object.keys(buffers).length;
  return `${audio.state}, ${ready} sounds ready` + (canPlayInSilentMode ? ', mode ' + navigator.audioSession.type : helper ? ', helper on' : '');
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
  if (!AudioCtx || wanted === name) return;
  wanted = name;
  if (!audio) return; // starts with the first tap
  const mine = audio;
  try {
    buffers[name] ||= await decode(await download(name, '.mp3'));
    if (wanted !== name || mine !== audio) return; // changed while loading
    if (current) current.source.stop();
    const source = audio.createBufferSource();
    source.buffer = buffers[name];
    source.loop = true;
    // The files have a little extra music on both ends, so this loops without a gap
    source.loopStart = 0.15;
    source.loopEnd = 0.15 + data.assets.music[name].seconds;
    source.connect(volumes.music);
    source.start(0, 0.25);
    current = { name, source };
  } catch (err) {
    if (wanted === name) wanted = null;
    console.warn('Music skipped:', name, err);
  }
}
