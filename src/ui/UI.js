/** DOM user interface: screens, HUD, inventory, DSA Lab, toasts, touch controls. */
import { ITEMS, BASE_WEAPON } from '../config.js';
import { LEVELS } from '../levels.js';
import { THEMES } from '../config.js';

const $ = (id) => document.getElementById(id);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const THEME_COLOR = { dungeon: '#c98a4a', fortress: '#9a7bd0', flooded: '#3fb7d0', lava: '#ff5a1a', abyss: '#4fe3d1' };

export class UI {
  constructor(icons) {
    this.icons = icons;
    this.screen = null; this.stack = [];
    this.lastObjectives = ''; this.hudCache = {};
    this.dsaTimer = 0;
    $('ic-potion').src = icons.potion; $('ic-silver').src = icons.silver_key; $('ic-dungeon').src = icons.dungeon_key; $('ic-gold').src = icons.gold;
  }

  // ------------------------------------------------------------ screen stack
  _set(id, on) { const el = $(id); if (el) el.classList.toggle('show', on); }
  open(id) {
    if (this.screen === id) return;
    if (this.screen) { this.stack.push(this.screen); if (this.screen !== 'menu') this._set(this.screen, false); }
    this.screen = id; this._set(id, true);
  }
  close() {
    if (!this.screen) return null;
    if (this.screen !== 'menu') this._set(this.screen, false);
    this.screen = this.stack.pop() || null;
    if (this.screen) this._set(this.screen, true);
    return this.screen;
  }
  closeAll() {
    for (const s of [this.screen, ...this.stack]) if (s) this._set(s, false);
    this.screen = null; this.stack = [];
  }
  /** Replace everything with a single screen. */
  only(id) { this.closeAll(); this.screen = id; this._set(id, true); }
  showHud(on) { $('hud').classList.toggle('show', on); }

  // ------------------------------------------------------------ loading
  loading(frac, text) { $('loadbar').style.width = Math.round(frac * 100) + '%'; if (text) $('loadtext').textContent = text; }
  loadError(msg) { const e = $('loaderror'); e.hidden = false; e.textContent = msg; }
  hideLoading() { $('loading').classList.remove('show'); }

  // ------------------------------------------------------------ toasts / cards
  toast(text, kind = 'info') {
    const box = $('toasts');
    if (box.lastChild && box.lastChild.textContent === text) return;
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text; box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), kind === 'hint' ? 5200 : 3200);
    setTimeout(() => el.remove(), kind === 'hint' ? 5700 : 3700);
  }
  clearToasts() { $('toasts').innerHTML = ''; }
  titleCard(level, def, on) {
    $('tc-num').textContent = `LEVEL ${level}`; $('tc-name').textContent = def.name; $('tc-story').textContent = def.story;
    $('titlecard').classList.toggle('show', on);
  }
  fade(on) { $('fade').classList.toggle('on', on); }

  // ------------------------------------------------------------ menu / level select
  refreshMenu(save) {
    $('btn-continue').disabled = !save.hasProgress;
    $('btn-levels').disabled = save.data.unlocked < 2 && !save.hasProgress;
    $('btn-sound').textContent = 'Sound: ' + (save.data.settings.muted ? 'Off' : 'On');
  }
  buildLevelSelect(save, onPick) {
    const grid = $('levelgrid'); grid.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const n = i + 1, unlocked = n <= save.data.unlocked, best = save.data.best[n];
      const b = document.createElement('button'); b.className = 'card'; b.disabled = !unlocked; b.style.setProperty('--c', THEME_COLOR[lv.theme]);
      const stars = best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) : '☆☆☆';
      b.innerHTML = `<div class="n">${unlocked ? n : 'Locked'}</div><div class="t">${lv.name}</div><div class="s">${lv.story.split('.')[0]}.</div>
        <div class="m"><span class="starrow">${stars.split('').map(c => c === '★' ? '<b>★</b>' : c).join('')}</span><span>${best ? 'Best ' + best.score : unlocked ? 'New' : ''}</span></div>`;
      if (unlocked) b.addEventListener('click', () => onPick(n));
      grid.appendChild(b);
    });
  }

  // ------------------------------------------------------------ settings
  bindSettings(save, onChange) {
    const s = save.data.settings;
    const map = { 'set-master': 'master', 'set-music': 'music', 'set-sfx': 'sfx' };
    for (const [id, key] of Object.entries(map)) {
      const el = $(id); el.value = Math.round(s[key] * 100);
      el.addEventListener('input', () => { save.setSetting(key, el.value / 100); onChange(); });
    }
    const mute = $('set-mute'), shake = $('set-shake'), touch = $('set-touch');
    mute.checked = s.muted; shake.checked = s.shake; touch.value = s.touch;
    mute.addEventListener('change', () => { save.setSetting('muted', mute.checked); onChange(); });
    shake.addEventListener('change', () => { save.setSetting('shake', shake.checked); onChange(); });
    touch.addEventListener('change', () => { save.setSetting('touch', touch.value); onChange(); });
  }
  syncSettings(s) { $('set-mute').checked = s.muted; }

  // ------------------------------------------------------------ HUD
  updateHud(world) {
    const p = world.player, c = this.hudCache;
    const set = (key, val, fn) => { if (c[key] !== val) { c[key] = val; fn(val); } };
    const pct = Math.max(0, p.hp / p.maxHp * 100);
    set('hp', Math.round(p.hp * 10) / 10 + '/' + p.maxHp, () => {
      $('hp-fill').style.width = pct + '%'; $('hp-ghost').style.width = pct + '%';
      $('hp-text').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}  (${Math.ceil(pct)}%)`;
      $('hp-fill').classList.toggle('low', pct < 30);
    });
    set('wp', p.weaponId, () => { $('hud-weapon').textContent = p.weapon.name; $('hud-weapon-icon').src = this.icons[p.weaponId] || this.icons.old_blade; });
    set('atk', p.damage, v => { $('hud-attack').textContent = v; });
    set('arm', p.armorId || '-', () => { $('hud-armor').textContent = Math.round(p.armorReduce * 100) + '%'; $('hud-armor-icon').src = p.armorId ? this.icons[p.armorId] : this.icons.wooden_shield; $('hud-armor-icon').style.opacity = p.armorId ? 1 : .3; });
    set('lv', world.levelIndex, () => { $('hud-level').textContent = `Level ${world.levelIndex}`; $('hud-levelname').textContent = world.def.name; });
    set('sc', world.startLoadout.score + world.score, v => { $('hud-score').textContent = v; });
    set('tm', Math.floor(world.time), () => { $('hud-time').textContent = fmtTime(world.time); });
    const q = (id, n) => set('q' + id, n, v => { $('q-' + id).textContent = v; $('q-' + id).parentElement.classList.toggle('empty', v === 0); });
    q('potion', p.inv.qty('potion')); q('silver', p.inv.qty('silver_key')); q('dungeon', p.inv.qty('dungeon_key')); q('gold', world.stats.treasure);
    const objs = world.objectives(), sig = JSON.stringify(objs);
    if (sig !== this.lastObjectives) {
      this.lastObjectives = sig;
      $('objectives').innerHTML = '<h4>OBJECTIVES</h4><ul>' + objs.map(o => `<li class="${o.done ? 'done' : ''}">${o.text}</li>`).join('') + '</ul>';
    }
    const pr = $('prompt'); const txt = world.prompt || '';
    if (c.prompt !== txt) { c.prompt = txt; pr.textContent = txt; pr.classList.toggle('show', !!txt); }
  }
  resetHud() { this.hudCache = {}; this.lastObjectives = ''; }

  // ------------------------------------------------------------ inventory
  renderInventory(world, onEquip, onPotion) {
    const p = world.player, grid = $('inv-grid');
    $('inv-stats').innerHTML = [
      `Health <b>${Math.ceil(p.hp)}/${p.maxHp}</b>`, `Attack <b>${p.damage}</b>`, `Guard <b>${Math.round(p.armorReduce * 100)}%</b>`,
      `Score <b>${world.startLoadout.score + world.score}</b>`, `Kills <b>${world.stats.kills}</b>`,
    ].map(t => `<span class="chip">${t}</span>`).join('');
    grid.innerHTML = '';
    const rows = [];
    rows.push({ id: 'old_blade', qty: 1, def: { name: BASE_WEAPON.name, kind: 'weapon', desc: `Attack ${BASE_WEAPON.damage}.` } });
    for (const [id, qty] of p.inv.entries()) rows.push({ id, qty, def: ITEMS[id] });
    for (const r of rows) {
      const { id, qty, def } = r;
      const equipped = id === p.weaponId || id === p.armorId;
      const usable = def.kind === 'weapon' || def.kind === 'armor' || id === 'potion';
      const el = document.createElement(usable ? 'button' : 'div');
      el.className = 'item' + (usable ? ' use' : '') + (equipped ? ' equipped' : '');
      el.innerHTML = `<img src="${this.icons[id]}" alt=""><div><b>${def.name}</b><small>${def.desc}</small>${equipped ? '<span class="tag">EQUIPPED</span>' : ''}</div>${qty > 1 || def.kind === 'consumable' || def.kind === 'key' || def.kind === 'treasure' ? `<span class="q">×${qty}</span>` : ''}`;
      if (usable) el.addEventListener('click', () => { if (id === 'potion') onPotion(); else onEquip(id); });
      grid.appendChild(el);
    }
  }

  // ------------------------------------------------------------ end screens
  showComplete(res, def, isFinal, totals) {
    $('cp-title').textContent = isFinal ? 'Dungeon Conquered' : 'Level Complete';
    $('cp-stars').innerHTML = [1, 2, 3].map(i => i <= res.stars ? '<b>★</b>' : '☆').join('');
    const b = res.breakdown;
    $('cp-table').innerHTML = `
      <tr><td>Treasure &amp; kills</td><td>${b.loot}</td></tr>
      <tr><td>Level completion</td><td>+${b.completion}</td></tr>
      <tr><td>Time bonus (${fmtTime(res.time)})</td><td>+${b.time}</td></tr>
      <tr><td>Health bonus</td><td>+${b.health}</td></tr>
      <tr><td>Treasure found</td><td>${res.treasure} / ${res.treasureTotal}</td></tr>
      <tr><td>Enemies defeated</td><td>${res.kills}</td></tr>
      <tr class="total"><td>Level score</td><td>${res.score}</td></tr>`;
    $('cp-next').hidden = isFinal;
    this.only('complete');
  }
  showVictory(res, save) {
    $('vic-story').textContent = 'The Boss crumbles into the abyss. Cold air, then daylight. You climb out of the Dungeon, alive.';
    const total = res.end.score;
    $('vic-table').innerHTML = `
      <tr><td>Final level score</td><td>${res.score}</td></tr>
      <tr><td>Levels completed</td><td>5 / 5</td></tr>
      <tr><td>Stars earned</td><td>${Object.values(save.data.best).reduce((a, b) => a + b.stars, 0)} / 15</td></tr>
      <tr class="total"><td>Total score</td><td>${total}</td></tr>`;
    this.only('victory');
  }
  showGameOver(world) {
    const p = world.player;
    $('go-text').textContent = `Level ${world.levelIndex} — ${world.def.name}. You defeated ${world.stats.kills} foes and collected ${world.stats.treasure} treasures before falling.`;
    this.only('gameover');
  }

  // ------------------------------------------------------------ DSA lab
  bindDsa(viz, getWorld, onToggleClose) {
    this.viz = viz; this.getWorld = getWorld;
    document.querySelectorAll('#dsa-algo button').forEach(b => b.addEventListener('click', () => {
      viz.algo = b.dataset.algo; document.querySelectorAll('#dsa-algo button').forEach(x => x.classList.toggle('on', x === b));
      viz.run(getWorld());
    }));
    $('dsa-target').addEventListener('change', (e) => { viz.targetKind = e.target.value; });
    $('dsa-speed').addEventListener('input', (e) => { viz.speed = +e.target.value; });
    $('dsa-run').addEventListener('click', () => viz.run(getWorld()));
    $('dsa-compare').addEventListener('click', () => viz.runCompare(getWorld()));
    $('dsa-clear').addEventListener('click', () => { viz.clear(); viz.compare = null; });
    $('dsa-costs').addEventListener('change', (e) => { viz.showCosts = e.target.checked; });
    $('dsa-epaths').addEventListener('change', (e) => { viz.enemyPaths = e.target.checked; });
    $('dsa-close').addEventListener('click', onToggleClose);
  }
  setDsaOpen(on, world) {
    $('dsa').hidden = !on; $('btn-dsa').classList.toggle('on', on);
    if (on && world) this.refreshDsaTargets(world);
  }
  refreshDsaTargets(world) {
    const sel = $('dsa-target'), cur = this.viz.targetKind;
    const opts = this.viz.targetOptions(world);
    sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    if (!opts.some(o => o[0] === cur)) this.viz.targetKind = opts[0][0];
    sel.value = this.viz.targetKind;
  }
  updateDsa(world, dt) {
    this.dsaTimer -= dt; if (this.dsaTimer > 0) return; this.dsaTimer = 0.12;
    const v = this.viz, r = v.result, p = world.player, d = world.dungeon;
    const cell = (c) => `(${c.x},${c.y}${c.cost !== undefined ? ':' + c.cost : ''})`;
    let h = '';
    if (v.error) h += `<div style="color:#ff8a80">${v.error}</div>`;
    if (r) {
      h += `<h5>${r.algorithm.toUpperCase()} · ${r.structureName}</h5>`;
      h += `step ${v.index}/${r.trace.length} · visited ${v.visited.size}<br>`;
      h += v.done ? (r.found ? `path: ${r.path.length - 1} steps · cost ${r.cost}` : '<span style="color:#ff8a80">no path found</span>') : (v.running ? 'searching…' : '');
      const front = v.running ? v.frontier : [];
      h += `<br>${r.algorithm === 'DFS' ? 'stack top →' : r.algorithm === 'BFS' ? 'queue front →' : 'heap min →'} ${front.map(cell).join(' ') || '—'}`;
    }
    if (v.compare) {
      h += `<h5>Compare (same target)</h5><table><tr><th>algo</th><th>explored</th><th>steps</th><th>cost</th></tr>${v.compare.map(c => `<tr><td>${c.algo}</td><td>${c.visited}</td><td>${c.found ? c.steps : '–'}</td><td>${c.found ? c.cost : '–'}</td></tr>`).join('')}</table>`;
    }
    h += `<h5>Undo Stack (LIFO) · ${p.undo.size}</h5>${p.undo.snapshot(6).map(cell).join(' ') || '—'}`;
    h += `<h5>Inventory HashMap</h5>{ ${p.inv.entries().map(([k, n]) => `${k}: ${n}`).join(', ') || 'empty'} }`;
    h += `<h5>HashSets</h5>collected: ${d.collected.size} · traps revealed: ${d.revealed.size} · traps sprung: ${d.activated.size}`;
    h += `<h5>Enemy navigation</h5>${world.enemies.filter(e => e.alive).map(e => `${e.name}: ${e.algo.toUpperCase()}${e.lastPlan ? ` (path ${e.lastPlan.path.length}, explored ${e.lastPlan.visited})` : ''}`).join('<br>') || 'none alive'}`;
    $('dsa-out').innerHTML = h;
  }

  // ------------------------------------------------------------ touch
  bindTouch(input) {
    const stick = $('stick'), knob = $('knob');
    let id = null;
    const move = (e) => {
      const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
      const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      input.touchMove = Math.hypot(dx, dy) < 0.15 ? { x: 0, y: 0 } : { x: dx, y: dy };
      knob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
    };
    const end = () => { id = null; input.touchMove = { x: 0, y: 0 }; knob.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); move(e); e.preventDefault(); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    document.querySelectorAll('.tb').forEach(b => {
      const k = b.dataset.t;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (k === 'attack') input.touchAttack = true; else input.press(k); });
      const up = () => { if (k === 'attack') input.touchAttack = false; };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
  }
  showTouch(on) { $('touch').hidden = !on; }
}
