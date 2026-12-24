// Sound effects and looping music. Browsers only allow sound after a tap,
// so unlockAudio() is called from the start screen.
import { CONFIG } from './config.js';

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audio = AudioCtx ? new AudioCtx() : null;
const buffers = {};
let master, music;

export const sound = { muted: false, get state() { return audio ? audio.state : 'none'; } };

if (audio) {
  master = audio.createGain();
  master.connect(audio.destination);
}

export async function loadSounds(list) {
  if (!audio) return;
  await Promise.all(Object.entries(list).map(async ([name, url]) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.arrayBuffer();
      buffers[name] = await new Promise((ok, fail) => audio.decodeAudioData(data, ok, fail));
    } catch (err) {
      console.warn('Sound skipped:', url, err); // the game still works without it
    }
  }));
}

export function unlockAudio() {
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
}
// Phones pause audio after a call or app switch, so wake it on the next touch
window.addEventListener('pointerup', unlockAudio);
window.addEventListener('keydown', unlockAudio);

export function pauseAudio() {
  if (audio && audio.state === 'running') audio.suspend().catch(() => {});
}

export function playSound(name, pitch = 1) {
  if (!audio || !buffers[name] || audio.state !== 'running') return;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffers[name];
  source.playbackRate.value = pitch;
  gain.gain.value = CONFIG.soundVolume;
  source.connect(gain).connect(master);
  source.start();
}

export function startMusic(name) {
  if (!audio || music || !buffers[name]) return;
  music = audio.createBufferSource();
  const gain = audio.createGain();
  music.buffer = buffers[name];
  music.loop = true;
  gain.gain.value = CONFIG.musicVolume;
  music.connect(gain).connect(master);
  music.start();
}

export function setMuted(muted) {
  sound.muted = muted;
  if (master) master.gain.value = muted ? 0 : 1;
}
