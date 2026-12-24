# Xmas Survivors

A browser game for PC, iPhone and Android. Plain HTML and JavaScript: nothing to install or compile.

**Now:** v0.1.0, a test scene that checks the setup. The real game comes next.

## Test on your PC

1. Double-click `start-server.bat` (needs Python). The game opens in your browser.
2. Move with WASD, the arrow keys, or by dragging with the mouse.

To test on a phone before uploading, connect it to the same Wi-Fi and open the "Phone" address shown in the server window. If Windows Firewall asks, allow private networks.

Opening `index.html` by double-clicking does not work. Browsers block it.

## Put it online (once)

1. On github.com, choose **+ > New repository**. Name it `xmas-survivors`, set it to **Public**, and create it.
2. Click **uploading an existing file**.
3. Open this folder, select everything **inside** it, and drag it into the browser. `index.html` must be at the top level of the repository.
4. Click **Commit changes**.
5. Go to **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
6. After a minute or two the game is at `https://YOUR-NAME.github.io/xmas-survivors/`

## Update it

1. Unzip the update and copy its contents over this folder. Choose **Replace**.
2. On GitHub, choose **Add file > Upload files**, drag in the same contents, and commit.
3. Wait a minute or two and reload. The version number in the top-left corner shows which version is running.

If you change files yourself, also raise the version in `version.json`. Phones use it to know that they need fresh files.

## What is where

| Path | What it is |
|---|---|
| `index.html` | The page and the loader |
| `version.json` | Version number and list of scripts |
| `js/config.js` | Speeds, zoom and volumes that are safe to tweak |
| `js/main.js` | Start screen, game loop, buttons, saving |
| `js/view.js` | Fits the game to any screen |
| `js/input.js` | Keyboard, mouse and touch joystick |
| `js/audio.js` | Sounds and music |
| `js/assets.js` | List of images and sounds |
| `js/testscene.js` | The test scene, to be replaced by the game |
| `assets/` | Sprites, sounds, icons and font. Replace a file by keeping its name and size |
| `start-server.bat`, `tools/serve.py` | Local test server |

## Credits

Music: "Jingle Bells" (James Pierpont, 1857), arranged for this game.
Font: Press Start 2P by CodeMan38, SIL Open Font License (see `assets/fonts/OFL.txt`).
