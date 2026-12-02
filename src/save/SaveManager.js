/**
 * Save system (localStorage). Everything read from storage is validated and
 * clamped, so a corrupted / hand-edited save can never crash the game.
 */
import { SAVE_KEY, ITEMS } from '../config.js';

export const MAX_LEVEL = 5;

const DEFAULT_SETTINGS = { master: 0.8, music: 0.55, sfx: 0.8, muted: false, shake: true, touch: 'auto' };

export function defaultLoadout() {
  return { maxHp: 100, hp: 100, weapon: 'old_blade', armor: null, potions: 0, score: 0 };
}
export function defaultSave() {
  return { version: 1, unlocked: 1, nextLevel: 1, started: false, loadouts: { 1: defaultLoadout() }, best: {}, settings: { ...DEFAULT_SETTINGS } };
}

const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const WEAPONS = new Set(['old_blade', ...Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'weapon')]);
const ARMORS = new Set(Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'armor'));

function cleanLoadout(l) {
  const d = defaultLoadout();
  if (!l || typeof l !== 'object') return d;
  const maxHp = Math.round(num(l.maxHp, 50, 400, d.maxHp));
  return {
    maxHp,
    hp: Math.round(num(l.hp, 1, maxHp, maxHp)),
    weapon: WEAPONS.has(l.weapon) ? l.weapon : d.weapon,
    armor: ARMORS.has(l.armor) ? l.armor : null,
    potions: Math.round(num(l.potions, 0, 99, 0)),
    score: Math.round(num(l.score, 0, 9_999_999, 0)),
  };
}

export function sanitize(raw) {
  const s = defaultSave();
  if (!raw || typeof raw !== 'object') return s;
  s.unlocked = Math.round(num(raw.unlocked, 1, MAX_LEVEL, 1));
  s.nextLevel = Math.round(num(raw.nextLevel, 1, s.unlocked, 1));
  s.started = raw.started === true;
  s.loadouts = {};
  for (let i = 1; i <= s.unlocked; i++) s.loadouts[i] = cleanLoadout(raw.loadouts?.[i]);
  s.best = {};
  if (raw.best && typeof raw.best === 'object') {
    for (let i = 1; i <= MAX_LEVEL; i++) {
      const b = raw.best[i];
      if (b && typeof b === 'object') s.best[i] = {
        score: Math.round(num(b.score, 0, 9_999_999, 0)),
        stars: Math.round(num(b.stars, 0, 3, 0)),
        time: Math.round(num(b.time, 0, 99_999, 0)),
      };
    }
  }
  const st = raw.settings || {};
  s.settings = {
    master: num(st.master, 0, 1, DEFAULT_SETTINGS.master),
    music: num(st.music, 0, 1, DEFAULT_SETTINGS.music),
    sfx: num(st.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
    muted: st.muted === true,
    shake: st.shake !== false,
    touch: ['auto', 'on', 'off'].includes(st.touch) ? st.touch : 'auto',
  };
  return s;
}

export class SaveManager {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = this.load();
  }
  load() {
    try {
      const txt = this.storage?.getItem(SAVE_KEY);
      return sanitize(txt ? JSON.parse(txt) : null);
    } catch { return defaultSave(); }          // corrupted JSON or storage blocked
  }
  save() {
    try { this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data)); return true; }
    catch { return false; }                    // private mode / quota: game keeps working
  }
  get hasProgress() { return this.data.started; }
  newGame() {
    const settings = this.data.settings;
    this.data = defaultSave(); this.data.settings = settings; this.data.started = true;
    this.save();
  }
  loadoutFor(level) { return { ...(this.data.loadouts[level] || this.data.loadouts[this.data.unlocked] || defaultLoadout()) }; }
  /** Called when a level is completed. `end` = loadout at the moment of completion. */
  completeLevel(level, result, end) {
    const d = this.data;
    const prev = d.best[level];
    if (!prev || result.score > prev.score) d.best[level] = { score: result.score, stars: Math.max(result.stars, prev?.stars || 0), time: result.time };
    else d.best[level].stars = Math.max(prev.stars, result.stars);
    if (level < MAX_LEVEL) {
      d.unlocked = Math.max(d.unlocked, level + 1);
      d.loadouts[level + 1] = cleanLoadout({ ...end, hp: Math.min(end.maxHp, end.hp + 25) });
      d.nextLevel = Math.max(d.nextLevel, level + 1);
    }
    d.started = true;
    this.save();
  }
  setSetting(k, v) { this.data.settings[k] = v; this.save(); }
}
