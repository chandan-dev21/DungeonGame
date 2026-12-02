/**
 * World = one running level: dungeon grid + player + enemies + rules.
 * It is renderer-agnostic; the Renderer reads its state and the UI listens to `hooks`.
 */
import { LEVELS } from '../levels.js';
import { ITEMS, PLAYER, TRAP_DAMAGE, LAVA_DPS, ENEMIES, WARDEN } from '../config.js';
import { Dungeon } from '../core/Dungeon.js';
import { Player } from './Player.js';
import { Enemy } from './Enemy.js';
import { FX } from '../render/FX.js';
import { PriorityQueue } from '../dsa/PriorityQueue.js';
import { dijkstra } from '../dsa/pathfinding.js';
import * as Combat from './Combat.js';

export class World {
  /**
   * @param levelIndex 1-based
   * @param loadout    {maxHp,hp,weapon,armor,potions,score}
   * @param hooks      {sfx(name), toast(text,kind), event(name,data)}
   */
  constructor(levelIndex, loadout, hooks = {}) {
    this.levelIndex = levelIndex;
    this.def = LEVELS[levelIndex - 1];
    this.hooks = hooks;
    this.dungeon = new Dungeon(this.def);
    this.player = new Player(this.dungeon.spawns.player, loadout);
    this.startLoadout = { ...loadout };
    this.fx = new FX();
    this.enemies = []; this.projectiles = [];
    for (const s of this.dungeon.spawns.enemies) this.enemies.push(new Enemy(s, this));
    this.time = 0; this.status = 'playing';       // playing | dead | won
    this.score = 0;
    this.stats = { kills: 0, hits: 0, damageTaken: 0, treasure: 0, traps: 0, potionsUsed: 0, undos: 0 };
    this.gateTotal = this.dungeon.tiles.flat().filter(c => c === 'D').length;
    this.wardenName = this.enemies.find(e => e.warden)?.name || 'Warden';
    this.shownHints = new Set();
    this.exitMsgT = 0; this.prompt = null; this.endT = 0; this.ambientT = 0;
    this.dsa = null;                              // set by DSAViz
    this.result = null;
    this.parTime = 90 + levelIndex * 25;
    this._syncOccupancy();
  }

  get player_() { return this.player; }
  toast(text, kind = 'info') { this.hooks.toast?.(text, kind); }
  sfx(n) { this.hooks.sfx?.(n); }

  // ---------------------------------------------------------------- update
  update(dt, input) {
    const p = this.player;
    this.fx.update(dt);
    this.ambientT += dt;
    for (const m of [this.dungeon.gateAnim, this.dungeon.crackAnim]) for (const [k, v] of m) { const nv = v + dt * 1.4; if (nv >= 1) m.delete(k); else m.set(k, nv); }
    if (this.status === 'won') { this.endT += dt; return; }
    if (p.dead) {
      p.deadT += dt;
      for (const e of this.enemies) e.update(this, dt);
      if (p.deadT > 1.7 && this.status === 'playing') { this.status = 'dead'; this.hooks.event?.('gameOver', {}); }
      return;
    }
    this.time += dt;

    // Player actions (edge-triggered input flags)
    if (input.attack) Combat.startAttack(this);
    if (input.interact) this.interact();
    if (input.potion) this.usePotion();
    if (input.undo) this.undoMove();
    p.update(this, dt, input.move);
    Combat.resolveAttack(this);

    this.checkPickups();
    this.checkTraps(dt);
    this.checkHazards(dt);
    this.checkHints();
    this.updateInteractPrompt();
    this.checkExit(dt);

    // Strongest attacker acts first — PriorityQueue ordered by attack damage (Java Enemy.compareTo).
    const pq = new PriorityQueue((a, b) => b.attackPower - a.attackPower);
    for (const e of this.enemies) pq.push(e);
    while (!pq.isEmpty()) pq.pop().update(this, dt);
    this.separate(dt);
    this.enemies = this.enemies.filter(e => e.alive || e.deadT < 1.6);
    this._syncOccupancy();
    Combat.updateProjectiles(this, dt);

    // ambient embers on lava / torches
    if (this.def.theme === 'lava' && Math.random() < dt * 14) {
      const c = this.randomTileOf('L'); if (c) this.fx.ember(c.x + Math.random(), c.y + Math.random());
    }
  }

  randomTileOf(ch) {
    const px = this.player.x, py = this.player.y;
    for (let i = 0; i < 12; i++) {
      const x = Math.floor(px + (Math.random() - .5) * 14), y = Math.floor(py + (Math.random() - .5) * 14);
      if (this.dungeon.tile(x, y) === ch) return { x, y };
    }
    return null;
  }

  _syncOccupancy() {
    const d = this.dungeon;
    for (let y = 0; y < d.rows; y++) d.enemyAt[y].fill(0);
    for (const e of this.enemies) if (e.alive) { const t = e.tile; if (d.inBounds(t.x, t.y)) d.enemyAt[t.y][t.x]++; }
  }

  /** Soft collision: player vs enemies, enemies vs enemies. */
  separate(dt) {
    const p = this.player, d = this.dungeon;
    const alive = this.enemies.filter(e => e.alive);
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      const rr = 0.3 * a.def.size + 0.22;
      const dx = p.x - a.x, dy = p.y - a.y, dist = Math.hypot(dx, dy);
      if (dist < rr && dist > 0.001 && !p.dead) {
        const push = (rr - dist);
        const nx = p.x + dx / dist * push, ny = p.y + dy / dist * push;
        if (d.walkable(Math.floor(nx), Math.floor(p.y))) p.x = nx;
        if (d.walkable(Math.floor(p.x), Math.floor(ny))) p.y = ny;
      }
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j];
        const ex = b.x - a.x, ey = b.y - a.y, ed = Math.hypot(ex, ey), min = 0.3 * (a.def.size + b.def.size) * 0.6 + 0.2;
        if (ed < min && ed > 0.001) {
          const s = (min - ed) * 0.5 * Math.min(1, dt * 14);
          const ax = a.x - ex / ed * s, ay = a.y - ey / ed * s, bx = b.x + ex / ed * s, by = b.y + ey / ed * s;
          if (d.walkable(Math.floor(ax), Math.floor(ay))) { a.x = ax; a.y = ay; }
          if (d.walkable(Math.floor(bx), Math.floor(by))) { b.x = bx; b.y = by; }
        }
      }
    }
  }

  // ---------------------------------------------------------------- items
  checkPickups() {
    const p = this.player, d = this.dungeon;
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    const obj = d.objects[ty]?.[tx];
    if (!obj || obj.type !== 'item') return;
    const key = d.key(tx, ty);
    if (d.collected.has(key)) return;               // HashSet: can never be collected twice
    d.collected.add(key);
    d.objects[ty][tx] = null;
    this.collect(obj.id, tx + 0.5, ty + 0.5);
  }

  collect(id, x, y) {
    const p = this.player, def = ITEMS[id];
    p.inv.add(id);
    this.fx.spark(x, y, def.color, 14, 3);
    this.fx.text(x, y, def.name, def.color, 15);
    switch (def.kind) {
      case 'weapon':
        if (def.damage > p.damage) { p.weaponId = id; this.toast(`${def.name} equipped — attack ${def.damage}`, 'good'); this.sfx('powerup'); }
        else this.toast(`${def.name} added to inventory`, 'info');
        break;
      case 'armor':
        if (def.reduce > p.armorReduce) { p.armorId = id; this.toast(`${def.name} equipped — ${Math.round(def.reduce * 100)}% damage reduction`, 'good'); this.sfx('powerup'); }
        break;
      case 'upgrade':
        p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 20); this.toast('Heart Crystal: max health +20', 'good'); this.sfx('powerup'); break;
      case 'treasure':
        this.score += def.score; this.stats.treasure += 1; this.sfx('coin'); this.fx.text(x, y - .3, '+' + def.score, '#ffe27a', 14); break;
      case 'key': this.toast(`${def.name} acquired`, 'good'); this.sfx('key'); break;
      default: this.toast(`${def.name} acquired — press H to use`, 'good'); this.sfx('pickup');
    }
    this.hooks.event?.('inventory', {});
  }

  usePotion() {
    const p = this.player;
    if (p.dead) return false;
    if (!p.inv.has('potion')) { this.toast('No Health Potion', 'warn'); this.sfx('deny'); return false; }
    if (p.hp >= p.maxHp) { this.toast('Already at full health', 'info'); return false; }
    p.inv.use('potion');
    const before = p.hp; p.hp = Math.min(p.maxHp, p.hp + PLAYER.potionHeal);
    this.stats.potionsUsed++;
    this.fx.text(p.x, p.y, '+' + (p.hp - before), '#6dff9c', 20);
    this.fx.spark(p.x, p.y, '#6dff9c', 16, 2.4);
    this.sfx('potion'); this.hooks.event?.('inventory', {});
    return true;
  }

  equip(id) {
    const p = this.player, def = ITEMS[id];
    if (!def || !p.inv.has(id)) return false;
    if (def.kind === 'weapon') { p.weaponId = id; this.sfx('powerup'); }
    else if (def.kind === 'armor') { p.armorId = p.armorId === id ? null : id; this.sfx('pickup'); }
    else return false;
    this.hooks.event?.('inventory', {});
    return true;
  }

  // ---------------------------------------------------------------- traps / hazards
  trapDamage() { return Math.round(TRAP_DAMAGE * (1 + 0.15 * (this.levelIndex - 1))); }

  checkTraps(dt) {
    const p = this.player, d = this.dungeon;
    const px = Math.floor(p.x), py = Math.floor(p.y);
    // Detection: traps within ~2.4 tiles flicker into view.
    for (let y = py - 3; y <= py + 3; y++) for (let x = px - 3; x <= px + 3; x++) {
      const o = d.objects[y]?.[x];
      if (o?.type !== 'trap') continue;
      const k = d.key(x, y);
      if (!d.revealed.has(k) && Math.hypot(p.x - x - .5, p.y - y - .5) < 2.4) {
        d.revealed.add(k); this.fx.spark(x + .5, y + .5, '#ffcf5a', 5, 1.2); this.sfx('detect');
      }
    }
    const o = d.objects[py]?.[px];
    if (o?.type === 'trap') {
      const k = d.key(px, py);
      if (!d.activated.has(k)) {                    // HashSet: a trap only fires once
        d.activated.add(k); d.revealed.add(k); this.stats.traps++;
        this.fx.spark(px + .5, py + .5, '#e8e8e8', 12, 3);
        this.damagePlayer(this.trapDamage(), null);
        this.toast('Trap triggered!', 'warn'); this.sfx('trap');
      }
    }
  }

  checkHazards(dt) {
    const p = this.player, d = this.dungeon;
    if (d.terrain(Math.floor(p.x), Math.floor(p.y)).hazard === 'lava') {
      p.hp -= LAVA_DPS * dt; this.stats.damageTaken += LAVA_DPS * dt;
      p.lavaTick -= dt;
      if (p.lavaTick <= 0) { p.lavaTick = 0.35; this.fx.text(p.x, p.y, '-' + Math.round(LAVA_DPS * 0.35), '#ff9a2a', 16); this.fx.spark(p.x, p.y, '#ff8a2a', 6, 2); this.sfx('burn'); this.fx.shake(1.5); }
      p.hurtT = Math.max(p.hurtT, 0.1);
      if (p.hp <= 0) { p.hp = 0; p.dead = true; p.deadT = 0; this.onPlayerDied(); }
    }
  }

  checkHints() {
    const p = this.player;
    for (const h of this.def.hints || []) {
      const k = h.x + ',' + h.y;
      if (!this.shownHints.has(k) && Math.hypot(p.x - h.x - .5, p.y - h.y - .5) < 1.7) { this.shownHints.add(k); this.toast(h.text, 'hint'); }
    }
  }

  // ---------------------------------------------------------------- interaction (E / click)
  /** Nearest thing the player can interact with right now. */
  findInteractable() {
    const p = this.player, d = this.dungeon;
    const px = Math.floor(p.x), py = Math.floor(p.y);
    let best = null, bd = 1.55;
    for (let y = py - 2; y <= py + 2; y++) for (let x = px - 2; x <= px + 2; x++) {
      const t = d.tile(x, y), o = d.objects[y]?.[x];
      let kind = null, label = '';
      if (t === 'D') { kind = 'gate'; label = p.inv.has('silver_key') ? 'Press E — unlock gate' : 'Locked gate — needs a Silver Key'; }
      else if (t === 'C') { kind = 'cracked'; label = 'Press E — break the cracked wall'; }
      else if (t === 'X') { kind = 'exit'; label = 'Exit'; }
      else if (o?.type === 'chest' && !o.opened) { kind = 'chest'; label = 'Press E — open chest'; }
      if (!kind) continue;
      const dd = Math.hypot(p.x - x - .5, p.y - y - .5);
      if (dd < bd) { bd = dd; best = { kind, x, y, label }; }
    }
    return best;
  }
  updateInteractPrompt() { const i = this.findInteractable(); this.prompt = i && i.kind !== 'exit' ? i.label : null; }

  interact() {
    const p = this.player, d = this.dungeon;
    const t = this.findInteractable();
    if (!t || p.dead) return false;
    if (t.kind === 'gate') {
      if (p.inv.use('silver_key')) { d.openGate(t.x, t.y); this.fx.spark(t.x + .5, t.y + .5, '#cfd8e8', 18, 3); this.toast('The gate swings open', 'good'); this.sfx('gate'); this.fx.shake(3); this.hooks.event?.('inventory', {}); return true; }
      this.toast('The gate is locked. Find a Silver Key.', 'warn'); this.sfx('deny'); return false;
    }
    if (t.kind === 'cracked') {
      d.breakWall(t.x, t.y); this.fx.spark(t.x + .5, t.y + .5, '#b9a98f', 26, 3.5); this.fx.shake(5); this.sfx('crumble'); this.toast('The wall crumbles — a hidden chamber!', 'good'); return true;
    }
    if (t.kind === 'chest') {
      const o = d.objects[t.y][t.x]; o.opened = true; o.openT = 0;
      this.sfx('chest'); this.fx.spark(t.x + .5, t.y + .5, '#ffe27a', 24, 3.5);
      this.score += 100; this.stats.treasure += 2;
      for (const id of o.loot) { p.inv.add(id); this.score += ITEMS[id].score || 0; }
      this.fx.text(t.x + .5, t.y + .5, 'Treasure!', '#ffe27a', 20);
      this.toast('Chest opened: Ruby and a Health Potion', 'good'); this.hooks.event?.('inventory', {}); return true;
    }
    if (t.kind === 'exit') return this.tryUnlockExit(true);
    return false;
  }

  /** Exit rules from the Java game: Dungeon Key + the enemy guarding the level must be defeated. */
  tryUnlockExit(force) {
    const p = this.player, d = this.dungeon;
    if (d.exitUnlocked) return true;
    const wardenAlive = this.enemies.some(e => e.warden && e.alive);
    if (wardenAlive) { if (force || this.exitMsgT <= 0) { this.toast(`Defeat the ${this.wardenName} before escaping!`, 'warn'); this.exitMsgT = 2.5; this.sfx('deny'); } return false; }
    if (!p.inv.has('dungeon_key')) { if (force || this.exitMsgT <= 0) { this.toast('You need the Dungeon Key to unlock the exit!', 'warn'); this.exitMsgT = 2.5; this.sfx('deny'); } return false; }
    p.inv.use('dungeon_key'); d.unlockExit();
    this.toast('Dungeon exit unlocked!', 'good'); this.sfx('gate'); this.fx.flashScreen('#7dffb0', 0.3); this.fx.shake(4);
    this.hooks.event?.('inventory', {});
    return true;
  }

  checkExit(dt) {
    const p = this.player, d = this.dungeon;
    this.exitMsgT = Math.max(0, this.exitMsgT - dt);
    if (!d.exitPos) return;
    const ex = d.exitPos.x + .5, ey = d.exitPos.y + .5;
    if (!d.exitUnlocked) { if (Math.hypot(p.x - ex, p.y - ey) < 1.35) this.tryUnlockExit(false); return; }
    if (Math.floor(p.x) === d.exitPos.x && Math.floor(p.y) === d.exitPos.y) this.completeLevel();
  }

  // ---------------------------------------------------------------- undo (Stack)
  undoMove() {
    const p = this.player, d = this.dungeon;
    if (p.undoCd > 0 || p.dead) return false;
    while (!p.undo.isEmpty()) {
      const t = p.undo.pop();                       // LIFO: most recent tile first
      if (!d.walkable(t.x, t.y) || d.tile(t.x, t.y) === 'L') continue;
      this.fx.spark(p.x, p.y, '#8fd0ff', 10, 2); this.fx.spark(t.x + .5, t.y + .5, '#8fd0ff', 10, 2);
      p.x = t.x + .5; p.y = t.y + .5; p.vx = p.vy = 0; p.kx = p.ky = 0; p.tile = { x: t.x, y: t.y };
      p.undoCd = PLAYER.undoCooldown; this.stats.undos++; p.autoPath = null;
      this.sfx('undo'); return true;
    }
    this.toast('Nothing to undo', 'info'); p.undoCd = 0.5; return false;
  }

  // ---------------------------------------------------------------- click to move (Dijkstra)
  /** Cheapest route for the player; avoids lava and known traps, respects terrain weights. */
  playerPath(goal) {
    const d = this.dungeon, p = this.player;
    const cost = d.costFor({ avoidTraps: true });
    return dijkstra(d, p.tile, goal, cost);
  }
  clickMove(tx, ty) {
    const d = this.dungeon, p = this.player;
    if (p.dead || !d.inBounds(tx, ty)) return false;
    const obj = d.objects[ty][tx];
    const interactive = d.tile(tx, ty) === 'D' || d.tile(tx, ty) === 'C' || d.tile(tx, ty) === 'X' || (obj?.type === 'chest' && !obj.opened);
    let best = null;
    if (d.walkable(tx, ty) && d.tile(tx, ty) !== 'L') best = this.playerPath({ x: tx, y: ty });
    else if (interactive) {
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const nx = tx + dx, ny = ty + dy;
        if (!d.walkable(nx, ny) || d.tile(nx, ny) === 'L') continue;
        const r = this.playerPath({ x: nx, y: ny });
        if (r.found && (!best || r.cost < best.cost)) best = r;
      }
    }
    if (!best || !best.found) { this.fx.spark(tx + .5, ty + .5, '#888', 4, 1); return false; }
    p.autoPath = best.path.slice(1);
    p.autoGoal = { x: tx, y: ty, interact: interactive };
    this.fx.ring(tx + .5, ty + .5, 0.4, '#7dffb0', 0.5);
    return true;
  }

  // ---------------------------------------------------------------- enemies
  damagePlayer(amount, source, knock) { return Combat.damagePlayer(this, amount, source, knock); }
  spawnProjectile(...a) { Combat.spawnProjectile(this, ...a); }

  summonAround(boss, type, n) {
    const d = this.dungeon; let made = 0;
    for (let r = 2; r < 6 && made < n; r++) for (let i = 0; i < 16 && made < n; i++) {
      const a = Math.random() * Math.PI * 2, x = Math.floor(boss.x + Math.cos(a) * r), y = Math.floor(boss.y + Math.sin(a) * r);
      if (!d.walkable(x, y) || d.tile(x, y) === 'L' || d.enemyAt[y][x]) continue;
      const e = new Enemy({ x, y, type, warden: false }, this); e.aggro = true; e.state = 'chase';
      this.enemies.push(e); this.fx.spark(x + .5, y + .5, '#c07bff', 16, 3); made++;
    }
  }

  onEnemyDied(e) {
    this.stats.kills++; this.score += e.def.score;
    this.fx.spark(e.x, e.y, e.type === 'fire' ? '#ff8a2a' : '#d9d2c4', 20, 3.5);
    this.fx.text(e.x, e.y, '+' + e.def.score, '#ffe27a', 15);
    this.fx.shake(e.type === 'boss' ? 10 : 3); this.sfx(e.type === 'boss' ? 'boss_die' : 'enemy_die');
    if (e.warden) {
      this.toast(e.type === 'boss' ? 'The Dungeon Boss has fallen!' : `${e.name} defeated! The exit can now be opened.`, 'good');
      if (e.type === 'boss') { this.fx.flashScreen('#ffffff', 0.7); for (const o of this.enemies) if (o.alive && o !== e) o.hurt(this, 9999, 0, 0, false); }
    }
    this.hooks.event?.('objective', {});
  }
  onPlayerDied() { this.sfx('death'); this.fx.shake(8); this.fx.flashScreen('#600', 0.5); this.hooks.event?.('playerDied', {}); }

  // ---------------------------------------------------------------- objectives & scoring
  objectives() {
    const p = this.player, d = this.dungeon;
    const list = [];
    const gatesLeft = d.tiles.flat().filter(c => c === 'D').length;
    if (this.gateTotal > 0) list.push({ text: 'Open the iron gate (Silver Key)', done: gatesLeft === 0 });
    list.push({ text: 'Find the Dungeon Key', done: p.inv.has('dungeon_key') || d.exitUnlocked });
    list.push({ text: `Defeat the ${this.wardenName}`, done: !this.enemies.some(e => e.warden && e.alive) });
    list.push({ text: 'Escape through the exit', done: false });
    return list;
  }

  completeLevel() {
    if (this.status !== 'playing') return;
    const p = this.player;
    const timeBonus = Math.max(0, Math.round((this.parTime - this.time) * 5));
    const hpBonus = Math.round((p.hp / p.maxHp) * 200);
    const treasureRatio = this.dungeon.totalTreasure ? this.stats.treasure / this.dungeon.totalTreasure : 1;
    const stars = 1 + (treasureRatio >= 0.6 ? 1 : 0) + (treasureRatio >= 1 ? 1 : 0);
    const levelScore = this.score + timeBonus + hpBonus + 500;
    this.status = 'won';
    this.result = {
      level: this.levelIndex, stars, time: Math.round(this.time), score: levelScore,
      breakdown: { loot: this.score, completion: 500, time: timeBonus, health: hpBonus },
      kills: this.stats.kills, treasure: this.stats.treasure, treasureTotal: this.dungeon.totalTreasure,
      end: { maxHp: p.maxHp, hp: Math.round(p.hp), weapon: p.weaponId, armor: p.armorId, potions: p.inv.qty('potion'), score: this.startLoadout.score + levelScore },
    };
    this.sfx('victory'); this.fx.flashScreen('#9dffc0', 0.4);
    this.hooks.event?.('levelComplete', this.result);
  }
}
