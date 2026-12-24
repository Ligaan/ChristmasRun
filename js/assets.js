// Loads every sprite listed in data/assets.json and prepares mirrored, white
// (hit) and icy (frozen) versions, so drawing stays fast with big crowds.
import { data } from './state.js';
import { loadSounds } from './audio.js';

export const sprites = {};

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

function tinted(image, color) {
  const [canvas, c] = canvasOf(image.width, image.height);
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = color;
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function mirrored(image, frames) {
  const [canvas, c] = canvasOf(image.width, image.height);
  const w = image.width / frames;
  for (let i = 0; i < frames; i++) {
    c.setTransform(-1, 0, 0, 1, (i + 1) * w, 0);
    c.drawImage(image, i * w, 0, w, image.height, 0, 0, w, image.height);
  }
  return canvas;
}

function loadSprite(name, frames) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const sprite = { image, frames, w: image.width / frames, h: image.height };
      if (frames > 1) { // characters
        sprite.normal = [image, mirrored(image, frames)];
        sprite.white = sprite.normal.map((i) => tinted(i, '#ffffff'));
        sprite.ice = sprite.normal.map((i) => tinted(i, 'rgba(110, 200, 255, 0.55)'));
      }
      sprites[name] = sprite;
      resolve();
    };
    image.onerror = () => reject(new Error('Missing sprite: ' + name + '.png'));
    image.src = 'assets/sprites/' + name + '.png?v=' + window.GAME_VERSION;
  });
}

// Shadowy version, for Dark Santa's abilities
export function darkPicture(name) {
  const sprite = sprites[name];
  sprite.dark ||= tinted(sprite.image, 'rgba(32, 6, 48, 0.68)');
  return sprite.dark;
}

export const spriteUrl = (name) => 'assets/sprites/' + name + '.png?v=' + window.GAME_VERSION;

export async function loadAssets() {
  await Promise.all([
    ...Object.entries(data.assets.sprites).map(([name, frames]) => loadSprite(name, frames)),
    loadSounds(),
  ]);
}
