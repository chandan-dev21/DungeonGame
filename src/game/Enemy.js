/**
 * Enemy AI.
 *
 *  idle  --(player inside detect range AND reachable)-->  chase
 *  chase --(in attack range + line of sight)-->           windup --> strike --> recover --> chase
 *  chase --(player further than 1.7 x detect range)-->    return (walk home) --> idle
 *
 * Navigation (no teleporting — enemies walk tile to tile on a computed path):
 *   - every time the enemy reaches a tile centre it RE-PLANS from where it stands to where the player is now
 *   - terrain with equal costs  -> BFS (Queue)
 *   - terrain with weighted costs (rubble, water) -> Dijkstra (PriorityQueue)
 *   - DFS flood fill (Stack) decides whether the player is reachable at all, so enemies
 *     separated by a locked gate don't pointlessly run at the wall.
 */
import { ENEMIES, WARDEN } from '../config.js';
import { planPath, floodReachable } from '../dsa/pathfinding.js';
import { moveWithCollision } from './Player.js';

const AGENT_FLAGS = { skeleton: { swims: true }, fire: { lavaWalker: true } };

export class Enemy {
  constructor(spawn, world) {
    const base = ENEMIES[spawn.type];
    this.type = spawn.type;
    this.warden = !!spawn.warden;
    const w = this.warden && spawn.type !== 'boss';
    this.def = { ...base };
    if (w) { this.def.hp = Math.round(base.hp * WARDEN.hp); this.def.dmg = Math.round(base.dmg * WARDEN.dmg); this.def.size = base.size * WARDEN.size; this.def.score = base.score * WARDEN.score; }
    this.name = this.warden ? WARDEN.names[spawn.type] : base.name;
    this.hp = this.maxHp = this.def.hp;
    this.x = spawn.x + 0.5; this.y = spawn.y + 0.5;
    this.home = { x: spawn.x, y: spawn.y };
    this.agent = { ...(AGENT_FLAGS[spawn.type] || {}), lavaWalker: !!base.lavaWalker, avoidTraps: false };
    this.algo = world.dungeon.hasWeightedTerrain(this.agent) ? 'dijkstra' : 'bfs';
    this.state = 'idle'; this.stateT = 0;
    this.path = []; this.wp = null;
    this.cd = 0.6 + Math.random() * 0.6; this.rangedCd = 1 + Math.random(); this.slamCd = 3;
    this.hurtT = 0; this.flashT = 0; this.deadT = -1; this.kx = 0; this.ky = 0;
    this.fx = -1; this.fy = 0; this.walkT = Math.random() * 6; this.moving = false;
    this.summoned = false; this.aggro = false; this.seed = Math.random() * 100;
    this.lastPlan = null;                       // kept for the DSA overlay
    this.reach = null; this.reachVersion = -1; this.reachKey = '';
  }
  get alive() { return this.deadT < 0; }
  get tile() { return { x: Math.floor(this.x), y: Math.floor(this.y) }; }
  get attackPower() { return this.def.dmg; }

  hurt(world, dmg, kx, ky, heavy) {
    if (!this.alive) return;
    this.hp -= dmg; this.flashT = 0.14;
    this.aggro = true;
    const resist = this.type === 'boss' ? 0.15 : 1;
    this.kx += kx * (heavy ? 5.5 : 3.2) * resist; this.ky += ky * (heavy ? 5.5 : 3.2) * resist;
    // Hit-stun: only interrupts enemies that are NOT already committed to an attack
    // (otherwise a player could stun-lock every enemy and never be hit).
    const committed = this.state === 'windup' || this.state === 'cast' || this.state === 'slam';
    if (!committed) { this.hurtT = this.type === 'boss' ? 0.04 : 0.2; if (this.type !== 'boss') { this.state = 'stagger'; this.stateT = 0; } }
    if (this.hp <= 0) { this.hp = 0; this.die(world); }
  }
  die(world) { this.deadT = 0; this.state = 'dead'; world.onEnemyDied(this); }

  /** Cached DFS reachability from the enemy's tile (rebuilt when a gate opens / wall breaks). */
  canReach(world, tx, ty) {
    const t = this.tile;
    const key = `${t.x},${t.y}`;
    if (!this.reach || this.reachVersion !== world.dungeon.version || this.reachKey !== key) {
      this.reach = floodReachable(world.dungeon, t, world.dungeon.passableFor(this.agent));
      this.reachVersion = world.dungeon.version; this.reachKey = key;
    }
    return this.reach[ty * world.dungeon.cols + tx] === 1;
  }

  plan(world, goal) {
    const d = world.dungeon, start = this.tile;
    const passable = d.passableFor(this.agent), cost = d.costFor(this.agent);
    const res = planPath(d, start, goal, passable, cost, { weighted: this.algo === 'dijkstra' });
    this.lastPlan = { algorithm: res.algorithm, path: res.path, cost: res.cost, visited: res.visitedOrder.length };
    this.path = res.path;
    this.wp = res.path.length > 1 ? res.path[1] : null;
    return res;
  }

  stepToward(world, dt, tx, ty, speedMul = 1) {
    const d = world.dungeon;
    const terr = d.terrain(Math.floor(this.x), Math.floor(this.y));
    let sp = this.def.speed * speedMul;
    if (terr.speed && !(terr.name === 'water' && this.agent.swims)) sp *= terr.speed;
    const dx = tx - this.x, dy = ty - this.y, dd = Math.hypot(dx, dy);
    if (dd < 0.001) return true;
    const mv = Math.min(dd, sp * dt);
    this.x += dx / dd * mv; this.y += dy / dd * mv;
    this.fx = dx / dd; this.fy = dy / dd;
    this.walkT += dt * 7; this.moving = true;
    return dd - mv < 0.02;
  }

  update(world, dt) {
    const p = world.player, d = world.dungeon;
    if (!this.alive) { this.deadT += dt; return; }
    this.cd -= dt; this.rangedCd -= dt; this.slamCd -= dt;
    this.hurtT = Math.max(0, this.hurtT - dt); this.flashT = Math.max(0, this.flashT - dt);
    this.stateT += dt; this.moving = false;

    // knockback slide (collision-checked so enemies never get pushed into walls)
    if (Math.abs(this.kx) + Math.abs(this.ky) > 0.05) {
      moveWithCollision(this, d, this.kx * dt, this.ky * dt, 0.28);
      const k = Math.exp(-dt * 9); this.kx *= k; this.ky *= k;
    }
    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy);
    const los = d.lineOfSight(this.x, this.y, p.x, p.y);
    const R = this.def.range * (this.type === 'boss' ? 1 : 1);

    if (this.state === 'stagger') { if (this.stateT > 0.16) { this.state = this.aggro ? 'chase' : 'idle'; this.stateT = 0; } return; }

    // ---- attack windup / strike / recover ----
    if (this.state === 'windup') {
      this.fx = dx / (dist || 1); this.fy = dy / (dist || 1);
      if (this.stateT >= this.def.windup) {
        this.cd = this.def.cooldown;
        if (world.hooks.enemyStrike) world.hooks.enemyStrike(this);
        if (dist <= R + 0.4 && los && !p.dead) world.damagePlayer(this.attackPower, this, 1);
        this.state = 'recover'; this.stateT = 0;
      }
      return;
    }
    if (this.state === 'cast') {
      this.fx = dx / (dist || 1); this.fy = dy / (dist || 1);
      if (this.stateT >= 0.5) {
        const r = this.def.ranged; this.rangedCd = r.cooldown;
        world.spawnProjectile(this.x, this.y, p.x, p.y, r.speed, r.dmg, this);
        this.state = 'recover'; this.stateT = 0;
      }
      return;
    }
    if (this.state === 'slam') {
      if (this.stateT >= 0.95) {
        const s = this.def.slam; this.slamCd = s.cooldown; this.cd = 0.8;
        world.fx.ring(this.x, this.y, s.radius, '#c07bff', 0.5, true);
        world.fx.spark(this.x, this.y, '#c07bff', 24, 5);
        world.fx.shake(9); world.hooks.sfx?.('slam');
        if (Math.hypot(p.x - this.x, p.y - this.y) <= s.radius && !p.dead) world.damagePlayer(s.dmg, this, 2.2);
        this.state = 'recover'; this.stateT = 0;
      }
      return;
    }
    if (this.state === 'recover') { if (this.stateT > 0.3) { this.state = this.aggro ? 'chase' : 'idle'; this.stateT = 0; } return; }

    // ---- boss phase 2: summon helpers once ----
    if (this.type === 'boss' && !this.summoned && this.hp <= this.maxHp * this.def.summonAt) {
      this.summoned = true; world.summonAround(this, 'skeleton', 2);
      world.fx.shake(7); world.fx.flashScreen('#9b5cff', 0.35);
      world.toast('The Boss howls — skeletons rise from the abyss!', 'warn');
    }

    // ---- aggro management ----
    const detect = this.def.detect;
    if (!this.aggro) {
      if (dist < detect && !p.dead && (los || dist < 3) && this.canReach(world, p.tile.x, p.tile.y)) { this.aggro = true; this.state = 'chase'; this.wp = null; world.hooks.sfx?.('growl'); }
    } else if (dist > detect * 1.7 || p.dead || !this.canReach(world, p.tile.x, p.tile.y)) {
      this.aggro = false; this.state = 'return'; this.wp = null;
    }

    if (this.state === 'idle') { return; }

    // ---- attacks ----
    if (this.aggro && !p.dead) {
      if (this.type === 'boss' && this.slamCd <= 0 && dist < this.def.slam.radius * 1.15) {
        this.state = 'slam'; this.stateT = 0; world.fx.ring(this.x, this.y, this.def.slam.radius, '#ff3b30', 0.95); world.hooks.sfx?.('warn'); return;
      }
      if (dist <= R && los && this.cd <= 0) { this.state = 'windup'; this.stateT = 0; world.hooks.sfx?.('warn'); return; }
      if (this.def.ranged && dist <= this.def.ranged.range && dist > 2.2 && los && this.rangedCd <= 0) { this.state = 'cast'; this.stateT = 0; return; }
      if (dist <= R * 0.85 && los) { this.fx = dx / dist; this.fy = dy / dist; return; }   // in range: hold ground
    }

    // ---- navigation ----
    const goal = this.state === 'return' ? this.home : p.tile;
    if (!this.wp) {
      const t = this.tile;
      if (t.x === goal.x && t.y === goal.y) {
        if (this.state === 'return') { this.state = 'idle'; }
        return;
      }
      const res = this.plan(world, goal);
      if (!res.found) { if (this.state === 'return') this.state = 'idle'; return; }
      if (!this.wp) return;
    }
    const arrived = this.stepToward(world, dt, this.wp.x + 0.5, this.wp.y + 0.5, this.state === 'return' ? 0.8 : 1);
    if (arrived) { this.x = this.wp.x + 0.5; this.y = this.wp.y + 0.5; this.wp = null; }   // next frame: RE-PLAN toward the player's new tile
  }
}
