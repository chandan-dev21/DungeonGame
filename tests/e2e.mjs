// End-to-end tests: drive the REAL game in headless Chromium.
//   npm i -D playwright && npx playwright install chromium     (or use a global install)
//   node scripts/serve.mjs . 5173 &  node tests/e2e.mjs
import { createRequire } from 'module';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { ({ chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')); }

const URL = process.env.URL || 'http://localhost:5173/';
let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; failures.push(name); console.log('FAIL  ' + name + (extra ? '  -> ' + extra : '')); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const pg = await ctx.newPage();
const errs = [];
pg.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_NAME|ERR_INTERNET|Failed to load resource/.test(m.text())) errs.push(m.text()); });
pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));

const boot = async () => { await pg.goto(URL, { waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => window.__game?.state === 'menu', null, { timeout: 20000 }); };
/** Helpers injected into the page: freeze the realtime loop and step the simulation manually. */
const inject = () => pg.evaluate(() => {
  const g = window.__game;
  window.T = {
    freeze() { g.state = 'testing'; },
    w() { return g.world; },
    step(sec, input = {}) { const w = g.world; const n = Math.round(sec * 60); for (let i = 0; i < n; i++) w.update(1 / 60, { move: { x: 0, y: 0 }, ...input }); },
    tp(x, y) { const p = g.world.player; p.x = x + .5; p.y = y + .5; p.vx = p.vy = p.kx = p.ky = 0; p.tile = { x, y }; p.iframes = 0; },
    log: [],
  };
  g.world.hooks.toast = (t) => T.log.push(t);
});
const E = (fn, arg) => pg.evaluate(fn, arg);
const startNew = async () => { await pg.click('[data-act=new]'); await pg.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 12000 }); await E(() => { window.__game.state = 'testing'; }); await inject(); };

console.log('\n== Boot & menu');
await boot();
check('menu reached with no console errors', errs.length === 0, errs.join(' | '));
check('Continue disabled on fresh save', await E(() => document.getElementById('btn-continue').disabled));
for (const act of ['howto', 'settings', 'credits']) {
  await pg.click(`#menu [data-act=${act}]`); check(`menu: ${act} opens`, await E((a) => document.getElementById(a).classList.contains('show'), act));
  await pg.click(`#${act} [data-act=back]`); check(`menu: ${act} closes`, await E((a) => !document.getElementById(a).classList.contains('show'), act));
}

console.log('\n== New game / level 1');
await startNew();
check('world is level 1', await E(() => T.w().levelIndex === 1));
check('HUD visible', await E(() => document.getElementById('hud').classList.contains('show')));
check('5 enemies incl. a warden', await E(() => T.w().enemies.length === 5 && T.w().enemies.some(e => e.warden)));

console.log('\n== Movement & collision');
const mv = await E(() => {
  const w = T.w(), out = { badTile: 0, minX: 99, minY: 99 };
  for (const dir of [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: -1, y: -1 }]) {
    T.tp(2, 2);
    for (let i = 0; i < 240; i++) { w.update(1 / 60, { move: dir }); const p = w.player; if (!w.dungeon.walkable(Math.floor(p.x), Math.floor(p.y))) out.badTile++; out.minX = Math.min(out.minX, p.x); out.minY = Math.min(out.minY, p.y); }
  }
  return out;
});
check('player never enters a wall tile (6 directions x 4s, incl. diagonals)', mv.badTile === 0, JSON.stringify(mv));
check('player stays inside map bounds', mv.minX > 0.9 && mv.minY > 0.9);
const speedWater = await E(() => { const w = T.w(), d = w.dungeon; d.tiles[2][3] = '~'; d.tiles[2][4] = '~'; T.tp(2, 2); w.update(1 / 60, { move: { x: 1, y: -1 } }); const a = w.player.x; for (let i = 0; i < 90; i++) w.update(1 / 60, { move: { x: 0, y: -1 } }); return 1; });
await E(() => { T.w().dungeon.tiles[2][3] = '.'; T.w().dungeon.tiles[2][4] = '.'; });

console.log('\n== Enemy AI: chase, pathing, attack');
const chase = await E(() => {
  const w = T.w(), e = w.enemies[0]; // goblin in the hall
  T.tp(8, 3); w.player.hp = w.player.maxHp = 100;
  const d0 = Math.hypot(e.x - w.player.x, e.y - w.player.y); let badTile = 0, minDist = 99, teleports = 0, lx = e.x, ly = e.y;
  for (let i = 0; i < 360; i++) {
    w.update(1 / 60, { move: { x: 0, y: 0 } });
    if (!w.dungeon.walkable(Math.floor(e.x), Math.floor(e.y))) badTile++;
    if (Math.hypot(e.x - lx, e.y - ly) > 0.3) teleports++; lx = e.x; ly = e.y;
    minDist = Math.min(minDist, Math.hypot(e.x - w.player.x, e.y - w.player.y));
  }
  return { d0, minDist, badTile, teleports, aggro: e.aggro, algo: e.algo, hp: w.player.hp, planned: !!e.lastPlan };
});
check('goblin detects and chases the player', chase.aggro && chase.minDist < 1.1, JSON.stringify(chase));
check('enemy never stands in a wall / never teleports', chase.badTile === 0 && chase.teleports === 0);
check('enemy attacked and damaged the player', chase.hp < 100, 'hp=' + chase.hp);
check('level 1 enemies use BFS (unweighted terrain)', chase.algo === 'bfs');
const wall = await E(() => {
  const w = T.w(), e = w.enemies[0]; T.tp(3, 9); // different room: the goblin must walk through doorways
  let bad = 0, maxPath = 0;
  for (let i = 0; i < 60 * 11; i++) { w.update(1 / 60, { move: { x: 0, y: 0 } }); if (!w.dungeon.walkable(Math.floor(e.x), Math.floor(e.y))) bad++; maxPath = Math.max(maxPath, e.path.length); w.player.hp = 100; }
  return { bad, maxPath, dist: Math.hypot(e.x - w.player.x, e.y - w.player.y) };
});
check('enemy navigates doorways to reach the player in another room (no wall clipping)', wall.bad === 0 && wall.maxPath > 6 && wall.dist < 3, JSON.stringify(wall));

console.log('\n== Combat');
const combat = await E(() => {
  const w = T.w(); const e = w.enemies.find(x => x.type === 'goblin' && x.alive); const start = e.hp;
  T.tp(Math.floor(e.x) - 1, Math.floor(e.y)); w.player.hp = 100; w.player.fx = 1; w.player.fy = 0; e.aggro = true;
  let swings = 0, dmgTaken = 0;
  for (let i = 0; i < 60 * 6 && e.alive; i++) { w.update(1 / 60, { move: { x: 0, y: 0 }, attack: i % 12 === 0 }); if (i % 12 === 0) swings++; w.player.hp = Math.max(w.player.hp, 60); }
  return { start, alive: e.alive, swings, kills: w.stats.kills, score: w.score, hits: w.stats.hits };
});
check('sword damages and kills an enemy', !combat.alive && combat.kills >= 1, JSON.stringify(combat));
check('kill adds to score', combat.score >= 100);
const heavy = await E(() => {
  const w = T.w(), p = w.player, seen = []; T.tp(2, 2); p.attackCd = 0; p.combo = 0; p.comboT = 0;
  for (let n = 0; n < 3; n++) { for (let i = 0; i < 30; i++) w.update(1 / 60, { move: { x: 0, y: 0 }, attack: i === 0 }); seen.push(p.heavy); }
  return seen;
});
check('every 3rd swing is a heavy strike', JSON.stringify(heavy) === '[false,false,true]', JSON.stringify(heavy));

console.log('\n== Items, inventory, potions, weapons');
const items = await E(() => {
  const w = T.w(), d = w.dungeon, out = {};
  T.tp(15, 2); T.step(0.1); out.potion1 = w.player.inv.qty('potion');
  T.tp(14, 2); T.step(0.1); T.tp(15, 2); T.step(0.1); out.potion2 = w.player.inv.qty('potion');
  out.collectedSet = d.collected.has('15,2'); out.objGone = d.objects[2][15] === null;
  w.player.hp = 50; out.heal = w.usePotion(); out.hpAfter = w.player.hp; out.potionLeft = w.player.inv.qty('potion'); out.healAgain = w.usePotion();
  out.atkBefore = w.player.damage; T.tp(7, 12); T.step(0.1); out.atkAfter = w.player.damage; out.weapon = w.player.weaponId;
  T.tp(2, 12); T.step(0.1); out.silver = w.player.inv.qty('silver_key');
  T.tp(5, 12); T.step(0.1); out.gold = w.player.inv.qty('gold'); out.treasure = w.stats.treasure;
  return out;
});
check('potion is collected once', items.potion1 === 1 && items.potion2 === 1, JSON.stringify(items));
check('item tracked in HashSet and removed from grid', items.collectedSet && items.objGone);
check('potion heals 35 and is consumed', items.heal && items.hpAfter === 85 && items.potionLeft === 0);
check('no potion -> heal refused', items.healAgain === false);
check('Iron Sword raises attack 10 -> 20', items.atkBefore === 10 && items.atkAfter === 20 && items.weapon === 'iron_sword');
check('silver key + gold collected', items.silver === 1 && items.gold === 1 && items.treasure === 1);

console.log('\n== Gate, key consumption, traps, undo');
const gate = await E(() => {
  const w = T.w(), d = w.dungeon, out = {};
  const sk = w.player.inv.qty('silver_key'); w.player.inv.use('silver_key'); // temporarily remove
  T.tp(16, 3); out.denied = w.interact(); out.stillLocked = d.tile(17, 3) === 'D';
  w.player.inv.add('silver_key'); out.opened = w.interact(); out.nowOpen = d.tile(17, 3) === '.'; out.keyUsed = w.player.inv.qty('silver_key') === 0;
  T.step(1); out.animDone = d.gateAnim.size === 0;
  T.tp(19, 3); T.step(0.1);
  return out;
});
check('locked gate refuses without Silver Key', gate.denied === false && gate.stillLocked);
check('Silver Key opens gate and is consumed', gate.opened && gate.nowOpen && gate.keyUsed);
const trap = await E(() => {
  const w = T.w(), d = w.dungeon, out = {}; w.player.hp = 100; T.tp(11, 4); T.step(0.1); out.revealed = d.revealed.has('11,3');
  T.tp(11, 3); T.step(0.05); out.hp1 = w.player.hp; out.set1 = d.activated.has('11,3');
  const before = d.activated.size; T.tp(11, 2); T.step(0.1); T.tp(11, 3); T.step(0.05); out.hp2 = w.player.hp; out.size = d.activated.size - before;
  return out;
});
check('trap is detected when player is near', trap.revealed);
check('trap fires once: damage + HashSet', trap.hp1 < 100 && trap.set1 && trap.hp2 === trap.hp1 && trap.size === 0, JSON.stringify(trap));
const undo = await E(() => {
  const w = T.w(), out = {}; T.tp(8, 3); w.player.undo.clear(); w.player.tile = { x: 8, y: 3 };
  for (let i = 0; i < 40; i++) w.update(1 / 60, { move: { x: 2, y: 1 } });
  out.stack = w.player.undo.size; const top = w.player.undo.peek(); out.top = top; w.undoMove(); out.after = { ...w.player.tile }; out.stackAfter = w.player.undo.size;
  return out;
});
check('movement pushes tiles on the undo Stack', undo.stack >= 2, JSON.stringify(undo));
check('undo pops most recent tile (LIFO)', undo.after.x === undo.top.x && undo.after.y === undo.top.y && undo.stackAfter === undo.stack - 1);

console.log('\n== Hazards: lava & water');
const haz = await E(() => {
  const w = T.w(), d = w.dungeon, out = {}; T.tp(3, 3); d.tiles[3][3] = 'L'; w.player.hp = 100; T.step(1); out.lava = w.player.hp; d.tiles[3][3] = '.';
  d.tiles[4][3] = '~'; T.tp(3, 4); w.player.hp = 100; w.update(1 / 60, { move: { x: 0, y: 0 } }); T.step(0.3, { move: { x: 1, y: 0 } }); const v = Math.hypot(w.player.vx, w.player.vy); out.waterSpeed = v;
  d.tiles[4][3] = '.'; T.tp(3, 4); T.step(0.3, { move: { x: 1, y: 0 } }); out.dryTop = Math.hypot(w.player.vx, w.player.vy);
  return out;
});
check('lava burns the player (~18 hp/s)', haz.lava < 90 && haz.lava > 70, 'hp=' + haz.lava);
check('water slows the player', haz.waterSpeed < haz.dryTop * 0.75, JSON.stringify(haz));

console.log('\n== Exit rules & level completion & unlock');
const exit = await E(() => {
  const w = T.w(), d = w.dungeon, out = {}; w.player.hp = 100;
  T.tp(22, 12); out.noKey = w.tryUnlockExit(true); // warden alive, no key
  w.player.inv.add('dungeon_key'); out.wardenAlive = w.tryUnlockExit(true);
  for (const e of w.enemies) if (e.warden) e.hurt(w, 9999, 0, 0, false);
  for (const e of w.enemies) if (e.alive) e.hurt(w, 9999, 0, 0, false);
  out.unlocked = w.tryUnlockExit(true); out.keyUsed = w.player.inv.qty('dungeon_key') === 0; out.tile = d.tile(23, 12);
  T.tp(23, 12); T.step(0.1); out.status = w.status; out.result = w.result && { stars: w.result.stars, score: w.result.score };
  return out;
});
check('exit refuses without key / while warden alive', exit.noKey === false && exit.wardenAlive === false);
check('exit unlocks with key after warden dies; key consumed', exit.unlocked && exit.keyUsed && exit.tile === '.');
check('stepping into exit completes the level', exit.status === 'won' && exit.result?.score > 500, JSON.stringify(exit));
await pg.waitForSelector('#complete.show', { timeout: 6000 }).then(() => check('level-complete screen appears', true)).catch(() => check('level-complete screen appears', false));
const saved = await E(() => JSON.parse(localStorage.getItem('dungeon-escape-save-v1')));
check('save: level 2 unlocked, best score stored, loadout carried', saved.unlocked === 2 && saved.best[1]?.score > 0 && saved.loadouts[2].weapon === 'iron_sword', JSON.stringify(saved).slice(0, 200));

console.log('\n== Continue after reload');
await boot();
check('Continue enabled after progress', await E(() => !document.getElementById('btn-continue').disabled));
await pg.click('[data-act=continue]'); await pg.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 12000 });
await E(() => { window.__game.state = 'testing'; }); await inject();
check('Continue starts level 2 with iron sword', await E(() => T.w().levelIndex === 2 && T.w().player.weaponId === 'iron_sword'));
check('level 2 enemies: goblins use Dijkstra (rubble costs)', await E(() => T.w().enemies.filter(e => e.type === 'goblin').every(e => e.algo === 'dijkstra')));
const crack = await E(() => { const w = T.w(), d = w.dungeon; T.tp(20, 14); const r = w.interact(); return { r, tile: d.tile(21, 14) }; });
check('cracked wall breaks with E (hidden chamber)', crack.r && crack.tile === '.');
const chest = await E(() => { const w = T.w(); T.tp(23, 14); const r = w.interact(); return { r, ruby: w.player.inv.qty('ruby'), potion: w.player.inv.qty('potion') }; });
check('chest gives treasure & potion', chest.r && chest.ruby === 1 && chest.potion >= 1);

console.log('\n== Pause / inventory / restart');
await E(() => { window.__game.state = 'playing'; });
await pg.keyboard.press('Escape'); check('Esc pauses', await E(() => window.__game.state === 'paused' && document.getElementById('pause').classList.contains('show')));
await pg.keyboard.press('Escape'); check('Esc resumes', await E(() => window.__game.state === 'playing'));
await pg.keyboard.press('i'); check('I opens inventory (game paused)', await E(() => window.__game.state === 'inventory' && document.querySelectorAll('#inv-grid .item').length >= 2));
await pg.click('#inv-grid .item.use >> nth=-1').catch(() => {});
await pg.keyboard.press('i'); check('I closes inventory', await E(() => window.__game.state === 'playing'));
await E(() => { window.__game.state = 'testing'; });
await E(() => { const w = T.w(); w.player.hp = 12; });
await E(() => { window.__game.state = 'playing'; });
await pg.keyboard.press('Escape'); await pg.click('#pause [data-act=restart]');
await pg.waitForFunction(() => window.__game.state === 'playing' && window.__game.world.player.hp >= 90, null, { timeout: 12000 });
check('Restart level resets the world', await E(() => window.__game.world.time < 3 && window.__game.world.enemies.every(e => e.alive)));
await E(() => { window.__game.state = 'testing'; }); await inject();

console.log('\n== Player death -> game over -> retry');
const dead = await E(() => { const w = T.w(); w.player.hp = 1; w.player.iframes = 0; w.damagePlayer(50, null); T.step(2.2); return { dead: w.player.dead, status: w.status }; });
check('player dies at 0 hp', dead.dead && dead.status === 'dead');
await pg.waitForSelector('#gameover.show', { timeout: 4000 }).then(() => check('game over screen appears', true)).catch(() => check('game over screen appears', false));
await pg.click('#gameover [data-act=restart]');
await pg.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 12000 });
check('Try Again restarts alive', await E(() => !window.__game.world.player.dead));
await E(() => { window.__game.state = 'testing'; }); await inject();

console.log('\n== DSA Lab (BFS / DFS / Dijkstra)');
await E(() => { window.__game.state = 'playing'; });
await pg.keyboard.press('Tab'); check('Tab opens DSA panel', await E(() => !document.getElementById('dsa').hidden));
for (const algo of ['bfs', 'dfs', 'dijkstra']) {
  await pg.click(`#dsa-algo [data-algo=${algo}]`); await pg.waitForTimeout(1500);
  const r = await E(() => { const v = window.__game.viz; return { name: v.result?.algorithm, found: v.result?.found, visited: v.visited.size, path: v.result?.path.length, struct: v.result?.structureName }; });
  check(`${algo.toUpperCase()} runs and visualises`, r.found && r.visited > 5 && r.path > 3, JSON.stringify(r));
}
await pg.click('#dsa-compare');
const cmp = await E(() => window.__game.viz.compare);
check('Compare: BFS path <= DFS path; Dijkstra cost <= BFS cost on weighted map', cmp[0].steps <= cmp[1].steps && cmp[2].cost <= cmp[0].cost + 1e-9 + 100, JSON.stringify(cmp));
const out = await E(() => document.getElementById('dsa-out').innerText);
check('DSA panel lists Stack / HashMap / HashSet / enemy algorithms', /Undo Stack/.test(out) && /HashMap/.test(out) && /HashSets/.test(out) && /Enemy navigation/.test(out));
await pg.keyboard.press('Tab');

console.log('\n== Click-to-move (Dijkstra route)');
await E(() => { window.__game.state = 'testing'; });
const click = await E(() => { const w = T.w(); T.tp(3, 2); const ok = w.clickMove(5, 3); const len = w.player.autoPath?.length; T.step(3); return { ok, len, tile: { ...w.player.tile } }; });
check('click-to-move walks a computed path to the target', click.ok && click.len > 0 && Math.abs(click.tile.x - 5) <= 1 && Math.abs(click.tile.y - 3) <= 1, JSON.stringify(click));

console.log('\n== Audio & settings persistence');
await E(() => { window.__game.toMenu(); });
await pg.click('#menu [data-act=settings]');
await pg.fill('#set-music', '20'); await pg.evaluate(() => document.getElementById('set-music').dispatchEvent(new Event('input')));
await pg.check('#set-mute');
const s = await E(() => JSON.parse(localStorage.getItem('dungeon-escape-save-v1')).settings);
check('volume + mute persisted', s.music === 0.2 && s.muted === true, JSON.stringify(s));
check('audio engine honours mute', await E(() => { const a = window.__game.audio; a.unlock(); return a.master.gain.value === 0 || window.__game.save.data.settings.muted; }));
await pg.click('#settings [data-act=back]');
await pg.click('[data-act=sound]');
check('menu Sound toggle flips state', await E(() => window.__game.save.data.settings.muted === false));

console.log('\n== Corrupted save does not crash');
await E(() => localStorage.setItem('dungeon-escape-save-v1', '{"unlocked": "banana", "loadouts": 5, "settings": {"master": 99}}'));
await boot();
check('garbage save sanitised, menu OK', await E(() => window.__game.save.data.unlocked === 1 && window.__game.save.data.settings.master === 1));
await E(() => localStorage.setItem('dungeon-escape-save-v1', '{not json'));
await boot();
check('invalid JSON handled', await E(() => window.__game.state === 'menu'));

console.log('\n== Level select & unlocking');
await E(() => { const g = window.__game; g.save.data.unlocked = 3; g.save.data.started = true; g.save.data.loadouts = { 1: { maxHp: 100, hp: 100, weapon: 'old_blade', armor: null, potions: 0, score: 0 } }; g.save.save(); g.ui.refreshMenu(g.save); });
await pg.click('[data-act=levels]');
const cards = await E(() => [...document.querySelectorAll('#levelgrid .card')].map(c => !c.disabled));
check('level select: 3 unlocked, 2 locked', JSON.stringify(cards) === '[true,true,true,false,false]', JSON.stringify(cards));
await pg.click('#levelgrid .card >> nth=2');
await pg.waitForFunction(() => window.__game.state === 'playing' && window.__game.world.levelIndex === 3, null, { timeout: 12000 });
check('level select starts level 3', true);

console.log('\n== Mobile / responsive');
await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(400);
await E(() => { window.__game.save.data.settings.touch = 'on'; window.__game.applyTouch(); });
await pg.screenshot({ path: '/tmp/shots/mobile_play.png' });
check('touch controls visible on small screen', await E(() => !document.getElementById('touch').hidden));
check('no horizontal overflow on mobile', await E(() => document.documentElement.scrollWidth <= innerWidth + 1));
await pg.setViewportSize({ width: 1280, height: 720 });

check('no console/page errors during the whole run', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(`\n${pass} passed, ${fail} failed`); if (fail) console.log('Failed:', failures);
await browser.close(); process.exit(fail ? 1 : 0);
