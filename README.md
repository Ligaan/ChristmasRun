# Christmas Run

A browser game for PC, iPhone and Android. Plain HTML and JavaScript: nothing to install or compile.

**Now:** v0.4.5: 45 achievements, 8 run modifiers, 2 helpers, 7 abilities, 9 trinkets, 14 enemies, 4 bosses and Dark Santa, endless map, best runs, gallery and test arena.

## Test on your PC

1. Double-click `start-server.bat` (needs Python). The game opens in your browser.
2. Move with WASD, the arrow keys, or by dragging with the mouse.

To test on a phone before uploading, connect it to the same Wi-Fi and open the "Phone" address shown in the server window. If Windows Firewall asks, allow private networks.

Opening `index.html` by double-clicking does not work. Browsers block it.

## Put it online (once)

1. On github.com, choose **+ > New repository**. Name it `christmas-run`, set it to **Public**, and create it.
2. Click **uploading an existing file**.
3. GitHub accepts at most 100 files at a time, and there are more. The easiest way around that is [GitHub Desktop](https://desktop.github.com), which uploads everything at once. In the browser, drag in parts of the `assets/sprites` folder by opening that folder on GitHub first.
4. Commit. `index.html` must be at the top level of the repository.
5. Go to **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
6. After a minute or two the game is at `https://YOUR-NAME.github.io/christmas-run/`

## Update it

1. Unzip the update and copy its contents over this folder. Choose **Replace**.
2. On GitHub, choose **Add file > Upload files**, drag in the same contents, and commit.
3. Wait a minute or two and reload. The version number in the top-left corner shows which version is running.

If you change files yourself, also raise the version in `version.json`. Phones use it to know that they need fresh files.

## Making a build without the developer tools

Open `data/build.json` and set what you want to `true` or `false`:

| Switch | What it does |
|---|---|
| `gallery` | The Gallery button |
| `testArena` | The Test arena button |
| `achievementTools` | Progress, Lock/Unlock and Reset in the achievements list |

This file is always read fresh, so you don't need to raise the version.

## Balancing

Open the files in `data/` with any text editor. Save, reload, done.

| File | What you can change |
|---|---|
| `characters.json` | Santa's starting stats |
| `weapons.json` | Abilities: every list has one number per level, 1 to 10 |
| `trinkets.json` | Trinkets: one number per level |
| `enemies.json` | Enemies and bosses: health, damage, speed, XP, when they appear, and every boss move |
| `game.json` | Boss schedule, difficulty per minute, spawning, XP needed, presents, boosts, storm, trees and houses |
| `modifiers.json` | Run modifiers and their score bonus |
| `achievements.json` | Names, hints, texts, icons and goals of the achievements |
| `assets.json` | List of images and sounds |

If the game shows "Typing mistake in ...", a comma or quote is missing in that file.

How the numbers combine: `ability damage x (Santa's damage x (1 + Heavy Gloves) x extra levels x boost)`.

## Adding things

- **Enemy:** put its picture in `assets/sprites/` (64x64 frames side by side: 4 walking, 1 attacking), list it in `assets.json`, and copy an entry in `enemies.json`. No code needed.
- **Boss:** like an enemy, with `"boss": true` and a list of `moves`. Combine the existing move types (`circle`, `cone`, `charge`, `lobs`, `fan`, `march`, `pounce`, `chain`, `summon`) without code, then add it to `bosses` in `game.json`.
- **Trinket:** add an icon (32x32) and copy an entry in `trinkets.json`. No code needed.
- **Ability:** copy an entry in `weapons.json`. Reusing an existing `behaviour` needs no code; a new one is a function in `js/weapons.js`.
- **Character:** copy the entry in `characters.json`. A menu to pick one comes when there is more than one.

## What is where

| Path | What it is |
|---|---|
| `index.html`, `version.json` | The page, and the version number with the list of scripts |
| `js/state.js` | Loads the data files, holds the current run, calculates stats |
| `js/game.js` | One step of the game, winning and losing |
| `js/enemies.js`, `js/weapons.js`, `js/combat.js` | Enemies, abilities, damage |
| `js/bosses.js`, `js/hazards.js` | Boss moves, warning areas and enemy shots |
| `js/pickups.js`, `js/levels.js`, `js/world.js` | XP and presents, level-ups, the map |
| `js/render.js`, `js/effects.js`, `js/view.js` | Drawing, snowstorm and particles, screen size |
| `js/achievements.js` | Counting, unlocking and the pop-up |
| `js/ui.js`, `js/debug.js` | Menus, gallery and test arena |
| `js/input.js`, `js/audio.js`, `js/save.js` | Controls, sound, settings and best runs |
| `assets/` | Images, sounds, icons and font |
| `start-server.bat`, `tools/serve.py` | Local test server |

## Credits

Music: "Krampus Bells" is based on the melody of Mykola Leontovych's "Shchedryk" (1916), arranged for this game. "Night Chase" is original.
Font: Press Start 2P by CodeMan38, SIL Open Font License (see `assets/fonts/OFL.txt`).
