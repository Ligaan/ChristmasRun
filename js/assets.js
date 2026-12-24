// Every image and sound the game uses. To replace one, overwrite the file in
// the assets folder with the same name.
import { loadSounds } from './audio.js';

const SPRITES = ['elf', 'snowman', 'tree', 'gift', 'ground'];
const SOUNDS = { pickup: 'pickup.wav', click: 'click.wav', music: 'music.wav' };

const v = '?v=' + window.GAME_VERSION;
export const sprites = {};

function loadSprite(name) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => { sprites[name] = image; resolve(); };
    image.onerror = () => reject(new Error('Missing sprite: ' + name + '.png'));
    image.src = 'assets/sprites/' + name + '.png' + v;
  });
}

export async function loadAssets() {
  const sounds = {};
  for (const [name, file] of Object.entries(SOUNDS)) sounds[name] = 'assets/sounds/' + file + v;
  await Promise.all([...SPRITES.map(loadSprite), loadSounds(sounds)]);
}
