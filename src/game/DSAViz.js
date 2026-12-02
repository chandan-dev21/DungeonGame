/**
 * DSA Lab: runs BFS / DFS / Dijkstra from the player to a chosen target using the SAME
 * functions the game AI uses, then replays the recorded trace step by step on the map.
 * It never pauses or alters gameplay.
 */
import { bfs, dfs, dijkstra } from '../dsa/pathfinding.js';

export class DSAViz {
  constructor() {
    this.algo = 'bfs'; this.targetKind = 'exit'; this.speed = 30;
    this.showCosts = true; this.showAllCosts = false; this.enemyPaths = true;
    this.result = null; this.index = 0; this.acc = 0; this.running = false;
    this.visited = new Set(); this.frontier = []; this.current = null; this.dist = new Map();
    this.target = null; this.compare = null; this.customTarget = null;
  }

  playerAgent() { return { avoidTraps: true }; }

  /** Resolve a target tile from the chosen kind. */
  resolveTarget(world) {
    const d = world.dungeon, p = world.player;
    let t = null;
    const find = (pred) => { let best = null, bd = Infinity; for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) { if (!pred(x, y)) continue; const dd = Math.abs(x - p.tile.x) + Math.abs(y - p.tile.y); if (dd < bd) { bd = dd; best = { x, y }; } } return best; };
    switch (this.targetKind) {
      case 'exit': t = d.exitPos; break;
      case 'dungeon_key': t = find((x, y) => d.objects[y][x]?.id === 'dungeon_key'); break;
      case 'silver_key': t = find((x, y) => d.objects[y][x]?.id === 'silver_key'); break;
      case 'enemy': { let best = null, bd = Infinity; for (const e of world.enemies) if (e.alive) { const dd = Math.abs(e.tile.x - p.tile.x) + Math.abs(e.tile.y - p.tile.y); if (dd < bd) { bd = dd; best = e.tile; } } t = best; break; }
      case 'item': t = find((x, y) => d.objects[y][x]?.type === 'item' || d.objects[y][x]?.type === 'chest'); break;
      case 'click': t = this.customTarget; break;
    }
    return t;
  }

  targetOptions(world) {
    const d = world.dungeon, has = (f) => { for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) if (f(d.objects[y][x])) return true; return false; };
    const o = [['exit', 'Exit']];
    if (has(o2 => o2?.id === 'dungeon_key')) o.push(['dungeon_key', 'Dungeon Key']);
    if (has(o2 => o2?.id === 'silver_key')) o.push(['silver_key', 'Silver Key']);
    if (world.enemies.some(e => e.alive)) o.push(['enemy', 'Nearest enemy']);
    if (has(o2 => o2?.type === 'item' || o2?.type === 'chest')) o.push(['item', 'Nearest pickup']);
    o.push(['click', 'Shift+click tile']);
    return o;
  }

  _compute(world, algo, target, trace) {
    const d = world.dungeon, p = world.player;
    const pass = (x, y) => d.walkable(x, y) && d.tile(x, y) !== 'L';
    const cost = d.costFor(this.playerAgent());
    let goal = { ...target };
    if (!pass(goal.x, goal.y)) {                         // locked exit / gate: aim for the nearest reachable neighbour
      let best = null, bd = Infinity;
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const nx = goal.x + dx, ny = goal.y + dy; if (pass(nx, ny)) { const dd = Math.abs(nx - p.tile.x) + Math.abs(ny - p.tile.y); if (dd < bd) { bd = dd; best = { x: nx, y: ny }; } } }
      if (best) goal = best;
    }
    const start = { x: p.tile.x, y: p.tile.y };
    if (algo === 'bfs') return { r: bfs(d, start, goal, pass, { trace }), goal };
    if (algo === 'dfs') return { r: dfs(d, start, goal, pass, { trace }), goal };
    return { r: dijkstra(d, start, goal, cost, { trace }), goal };
  }

  run(world) {
    const target = this.resolveTarget(world);
    if (!target) { this.error = 'No target available'; return false; }
    this.error = null;
    const { r, goal } = this._compute(world, this.algo, target, true);
    this.result = r; this.index = 0; this.acc = 0; this.running = true;
    this.visited = new Set(); this.frontier = []; this.current = null; this.dist = new Map(); this.target = goal;
    return true;
  }

  /** Run all three on the same target (instant) and keep a comparison table. */
  runCompare(world) {
    const target = this.resolveTarget(world);
    if (!target) { this.error = 'No target available'; return; }
    this.error = null;
    this.compare = ['bfs', 'dfs', 'dijkstra'].map(a => {
      const { r } = this._compute(world, a, target, false);
      return { algo: r.algorithm, found: r.found, visited: r.visitedOrder.length, steps: r.path.length ? r.path.length - 1 : 0, cost: r.cost, structure: r.structureName };
    });
  }

  clear() { this.result = null; this.running = false; this.visited = new Set(); this.frontier = []; this.current = null; this.target = null; this.dist = new Map(); this.index = 0; }

  update(dt) {
    const r = this.result; if (!r || !this.running) return;
    this.acc += dt * this.speed;
    while (this.acc >= 1 && this.index < r.trace.length) {
      this.acc -= 1;
      const s = r.trace[this.index++];
      const k = `${s.cell.x},${s.cell.y}`;
      this.visited.add(k); if (s.dist !== undefined) this.dist.set(k, s.dist);
      this.current = s.cell; this.frontier = s.structure;
    }
    if (this.index >= r.trace.length) { this.running = false; this.frontier = []; }
  }

  get done() { return !!this.result && this.index >= this.result.trace.length; }

  /** Object the renderer draws. */
  view() {
    if (!this.result) return { visited: [], frontier: [], showCosts: this.showCosts, showAllCosts: this.showAllCosts, enemyPaths: this.enemyPaths, target: null };
    return {
      visited: this.visited, frontier: this.frontier, current: this.done ? null : this.current,
      path: this.done ? this.result.path : null, dist: this.result.algorithm === 'Dijkstra' ? this.dist : null,
      showCosts: this.showCosts, showAllCosts: this.showAllCosts, enemyPaths: this.enemyPaths, target: this.target,
    };
  }
}
