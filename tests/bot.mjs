// Balance / completability test: a simple bot plays the real World headlessly.
//   node tests/bot.mjs [runs]
import { World } from '../src/game/World.js';
import { defaultLoadout } from '../src/save/SaveManager.js';
import { LEVELS } from '../src/levels.js';

const RUNS = Number(process.argv[2] || 5);
const PICK = new Set(['potion', 'iron_sword', 'knight_blade', 'flame_sword', 'wooden_shield', 'knight_shield', 'heart_crystal', 'silver_key', 'dungeon_key', 'gold', 'ruby']);

function play(levelIdx, loadout, seed) {
  let s = seed; Math.random = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;   // deterministic runs
  const w = new World(levelIdx, loadout, { toast() {}, sfx() {}, event() {} });
  const d = w.dungeon, p = w.player;
  let repath = 0, stuck = 0, lastPos = { x: p.x, y: p.y }, stuckT = 0;
  const targets = () => {
    const list = [];
    for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) {
      const o = d.objects[y][x];
      if (o?.type === 'item' && PICK.has(o.id) && !(d.tile(x, y) === 'L')) list.push({ x, y, kind: 'item', id: o.id });
      if (o?.type === 'chest' && !o.opened) list.push({ x, y, kind: 'chest' });
    }
    return list;
  };
  const pathTo = (g) => w.playerPath(g);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let frame = 0; frame < 60 * 600 && w.status === 'playing' && !p.dead; frame++) {
    const input = { move: { x: 0, y: 0 }, attack: false, interact: false, potion: false };
    const alive = w.enemies.filter(e => e.alive);
    const near = alive.filter(e => dist(e, p) < 4.2 && e.aggro).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (p.hp < p.maxHp * 0.45 && p.inv.has('potion')) input.potion = true;
    // fight
    if (near) {
      const dd = dist(near, p);
      p.autoPath = null;
      if (dd < 1.55) { input.attack = true; p.fx = (near.x - p.x) / dd; p.fy = (near.y - p.y) / dd; if (dd > 1.1) { const dx = near.x - p.x, dy = near.y - p.y; input.move = { x: (dx - dy) * 0.35, y: (dx + dy) * 0.18 }; } }
      else { const dx = near.x - p.x, dy = near.y - p.y, l = Math.hypot(dx, dy); input.move = { x: (dx - dy) / l * .7, y: (dx + dy) / l * .35 }; }
    } else {
      // pick goal
      if (--repath <= 0 || !p.autoPath || !p.autoPath.length) {
        repath = 20;
        let goal = null, why = '';
        const t = targets().map(t => ({ ...t, r: pathTo(t) })).filter(t => t.r.found).sort((a, b) => a.r.cost - b.r.cost);
        const gatesLeft = d.tiles.flat().filter(c => c === 'D').length;
        const keyOnly = t.filter(x => x.id === 'silver_key' || x.id === 'dungeon_key');
        if (t.length && !(p.inv.has('dungeon_key') && !t.some(x => x.kind !== 'item' || true) )) { goal = t[0]; why = 'item'; }
        if (!t.length || (p.inv.has('dungeon_key') && !alive.some(e => e.warden) && gatesLeft === 0 && false)) goal = null;
        if (!goal) {
          // gate
          if (gatesLeft && p.inv.has('silver_key')) { for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) if (d.tile(x, y) === 'D') goal = { x, y, kind: 'gate' }; }
          else if (alive.some(e => e.warden)) { const wd = alive.find(e => e.warden); goal = { x: wd.tile.x, y: wd.tile.y, kind: 'warden' }; }
          else goal = { x: d.exitPos.x, y: d.exitPos.y, kind: 'exit' };
        }
        // gates block silver-key routes: if gate still closed and we hold key, open it first
        if (gatesLeft && p.inv.has('silver_key') && goal.kind === 'item') { for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) if (d.tile(x, y) === 'D') goal = { x, y, kind: 'gate' }; }
        if (!(goal.kind === 'item' || goal.kind === 'chest') || true) {
          const ok = w.clickMove(goal.x, goal.y);
          if (!ok) { // unreachable target (e.g. behind a locked gate): fall back to the gate or exit
            if (goal.kind === 'warden') { const wd = alive.find(e => e.warden); w.clickMove(wd.tile.x, wd.tile.y); }
          }
        }
      }
    }
    // stuck detection
    if (frame % 30 === 0) { if (dist(lastPos, p) < 0.05 && !near) { stuckT++; if (stuckT > 6) { stuck++; stuckT = 0; p.autoPath = null; input.interact = true; } } else stuckT = 0; lastPos = { x: p.x, y: p.y }; }
    if (frame % 15 === 0) input.interact = true;
    w.update(1 / 60, input);
  }
  return { won: w.status === 'won', dead: p.dead, time: Math.round(w.time), hp: Math.round(p.hp), maxHp: p.maxHp, kills: w.stats.kills, dmg: w.stats.damageTaken | 0, potions: w.stats.potionsUsed, res: w.result, stuck, treasure: `${w.stats.treasure}/${d.totalTreasure}` };
}

let overallOk = true;
for (let run = 0; run < RUNS; run++) {
  let lo = defaultLoadout(); const row = [];
  for (let lv = 1; lv <= 5; lv++) {
    const r = play(lv, lo, 1234 + run * 77 + lv);
    row.push(`L${lv}:${r.won ? 'WIN ' : r.dead ? 'DEAD' : 'TIME'} ${String(r.time).padStart(3)}s hp ${String(r.hp).padStart(3)}/${r.maxHp} dmg ${String(r.dmg).padStart(3)} kills ${r.kills} pots ${r.potions} loot ${r.treasure}${r.stuck ? ' stuck×' + r.stuck : ''}`);
    if (!r.won) { overallOk = false; break; }
    lo = { ...r.res.end, hp: Math.min(r.res.end.maxHp, r.res.end.hp + 25) };
  }
  console.log(`run ${run + 1}: ` + row.join('  |  '));
}
console.log(overallOk ? '\nBot completed all 5 levels in every run.' : '\nBot failed at least one level (see above).');
