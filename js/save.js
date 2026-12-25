// Settings and best runs, stored on the player's own device.
const KEY = 'xmas-survivors';
const defaults = {
  settings: {
    music: 0.6, ability: 0.7, enemy: 0.6, ui: 0.7,
    track: 'music_krampus_bells', silentMode: true,
    numbers: true, shake: true, storm: true, warnings: true,
    mods: [],          // chosen run modifiers
  },
  runs: [],
  achievements: {},    // id: when it was unlocked
  best: {},            // highest value of everything that achievements count
  held: [],            // locked by hand with the developer tools
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { settings: { ...defaults.settings, ...saved.settings }, runs: Array.isArray(saved.runs) ? saved.runs.filter((r) => Number.isFinite(r.score)) : [], achievements: saved.achievements || {}, best: saved.best || {}, held: saved.held || [] };
  } catch {
    return structuredClone(defaults);
  }
}
export const save = load();
export const settings = save.settings;

export function store() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private browsing */ }
}

// Adds the run, or updates it if it was already saved at the victory screen.
// Returns its place on the leaderboard (1 = best), or 0 if it isn't on it.
export function recordRun(entry) {
  save.runs = save.runs.filter((r) => r.id !== entry.id);
  save.runs.push(entry);
  save.runs.sort((a, b) => b.score - a.score || b.time - a.time);
  save.runs.length = Math.min(save.runs.length, 10);
  store();
  return save.runs.indexOf(entry) + 1;
}
