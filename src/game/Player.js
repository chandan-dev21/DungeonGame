/** Player state + movement. Combat resolution lives in Combat.js. */
import { PLAYER, ITEMS, BASE_WEAPON } from '../config.js';
import { Stack } from '../dsa/Stack.js';
import { Inventory } from './Inventory.js';
import { screenVelToWorld, PX_PER_TILE } from '../core/iso.js';

/** Axis-aligned box test against solid tiles. */
export function blockedAt(d, x, y, r) {
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (!d.walkable(tx, ty)) return true;
  return false;
}
/** Move with per-axis sliding so the entity glides along walls instead of sticking. */
export function moveWithCollision(e, d, dx, dy, r) {
  if (!blockedAt(d, e.x + dx, e.y, r)) e.x += dx;
  if (!blockedAt(d, e.x, e.y + dy, r)) e.y += dy;
}

export class Player {
  constructor(spawn, loadout) {
    this.x = spawn.x + 0.5; this.y = spawn.y + 0.5;
    this.vx = 0; this.vy = 0; this.kx = 0; this.ky = 0;
    this.fx = 1; this.fy = 0;                  // facing (world unit vector)
    this.maxHp = loadout.maxHp; this.hp = loadout.hp;
    this.weaponId = loadout.weapon; this.armorId = loadout.armor;
    this.inv = new Inventory(loadout.potions ? [['potion', loadout.potions]] : []);   // HashMap
    if (loadout.weapon !== 'old_blade') this.inv.add(loadout.weapon);
    if (loadout.armor) this.inv.add(loadout.armor);
    this.undo = new Stack(400);                // Stack of previous tiles
    this.tile = { x: spawn.x, y: spawn.y };
    this.attackT = -1; this.attackCd = 0; this.combo = 0; this.comboT = 0; this.hitDone = false; this.heavy = false;
    this.hurtT = 0; this.iframes = 0; this.dead = false; this.deadT = 0; this.walkT = 0; this.moving = false;
    this.undoCd = 0; this.autoPath = null; this.autoGoal = null; this.lavaTick = 0; this.trail = [];
  }
  get weapon() { return this.weaponId === 'old_blade' ? BASE_WEAPON : { id: this.weaponId, ...ITEMS[this.weaponId] }; }
  get damage() { return this.weapon.damage; }
  get armorReduce() { return this.armorId ? ITEMS[this.armorId].reduce : 0; }

  /** @param move {x,y} screen-space direction (-1..1) */
  update(world, dt, move) {
    const d = world.dungeon;
    this.undoCd = Math.max(0, this.undoCd - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.attackT >= 0) { this.attackT += dt; if (this.attackT > 0.32) this.attackT = -1; }

    let mx = move.x, my = move.y;
    const manual = mx !== 0 || my !== 0;
    if (manual) { this.autoPath = null; this.autoGoal = null; }
    else if (this.autoPath && this.autoPath.length) {
      // Follow the Dijkstra route computed when the player clicked on the map.
      const wp = this.autoPath[0];
      const tx = wp.x + 0.5, ty = wp.y + 0.5;
      const dx = tx - this.x, dy = ty - this.y, dd = Math.hypot(dx, dy);
      if (dd < 0.12) { this.autoPath.shift(); }
      else {
        // convert the desired world direction back into a screen direction for the common code path
        mx = (dx - dy) / dd * 0.5; my = (dx + dy) / dd * 0.25;
        const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
      }
      if (!this.autoPath.length) { this.autoPath = null; if (this.autoGoal?.interact) world.interact(); this.autoGoal = null; }
    }

    const terr = d.terrain(Math.floor(this.x), Math.floor(this.y));
    let speedMul = terr.speed || 1;
    if (this.attackT >= 0) speedMul *= 0.45;
    const sp = PLAYER.speed * PX_PER_TILE * speedMul;
    const mag = Math.hypot(mx, my);
    let tvx = 0, tvy = 0;
    if (mag > 0.01 && !this.dead) {
      const w = screenVelToWorld(mx / Math.max(1, mag) * sp, my / Math.max(1, mag) * sp);
      tvx = w.x; tvy = w.y;
    }
    const acc = 1 - Math.exp(-dt * 22);
    this.vx += (tvx - this.vx) * acc; this.vy += (tvy - this.vy) * acc;
    // knockback decays quickly
    const kd = Math.exp(-dt * 10); this.kx *= kd; this.ky *= kd;
    const dx = (this.vx + this.kx) * dt, dy = (this.vy + this.ky) * dt;
    const step = Math.hypot(dx, dy);
    const sub = Math.max(1, Math.ceil(step / 0.15));              // sub-steps: no tunnelling through walls
    for (let i = 0; i < sub; i++) moveWithCollision(this, d, dx / sub, dy / sub, PLAYER.radius);

    const speed = Math.hypot(this.vx, this.vy);
    this.moving = speed > 0.5;
    if (this.moving) { this.walkT += dt * Math.min(9, speed * 1.6); if (mag > 0.01) { const l = Math.hypot(this.vx, this.vy); this.fx = this.vx / l; this.fy = this.vy / l; } }

    // Push tile history on the undo Stack whenever we cross into a new tile.
    const tx = Math.floor(this.x), ty = Math.floor(this.y);
    if (tx !== this.tile.x || ty !== this.tile.y) {
      this.undo.push({ x: this.tile.x, y: this.tile.y });
      this.tile = { x: tx, y: ty };
    }
  }
}
