/** Isometric projection helpers. World units = tiles; tile (i,j) spans [i,i+1]x[j,j+1]. */
import { TW, TH } from '../config.js';

export const toScreen = (wx, wy) => ({ x: (wx - wy) * TW / 2, y: (wx + wy) * TH / 2 });
export const toWorld = (sx, sy) => ({ x: (sx / (TW / 2) + sy / (TH / 2)) / 2, y: (sy / (TH / 2) - sx / (TW / 2)) / 2 });
/** Screen-space px/s velocity -> world-space tiles/s velocity. */
export const screenVelToWorld = (sx, sy) => toWorld(sx, sy);
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Pixels travelled on screen per world tile along a world axis. */
export const PX_PER_TILE = Math.hypot(TW / 2, TH / 2);

/** Deterministic PRNG (mulberry32) so procedural art is identical every run. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
