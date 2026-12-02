/** Combat rules: player attack (cone hit test + combo), damage to player, projectiles. */
import { PLAYER } from '../config.js';

/** Start a sword swing. Returns true if the swing started. */
export function startAttack(world) {
  const p = world.player;
  if (p.dead || p.attackCd > 0) return false;
  // Assist: with no movement input, turn toward the nearest living enemy that is close.
  if (!p.moving) {
    let best = null, bd = 2.3;
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (best) { const d = Math.hypot(best.x - p.x, best.y - p.y) || 1; p.fx = (best.x - p.x) / d; p.fy = (best.y - p.y) / d; }
  }
  p.combo = p.comboT > 0 ? p.combo + 1 : 1;
  p.comboT = 0.9;
  p.heavy = p.combo % 3 === 0;                 // every third swing is a heavy strike
  p.attackT = 0; p.hitDone = false;
  p.attackCd = PLAYER.attackCooldown * (p.heavy ? 1.25 : 1);
  world.hooks.sfx?.(p.heavy ? 'swing_heavy' : 'swing');
  return true;
}

/** Called every frame; applies damage at the "hit frame" of the swing animation. */
export function resolveAttack(world) {
  const p = world.player;
  if (p.attackT < 0.1 || p.hitDone) return;
  p.hitDone = true;
  const range = PLAYER.attackRange + (p.heavy ? 0.35 : 0);
  const arc = PLAYER.attackArc * (p.heavy ? 1.35 : 1);
  const dmg = Math.round(p.damage * (p.heavy ? 1.6 : 1));
  let hits = 0;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dy = e.y - p.y, dist = Math.hypot(dx, dy);
    if (dist > range + e.def.size * 0.25) continue;
    const ang = Math.abs(Math.atan2(p.fx * dy - p.fy * dx, p.fx * dx + p.fy * dy));   // angle between facing and target
    if (dist > 0.55 && ang > arc / 2) continue;
    if (!world.dungeon.lineOfSight(p.x, p.y, e.x, e.y)) continue;
    hits++;
    const nx = dx / (dist || 1), ny = dy / (dist || 1);
    e.hurt(world, dmg, nx, ny, p.heavy);
    world.fx.spark(e.x, e.y, p.heavy ? '#ffcf5a' : '#ffffff', p.heavy ? 14 : 7, 3);
    world.fx.text(e.x, e.y, String(dmg), p.heavy ? '#ffcf5a' : '#fff', p.heavy ? 22 : 17);
    world.hooks.sfx?.('hit');
  }
  if (hits) { world.fx.shake(p.heavy ? 6 : 2); world.stats.hits += hits; }
  if (p.heavy && hits) world.fx.flashScreen('#ffd27a', 0.12);
}

/** Damage the player (armour reduces it; brief invulnerability afterwards). */
export function damagePlayer(world, amount, source, knock = 1) {
  const p = world.player;
  if (p.dead || p.iframes > 0) return false;
  const dmg = Math.max(1, Math.round(amount * (1 - p.armorReduce)));
  p.hp -= dmg; p.hurtT = 0.35; p.iframes = PLAYER.iframes; world.stats.damageTaken += dmg;
  p.autoPath = null;
  if (source) {
    const dx = p.x - source.x, dy = p.y - source.y, d = Math.hypot(dx, dy) || 1;
    p.kx += dx / d * 4.5 * knock; p.ky += dy / d * 4.5 * knock;
  }
  world.fx.text(p.x, p.y, '-' + dmg, '#ff5148', 20);
  world.fx.spark(p.x, p.y, '#ff4a3d', 10, 3);
  world.fx.shake(4 + dmg * 0.12); world.fx.flashScreen('#ff2a1a', 0.22);
  world.hooks.sfx?.('hurt');
  if (p.hp <= 0) { p.hp = 0; p.dead = true; p.deadT = 0; world.onPlayerDied(); }
  return true;
}

export function spawnProjectile(world, x, y, tx, ty, speed, dmg, owner) {
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1;
  world.projectiles.push({ x, y, vx: dx / d * speed, vy: dy / d * speed, dmg, life: 2.5, owner });
  world.hooks.sfx?.('fireball');
}

export function updateProjectiles(world, dt) {
  const p = world.player;
  for (const pr of world.projectiles) {
    pr.life -= dt;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt;
    world.fx.particles.push({ x: pr.x, y: pr.y, z: 0.6, vx: 0, vy: 0, vz: 0.2, life: 0.3, max: 0.3, color: '#ff8a2a', size: 3, grav: 0 });
    const t = world.dungeon.terrain(Math.floor(pr.x), Math.floor(pr.y));
    if (t.opaque || !t.walk && t.name !== 'void' && t.name !== 'gate') { pr.life = 0; world.fx.spark(pr.x, pr.y, '#ff8a2a', 6, 2); continue; }
    if (!p.dead && Math.hypot(p.x - pr.x, p.y - pr.y) < 0.4) {
      world.damagePlayer(pr.dmg, pr, 0.8); pr.life = 0; world.fx.spark(pr.x, pr.y, '#ffb347', 10, 3);
    }
  }
  world.projectiles = world.projectiles.filter(pr => pr.life > 0);
}
