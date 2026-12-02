/** Central game configuration: terrain, items, enemies, themes, tuning constants. */

export const TW = 72;          // iso tile width  (px at zoom 1)
export const TH = 36;          // iso tile height
export const WALL_H = 46;      // wall block height

export const SAVE_KEY = 'dungeon-escape-save-v1';

export const PLAYER = {
  maxHp: 100, baseDamage: 10, speed: 3.6, radius: 0.24,
  attackCooldown: 0.42, attackRange: 1.45, attackArc: Math.PI * 0.62,
  iframes: 0.65, potionHeal: 35, undoCooldown: 0.22,
};

/**
 * Terrain legend. `cost` is the pathfinding weight (original Java: '2' and '3' tiles).
 * `walk` = can be entered by default; `opaque` = blocks line of sight.
 */
export const TERRAIN = {
  '#': { name: 'wall',    walk: false, opaque: true,  cost: Infinity },
  '.': { name: 'floor',   walk: true,  opaque: false, cost: 1 },
  ',': { name: 'rubble',  walk: true,  opaque: false, cost: 2, speed: 0.78 },
  '~': { name: 'water',   walk: true,  opaque: false, cost: 3, speed: 0.55 },
  'L': { name: 'lava',    walk: true,  opaque: false, cost: Infinity, hazard: 'lava' },
  'V': { name: 'void',    walk: false, opaque: false, cost: Infinity },
  'D': { name: 'gate',    walk: false, opaque: false, cost: Infinity },
  'C': { name: 'cracked', walk: false, opaque: true,  cost: Infinity },
  'X': { name: 'exit',    walk: false, opaque: false, cost: Infinity },
  'o': { name: 'barrel',  walk: false, opaque: false, cost: Infinity },
  'O': { name: 'orb',     walk: false, opaque: false, cost: Infinity },
};

/** Chars that sit on top of a floor tile (entities / pickups / traps). */
export const ITEM_CHARS = {
  h: 'potion', k: 'silver_key', K: 'dungeon_key', s: 'iron_sword', w: 'knight_blade',
  f: 'flame_sword', a: 'wooden_shield', A: 'knight_shield', c: 'heart_crystal',
  g: 'gold', r: 'ruby', x: 'chest',
};
export const ENEMY_CHARS = { '1': 'goblin', '2': 'skeleton', '3': 'guard', '4': 'fire', '5': 'boss', W: 'warden' };

/** Item definitions. `score` feeds the score system; weapons have `damage` (total attack). */
export const ITEMS = {
  potion:         { name: 'Health Potion',  kind: 'consumable', desc: 'Restores 35 health. Press H.', color: '#ff4a5e' },
  silver_key:     { name: 'Silver Key',     kind: 'key',        desc: 'Opens one iron gate.',          color: '#cfd8e8' },
  dungeon_key:    { name: 'Dungeon Key',    kind: 'key',        desc: 'Unlocks the level exit.',       color: '#ffcb4d' },
  iron_sword:     { name: 'Iron Sword',     kind: 'weapon', damage: 20, desc: 'Attack 20.',          color: '#b9c4d6' },
  knight_blade:   { name: "Knight's Blade", kind: 'weapon', damage: 28, desc: 'Attack 28.',          color: '#9ad0ff' },
  flame_sword:    { name: 'Flame Sword',    kind: 'weapon', damage: 38, desc: 'Attack 38.',          color: '#ff8a2a' },
  wooden_shield:  { name: 'Wooden Shield',  kind: 'armor',  reduce: 0.15, desc: 'Takes 15% less damage.', color: '#b07a45' },
  knight_shield:  { name: 'Knight Shield',  kind: 'armor',  reduce: 0.30, desc: 'Takes 30% less damage.', color: '#8fb2d8' },
  heart_crystal:  { name: 'Heart Crystal',  kind: 'upgrade', desc: '+20 max health, heals 20.', color: '#ff6bd6' },
  gold:           { name: 'Gold',           kind: 'treasure', score: 50,  desc: 'Adds to your score.', color: '#ffd24a' },
  ruby:           { name: 'Ruby',           kind: 'treasure', score: 250, desc: 'A rare gem. Big score.', color: '#ff2f5b' },
};
export const BASE_WEAPON = { id: 'old_blade', name: 'Old Blade', damage: 10 };

/** Enemy archetypes. speed = tiles/second. */
export const ENEMIES = {
  goblin:   { name: 'Goblin',          hp: 30,  dmg: 6,  speed: 2.3, range: 0.95, detect: 6.5, windup: 0.38, cooldown: 1.1, score: 100, size: 1.0 },
  skeleton: { name: 'Skeleton',        hp: 40,  dmg: 7,  speed: 3.0, range: 1.0,  detect: 7.5, windup: 0.30, cooldown: 0.9, score: 150, size: 1.0 },
  guard:    { name: 'Dungeon Guard',   hp: 85,  dmg: 14, speed: 1.9, range: 1.15, detect: 7,   windup: 0.55, cooldown: 1.5, score: 300, size: 1.2 },
  fire:     { name: 'Fire Monster',    hp: 70,  dmg: 10, speed: 1.9, range: 1.0,  detect: 8.5, windup: 0.45, cooldown: 1.2, score: 350, size: 1.25,
              ranged: { range: 5.5, dmg: 12, cooldown: 2.6, speed: 6 }, lavaWalker: true },
  boss:     { name: 'Dungeon Boss',    hp: 560, dmg: 24, speed: 2.3, range: 1.7,  detect: 99,  windup: 0.8,  cooldown: 1.7, score: 2000, size: 2.0,
              slam: { radius: 2.8, dmg: 28, cooldown: 4.2 }, summonAt: 0.5 },
};
export const WARDEN = { hp: 2.2, dmg: 1.25, size: 1.2, score: 3, names: {
  goblin: 'Goblin Warden', skeleton: 'Skeleton Captain', guard: 'Gate Warden', fire: 'Magma Warden', boss: 'Dungeon Boss' } };

export const TRAP_DAMAGE = 15;
export const LAVA_DPS = 18;

/** Per-level visual themes (palette values are CSS colours). */
export const THEMES = {
  dungeon:  { floor: ['#6a5848', '#5e4e40'], floorLine: '#2e241c', wall: '#4a3d31', wallTop: '#6b5a49', wallLine: '#251c15', ambient: [8, 5, 10], dark: 0.74, torch: [255, 150, 60],  lantern: 4.6, music: { root: 110, scale: [0, 3, 5, 7, 10], tempo: 62 } },
  fortress: { floor: ['#50485f', '#463e55'], floorLine: '#231e2d', wall: '#352f45', wallTop: '#524a66', wallLine: '#1a1623', ambient: [10, 6, 18], dark: 0.84, torch: [210, 140, 255], lantern: 3.9, music: { root: 98,  scale: [0, 2, 3, 7, 8],  tempo: 56 } },
  flooded:  { floor: ['#47606b', '#3d5560'], floorLine: '#1b2b33', wall: '#2b4049', wallTop: '#46636e', wallLine: '#142027', ambient: [4, 12, 20], dark: 0.74, torch: [120, 220, 255], lantern: 4.4, music: { root: 123, scale: [0, 2, 5, 7, 9],  tempo: 58 } },
  lava:     { floor: ['#593a2e', '#4f3228'], floorLine: '#24130d', wall: '#3a211a', wallTop: '#5c382b', wallLine: '#1d0f0a', ambient: [20, 5, 4], dark: 0.66, torch: [255, 110, 40],  lantern: 4.8, music: { root: 82,  scale: [0, 1, 5, 7, 8],  tempo: 70 } },
  abyss:    { floor: ['#403a5c', '#383253'], floorLine: '#16112a', wall: '#241f3d', wallTop: '#3e3760', wallLine: '#0f0b1e', ambient: [8, 4, 20], dark: 0.86, torch: [90, 255, 220],  lantern: 4.0, music: { root: 73,  scale: [0, 1, 3, 6, 7],  tempo: 66 } },
};
