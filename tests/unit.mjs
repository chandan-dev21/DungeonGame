// Unit tests: DSA structures, pathfinding, level solvability (via DFS), save validation.
// Run:  node tests/unit.mjs
import { Stack } from '../src/dsa/Stack.js';
import { Queue } from '../src/dsa/Queue.js';
import { PriorityQueue } from '../src/dsa/PriorityQueue.js';
import { bfs, dfs, dijkstra, floodReachable } from '../src/dsa/pathfinding.js';
import { LEVELS } from '../src/levels.js';
import { Dungeon } from '../src/core/Dungeon.js';
import { Inventory } from '../src/game/Inventory.js';
import { sanitize, SaveManager } from '../src/save/SaveManager.js';
import { ENEMIES } from '../src/config.js';

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } };
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };

console.log('Data structures');
t('Stack is LIFO', () => { const s = new Stack(); s.push(1).push(2).push(3); eq([s.pop(), s.pop(), s.pop()], [3, 2, 1]); ok(s.isEmpty()); });
t('Stack capacity drops oldest', () => { const s = new Stack(2); s.push(1).push(2).push(3); eq(s.items, [2, 3]); });
t('Queue is FIFO + compacts', () => { const q = new Queue(); for (let i = 0; i < 500; i++) q.enqueue(i); for (let i = 0; i < 400; i++) eq(q.dequeue(), i); eq(q.size, 100); eq(q.peek(), 400); });
t('PriorityQueue pops ascending', () => { const p = new PriorityQueue(); [5, 1, 9, 3, 7, 2].forEach(v => p.push(v)); const out = []; while (!p.isEmpty()) out.push(p.pop()); eq(out, [1, 2, 3, 5, 7, 9]); });
t('PriorityQueue custom comparator (enemy damage, strongest first)', () => { const p = new PriorityQueue((a, b) => b.dmg - a.dmg); p.push({ dmg: 5 }); p.push({ dmg: 22 }); p.push({ dmg: 8 }); eq(p.pop().dmg, 22); });
t('Inventory HashMap add/use/qty', () => { const i = new Inventory(); i.add('potion'); i.add('potion'); eq(i.qty('potion'), 2); ok(i.use('potion')); ok(i.use('potion')); ok(!i.use('potion')); ok(!i.has('potion')); });

console.log('Pathfinding');
const open = (w, h, walls = []) => { const W = new Set(walls.map(([x, y]) => x + ',' + y)); return { grid: { cols: w, rows: h }, pass: (x, y) => !W.has(x + ',' + y) }; };
t('BFS finds shortest path (open grid)', () => { const { grid, pass } = open(8, 8); const r = bfs(grid, { x: 0, y: 0 }, { x: 7, y: 7 }, pass); eq(r.cost, 14); });
t('BFS routes around a wall', () => { const { grid, pass } = open(5, 5, [[1, 0], [1, 1], [1, 2], [1, 3]]); const r = bfs(grid, { x: 0, y: 0 }, { x: 2, y: 0 }, pass); eq(r.cost, 10); });
t('BFS reports no path when sealed', () => { const { grid, pass } = open(5, 5, [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4]]); ok(!bfs(grid, { x: 0, y: 0 }, { x: 4, y: 0 }, pass).found); });
t('DFS finds a valid path (maybe longer than BFS)', () => { const { grid, pass } = open(8, 8); const d = dfs(grid, { x: 0, y: 0 }, { x: 7, y: 7 }, pass); ok(d.found && d.cost >= 14); for (let i = 1; i < d.path.length; i++) eq(Math.abs(d.path[i].x - d.path[i - 1].x) + Math.abs(d.path[i].y - d.path[i - 1].y), 1); });
t('Dijkstra beats BFS on weighted grid', () => {
  // 5x3: direct row costs 9 per tile, detour along the top costs 1
  const grid = { cols: 5, rows: 3 };
  const cost = (x, y) => (y === 1 && x > 0 && x < 4 ? 9 : 1);
  const r = dijkstra(grid, { x: 0, y: 1 }, { x: 4, y: 1 }, cost);
  ok(r.cost < 9 * 3 + 1, 'should detour, cost=' + r.cost); eq(r.cost, 6);
  const b = bfs(grid, { x: 0, y: 1 }, { x: 4, y: 1 }, () => true); eq(b.cost, 4);
});
t('Dijkstra equals BFS when all costs are 1', () => { const { grid } = open(9, 9); const a = dijkstra(grid, { x: 0, y: 0 }, { x: 8, y: 5 }, () => 1); eq(a.cost, 13); });
t('Trace is recorded for the debug panel', () => { const { grid, pass } = open(4, 4); const r = bfs(grid, { x: 0, y: 0 }, { x: 3, y: 3 }, pass, { trace: true }); ok(r.trace.length === r.visitedOrder.length && r.trace[0].structure !== undefined); });
t('floodReachable (iterative DFS)', () => { const { grid, pass } = open(4, 4, [[2, 0], [2, 1], [2, 2], [2, 3]]); const f = floodReachable(grid, { x: 0, y: 0 }, pass); ok(f[0] && !f[3]); });

console.log('Levels (validated with the same algorithms the game uses)');
for (const def of LEVELS) {
  t(`Level ${def.id} "${def.name}" parses`, () => { const d = new Dungeon(def); ok(d.cols >= 20 && d.rows >= 15); ok(d.exitPos, 'has exit'); });
  t(`Level ${def.id} is solvable (DFS reachability with gates/walls opened)`, () => {
    const d = new Dungeon(def);
    const grid = { cols: d.cols, rows: d.rows };
    // Treat gates, cracked walls and the exit as passable (they open with keys / E).
    const pass = (x, y) => { const c = d.tile(x, y); return d.terrain(x, y).walk || c === 'D' || c === 'C' || c === 'X'; };
    const reach = floodReachable(grid, d.spawns.player, pass);
    const at = (x, y) => reach[y * d.cols + x];
    ok(at(d.exitPos.x, d.exitPos.y), 'exit reachable');
    let keys = { silver: 0, dungeon: 0 }, gates = 0;
    for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) {
      const o = d.objects[y][x];
      if (o && !at(x, y)) throw new Error(`object ${o.type}/${o.id || ''} at ${x},${y} unreachable`);
      if (o?.id === 'silver_key') keys.silver++;
      if (o?.id === 'dungeon_key') keys.dungeon++;
      if (d.tile(x, y) === 'D') gates++;
    }
    eq(keys.dungeon, 1, 'one dungeon key'); ok(keys.silver >= gates, 'enough silver keys for gates');
    for (const e of d.spawns.enemies) ok(at(e.x, e.y), `enemy ${e.type} at ${e.x},${e.y} on reachable tile`);
    ok(d.spawns.enemies.some(e => e.warden), 'has a warden');
  });
  t(`Level ${def.id} is solvable WITHOUT opening gates early (silver key reachable first)`, () => {
    const d = new Dungeon(def);
    const grid = { cols: d.cols, rows: d.rows };
    // Cracked walls openable, gates closed: silver key must be reachable.
    const pass = (x, y) => d.terrain(x, y).walk || d.tile(x, y) === 'C';
    const reach = floodReachable(grid, d.spawns.player, pass);
    for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) if (d.objects[y][x]?.id === 'silver_key') ok(reach[y * d.cols + x], 'silver key reachable before any gate');
  });
}
t('Level 2/3/4/5 use weighted terrain or hazards', () => {
  ok(new Dungeon(LEVELS[1]).hasWeightedTerrain(ENEMIES.goblin));
  ok(new Dungeon(LEVELS[2]).hasWeightedTerrain(ENEMIES.goblin));
  ok(!new Dungeon(LEVELS[0]).hasWeightedTerrain(ENEMIES.goblin), 'level 1 is unweighted -> BFS');
});


console.log('Level fairness');
for (const def of LEVELS) {
  t(`Level ${def.id}: exit, both keys, and every enemy reachable WITHOUT touching lava`, () => {
    const d = new Dungeon(def), grid = { cols: d.cols, rows: d.rows };
    const pass = (x, y) => (d.terrain(x, y).walk && d.tile(x, y) !== 'L') || ['D', 'C', 'X'].includes(d.tile(x, y));
    const reach = floodReachable(grid, d.spawns.player, pass), at = (x, y) => reach[y * d.cols + x];
    ok(at(d.exitPos.x, d.exitPos.y), 'exit');
    for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) {
      const o = d.objects[y][x];
      if (o && ['silver_key', 'dungeon_key'].includes(o.id)) ok(at(x, y), o.id + ' needs lava');
    }
    for (const e of d.spawns.enemies) if (e.type !== 'fire') ok(at(e.x, e.y), e.type + ' spawns where it cannot walk');
  });
}

console.log('Save system');
t('sanitize rejects garbage', () => { const s = sanitize({ unlocked: 'x', loadouts: 5, settings: { master: 99 } }); eq(s.unlocked, 1); eq(s.settings.master, 1); });
t('sanitize clamps hp & unknown weapon', () => { const s = sanitize({ unlocked: 2, loadouts: { 1: { maxHp: 100, hp: 9999, weapon: 'laser' }, 2: {} } }); eq(s.loadouts[1].hp, 100); eq(s.loadouts[1].weapon, 'old_blade'); });
t('SaveManager survives corrupted JSON', () => { const st = { getItem: () => '{not json', setItem() {} }; const m = new SaveManager(st); eq(m.data.unlocked, 1); });
t('SaveManager round trip + level unlock', () => {
  const store = {}; const st = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  const m = new SaveManager(st); m.newGame();
  m.completeLevel(1, { score: 500, stars: 2, time: 80 }, { maxHp: 120, hp: 60, weapon: 'iron_sword', armor: null, potions: 2, score: 500 });
  const m2 = new SaveManager(st); eq(m2.data.unlocked, 2); eq(m2.loadoutFor(2).weapon, 'iron_sword'); eq(m2.loadoutFor(2).hp, 85);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
