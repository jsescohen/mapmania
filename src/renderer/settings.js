// What the player chose on the Settings page. Kept on this computer, between launches and updates.
const KEY = 'mapmania-settings';
export const COLORS = { Yellow: '#ffd60a', Orange: '#ff9f2e', Green: '#4de37a', Mint: '#3fe8c8', Blue: '#5cc8ff', Purple: '#c29bff', Pink: '#ff8ad1' };
const DEFAULTS = { sound: true, volume: 60, countdown: true, animations: true, color: 'Yellow', players: ['', ''] };

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}
  const out = structuredClone(DEFAULTS);
  // Anything missing or of the wrong kind falls back to its default.
  for (const k of Object.keys(out)) if (typeof saved[k] === typeof out[k] && Array.isArray(saved[k]) === Array.isArray(out[k])) out[k] = saved[k];
  if (!COLORS[out.color]) out.color = DEFAULTS.color;
  return out;
}
export const settings = load();
export const accent = () => COLORS[settings.color];
const apply = () => document.documentElement.style.setProperty('--accent', accent());
export function change(values) {
  Object.assign(settings, values);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
  apply();
}
export const resetSettings = () => change({ ...structuredClone(DEFAULTS), players: settings.players });
apply();

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const moving = () => settings.animations && !calm.matches;
