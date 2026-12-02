/**
 * Dungeon = the 2D array (grid) that represents a level.
 *
 *   tiles[y][x]    terrain char ('#', '.', ',', '~', 'L', 'D', ...)       ← char[][] map in Java
 *   objects[y][x]  pickups / traps / chests lying on that tile (or null)
 *   enemyAt[y][x]  how many enemies currently stand on that tile
 *
 * Also owns the HashSets from the Java project:
 *   collected  (Set)  "x,y" of items already picked up  -> an item can never be collected twice
 *   activated  (Set)  "x,y" of traps already sprung     -> a trap only fires once
 *   revealed   (Set)  "x,y" of traps the player has detected
 */
import { TERRAIN, ITEM_CHARS, ENEMY_CHARS } from '../config.js';

const CHEST_LOOT = ['ruby', 'potion'];

export class Dungeon {
  constructor(levelDef) {
    this.def = levelDef;
    const rows = levelDef.map;
    this.rows = rows.length;
    this.cols = rows[0].length;
    this.tiles = [];
    this.objects = [];
    this.enemyAt = [];
    this.spawns = { player: { x: 1, y: 1 }, enemies: [] };
    this.collected = new Set();   // HashSet
    this.activated = new Set();   // HashSet
    this.revealed = new Set();    // HashSet
    this.version = 0;             // bumps when gates open / walls break (invalidates reachability caches)
    this.gateAnim = new Map();    // "x,y" -> 0..1 opening progress (visual only)
    this.crackAnim = new Map();
    this.exitUnlocked = false;
    this.exitPos = null;
    this.chestCount = 0;
    this.totalTreasure = 0;

    for (let y = 0; y < this.rows; y++) {
      if (rows[y].length !== this.cols) throw new Error(`Level ${levelDef.id}: row ${y} has width ${rows[y].length}, expected ${this.cols}`);
      this.tiles.push([]); this.objects.push([]); this.enemyAt.push([]);
      for (let x = 0; x < this.cols; x++) {
        const ch = rows[y][x];
        let tile = ch, obj = null;
        if (ch === 'P') { this.spawns.player = { x, y }; tile = '.'; }
        else if (ch === 'T') { tile = '.'; obj = { type: 'trap' }; }
        else if (ITEM_CHARS[ch]) {
          tile = '.';
          const id = ITEM_CHARS[ch];
          if (id === 'chest') obj = { type: 'chest', opened: false, loot: CHEST_LOOT, index: this.chestCount++ };
          else obj = { type: 'item', id };
          if (id === 'gold') this.totalTreasure += 1;
          if (id === 'ruby') this.totalTreasure += 1;
          if (id === 'chest') this.totalTreasure += 2;
        } else if (ENEMY_CHARS[ch]) {
          tile = '.';
          const t = ENEMY_CHARS[ch];
          this.spawns.enemies.push({ x, y, type: t === 'warden' ? levelDef.warden : t, warden: t === 'warden' || t === 'boss' });
        }
        if (!TERRAIN[tile]) throw new Error(`Level ${levelDef.id}: unknown tile '${ch}' at ${x},${y}`);
        if (tile === 'X') this.exitPos = { x, y };
        this.tiles[y].push(tile);
        this.objects[y].push(obj);
        this.enemyAt[y].push(0);
      }
    }
    this.torches = this._placeTorches();
  }

  key(x, y) { return `${x},${y}`; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows; }
  tile(x, y) { return this.inBounds(x, y) ? this.tiles[y][x] : '#'; }
  terrain(x, y) { return TERRAIN[this.tile(x, y)]; }

  /** Can the PLAYER stand in this tile? (lava is enterable — it just hurts) */
  walkable(x, y) { return this.terrain(x, y).walk; }
  opaque(x, y) { return this.terrain(x, y).opaque; }

  /** Pathfinding passability for a given agent profile. */
  passableFor(agent) {
    return (x, y) => {
      const t = this.terrain(x, y);
      if (!t.walk) return false;
      if (t.hazard === 'lava') return !!agent.lavaWalker;
      return true;
    };
  }
  /** Pathfinding cost for a given agent profile (Dijkstra weights). */
  costFor(agent) {
    return (x, y) => {
      const t = this.terrain(x, y);
      if (!t.walk) return Infinity;
      if (t.hazard === 'lava') return agent.lavaWalker ? 1 : Infinity;
      if (t.name === 'water' && agent.swims) return 1;
      let c = t.cost;
      if (agent.avoidTraps && this.objects[y][x]?.type === 'trap' && this.revealed.has(this.key(x, y)) && !this.activated.has(this.key(x, y))) c += 10;
      return c;
    };
  }
  /** True if any enterable tile on this level has a cost other than 1 for this agent. */
  hasWeightedTerrain(agent) {
    const cost = this.costFor({ ...agent, avoidTraps: false });
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const c = cost(x, y);
      if (Number.isFinite(c) && c !== 1) return true;
    }
    return false;
  }

  openGate(x, y) {
    if (this.tiles[y][x] !== 'D') return false;
    this.tiles[y][x] = '.'; this.gateAnim.set(this.key(x, y), 0); this.version++; return true;
  }
  breakWall(x, y) {
    if (this.tiles[y][x] !== 'C') return false;
    this.tiles[y][x] = '.'; this.crackAnim.set(this.key(x, y), 0); this.version++; return true;
  }
  unlockExit() {
    if (!this.exitPos || this.exitUnlocked) return false;
    this.tiles[this.exitPos.y][this.exitPos.x] = '.';
    this.exitUnlocked = true; this.version++; return true;
  }

  /** Torches are mounted on wall faces that the camera can see. Deterministic per level. */
  _placeTorches() {
    const out = [];
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      if (this.tiles[y][x] !== '#') continue;
      const h = (x * 73856093 ^ y * 19349663 ^ this.def.id * 83492791) >>> 0;
      if (h % 7 !== 0) continue;
      if (this.walkable(x, y + 1) && this.tiles[y + 1][x] !== 'L') out.push({ x, y, face: 'L', phase: (h % 100) / 16 });
      else if (this.walkable(x + 1, y) && this.tiles[y][x + 1] !== 'L') out.push({ x, y, face: 'R', phase: (h % 100) / 16 });
    }
    return out;
  }

  /** Supercover-ish line of sight between two world positions (tile units). */
  lineOfSight(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist / 0.2);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.opaque(Math.floor(x0 + dx * t), Math.floor(y0 + dy * t))) return false;
    }
    return true;
  }
}
