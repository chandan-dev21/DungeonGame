/**
 * Pathfinding algorithms ported from the Java PathFinder class.
 *
 *   bfs      — Queue            — shortest path when every step costs the same
 *   dfs      — Stack            — explores deep first; finds *a* path, not the shortest
 *   dijkstra — PriorityQueue    — cheapest path when terrain has different costs
 *   floodReachable — Stack(DFS) — which cells can be reached at all (used for AI + level validation)
 *
 * Every search can return a `trace` (list of steps) so the DSA debug mode can replay it.
 * Cells are {x, y}; a cell is identified by key = y * cols + x.
 *
 * `grid`   : any object with { cols, rows }
 * `passable(x,y)` : boolean   — may this cell be entered?
 * `cost(x,y)`     : number    — cost to ENTER a cell (Dijkstra only), Infinity = blocked
 */
import { Queue } from './Queue.js';
import { Stack } from './Stack.js';
import { PriorityQueue } from './PriorityQueue.js';

// Same neighbour order as the Java DIRECTIONS array: up, down, left, right.
export const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

const inBounds = (g, x, y) => x >= 0 && y >= 0 && x < g.cols && y < g.rows;

function rebuild(parent, cols, start, goal) {
  const path = [];
  let k = goal.y * cols + goal.x;
  const startKey = start.y * cols + start.x;
  while (k !== startKey) {
    path.push({ x: k % cols, y: (k / cols) | 0 });
    k = parent[k];
    if (k === undefined || k < 0) return [];
  }
  path.push({ x: start.x, y: start.y });
  return path.reverse();
}

function makeResult(algorithm, path, visitedOrder, trace, extra = {}) {
  return { algorithm, found: path.length > 0, path, visitedOrder, trace, ...extra };
}

/** Breadth-First Search — Queue (FIFO). Guarantees the fewest steps. */
export function bfs(grid, start, goal, passable, opts = {}) {
  const { cols } = grid;
  const parent = new Int32Array(grid.cols * grid.rows).fill(-1);
  const seen = new Uint8Array(grid.cols * grid.rows);
  const queue = new Queue();
  const order = [], trace = opts.trace ? [] : null;
  const sKey = start.y * cols + start.x;
  seen[sKey] = 1;
  queue.enqueue(start);
  let reached = false;
  while (!queue.isEmpty()) {
    const cur = queue.dequeue();
    order.push(cur);
    if (trace) trace.push({ cell: cur, structure: queue.snapshot(8), size: queue.size });
    if (cur.x === goal.x && cur.y === goal.y) { reached = true; break; }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(grid, nx, ny)) continue;
      const k = ny * cols + nx;
      const isGoal = nx === goal.x && ny === goal.y;
      if (seen[k] || (!isGoal && !passable(nx, ny))) continue;
      seen[k] = 1;
      parent[k] = cur.y * cols + cur.x;
      queue.enqueue({ x: nx, y: ny });
    }
  }
  const path = reached ? rebuild(parent, cols, start, goal) : [];
  return makeResult('BFS', path, order, trace, { structureName: 'Queue (FIFO)', cost: path.length ? path.length - 1 : Infinity });
}

/** Depth-First Search — Stack (LIFO). Finds a path, usually NOT the shortest. */
export function dfs(grid, start, goal, passable, opts = {}) {
  const { cols } = grid;
  const parent = new Int32Array(grid.cols * grid.rows).fill(-1);
  const seen = new Uint8Array(grid.cols * grid.rows);
  const stack = new Stack();
  const order = [], trace = opts.trace ? [] : null;
  seen[start.y * cols + start.x] = 1;
  stack.push(start);
  let reached = false;
  while (!stack.isEmpty()) {
    const cur = stack.pop();
    order.push(cur);
    if (trace) trace.push({ cell: cur, structure: stack.snapshot(8), size: stack.size });
    if (cur.x === goal.x && cur.y === goal.y) { reached = true; break; }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(grid, nx, ny)) continue;
      const k = ny * cols + nx;
      const isGoal = nx === goal.x && ny === goal.y;
      if (seen[k] || (!isGoal && !passable(nx, ny))) continue;
      seen[k] = 1;
      parent[k] = cur.y * cols + cur.x;
      stack.push({ x: nx, y: ny });
    }
  }
  const path = reached ? rebuild(parent, cols, start, goal) : [];
  return makeResult('DFS', path, order, trace, { structureName: 'Stack (LIFO)', cost: path.length ? path.length - 1 : Infinity });
}

/** Dijkstra — PriorityQueue (min-heap on accumulated cost). Cheapest path on weighted terrain. */
export function dijkstra(grid, start, goal, cost, opts = {}) {
  const { cols } = grid;
  const n = grid.cols * grid.rows;
  const dist = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const pq = new PriorityQueue((a, b) => a.cost - b.cost);
  const order = [], trace = opts.trace ? [] : null;
  const sKey = start.y * cols + start.x;
  dist[sKey] = 0;
  pq.push({ x: start.x, y: start.y, cost: 0 });
  let reached = false;
  while (!pq.isEmpty()) {
    const cur = pq.pop();
    const ck = cur.y * cols + cur.x;
    if (cur.cost > dist[ck]) continue;           // stale heap entry
    order.push(cur);
    if (trace) trace.push({ cell: cur, structure: pq.snapshot(8), size: pq.size, dist: cur.cost });
    if (cur.x === goal.x && cur.y === goal.y) { reached = true; break; }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(grid, nx, ny)) continue;
      const c = cost(nx, ny);
      if (!Number.isFinite(c)) continue;
      const nk = ny * cols + nx;
      const nc = cur.cost + c;
      if (nc < dist[nk]) {
        dist[nk] = nc;
        parent[nk] = ck;
        pq.push({ x: nx, y: ny, cost: nc });
      }
    }
  }
  const path = reached ? rebuild(parent, cols, start, goal) : [];
  return makeResult('Dijkstra', path, order, trace, {
    structureName: 'PriorityQueue (min-heap)',
    cost: reached ? dist[goal.y * cols + goal.x] : Infinity,
    dist,
  });
}

/**
 * Iterative DFS flood fill (explicit Stack, so no recursion-depth problems).
 * Returns a Uint8Array flag per cell: 1 = reachable from `start`.
 */
export function floodReachable(grid, start, passable) {
  const { cols } = grid;
  const seen = new Uint8Array(grid.cols * grid.rows);
  const stack = new Stack();
  seen[start.y * cols + start.x] = 1;
  stack.push(start);
  while (!stack.isEmpty()) {
    const cur = stack.pop();
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(grid, nx, ny)) continue;
      const k = ny * cols + nx;
      if (seen[k] || !passable(nx, ny)) continue;
      seen[k] = 1;
      stack.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/**
 * Picks the algorithm an agent should use for its terrain:
 * if every enterable cell costs the same -> BFS (fewer operations, same answer);
 * otherwise -> Dijkstra.  This mirrors the course rule "BFS for unweighted, Dijkstra for weighted".
 */
export function planPath(grid, start, goal, passable, cost, opts = {}) {
  if (opts.weighted) return dijkstra(grid, start, goal, cost, opts);
  return bfs(grid, start, goal, passable, opts);
}
