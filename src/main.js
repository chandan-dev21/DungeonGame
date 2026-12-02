/**
 * Game bootstrap + state machine.
 * States: loading -> menu -> intro -> playing <-> paused/inventory -> (complete | gameover) -> ...
 */
import { THEMES } from './config.js';
import { LEVELS } from './levels.js';
import { World } from './game/World.js';
import { DSAViz } from './game/DSAViz.js';
import { Renderer } from './render/Renderer.js';
import { makeIconURLs } from './render/sprites.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { SaveManager, MAX_LEVEL, defaultLoadout } from './save/SaveManager.js';
import { Input } from './input/Input.js';
import { UI } from './ui/UI.js';
import { bfs } from './dsa/pathfinding.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(r));

class Game {
  constructor() {
    this.state = 'loading';
    this.t = 0; this.last = performance.now();
    this.world = null; this.menuWorld = null; this.menuT = 0; this.menuLevel = 0; this.menuPath = []; this.menuPos = 0;
    this.viz = new DSAViz(); this.dsaOpen = false;
    this.endTimer = null;
  }

  async init() {
    const canvas = $('game');
    this.renderer = new Renderer(canvas);
    this.save = new SaveManager();
    this.audio = new AudioEngine(this.save.data.settings);
    const keys = Object.keys(THEMES);
    this.ui = null;
    const steps = keys.length + 3; let n = 0;
    const tick = async (text) => { n++; if (this.ui) this.ui.loading(n / steps, text); else { $('loadbar').style.width = (n / steps * 100) + '%'; $('loadtext').textContent = text; } await nextFrame(); };
    await tick('Carving the dungeon…');
    this.icons = makeIconURLs(56);
    this.ui = new UI(this.icons);
    await tick('Forging weapons…');
    for (const k of keys) { this.renderer.setTheme(k); await tick(`Laying stones: ${k}…`); }   // warm the tile cache
    this.renderer.atlasKey = null;
    this.input = new Input(canvas, (a) => this.onAction(a), (x, y, b, shift) => this.onCanvasClick(x, y, b, shift));
    this.bindUi();
    this.applySettings();
    await tick('Lighting the torches…');
    window.addEventListener('resize', () => { this.renderer.resize(); this.applyTouch(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
    // first user gesture unlocks audio
    const unlock = () => { this.audio.unlock(); if (this.state === 'menu') this.audio.startMusic(Object.keys(THEMES)[this.menuLevel % 5]); };
    addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
    await sleep(250);
    this.ui.hideLoading();
    this.toMenu(true);
    requestAnimationFrame((ts) => this.loop(ts));
  }

  // ------------------------------------------------------------------ UI wiring
  bindUi() {
    const ui = this.ui, save = this.save;
    ui.bindSettings(save, () => this.applySettings());
    ui.bindDsa(this.viz, () => this.world, () => this.toggleDsa());
    ui.bindTouch(this.input);
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      this.audio.unlock(); this.audio.sfx('click'); this.act(b.dataset.act);
    });
    document.addEventListener('pointerover', (e) => { if (e.target.closest?.('.btn:not(:disabled)')) this.audio.sfx('hover'); });
    $('btn-dsa').addEventListener('click', () => this.toggleDsa());
    $('btn-inv').addEventListener('click', () => this.toggleInventory());
    $('btn-pause').addEventListener('click', () => this.pause());
    $('btn-mute').addEventListener('click', () => this.toggleMute());
    $('slot-potion').addEventListener('click', () => this.world?.usePotion());
    $('btn-reset').addEventListener('click', () => {
      if (confirm('Erase all saved progress and best scores? Settings are kept.')) { this.save.newGame(); this.save.data.started = false; this.save.save(); ui.refreshMenu(save); ui.buildLevelSelect(save, (n) => this.startLevel(n)); ui.toast?.('Progress erased'); }
    });
  }

  applySettings() {
    const s = this.save.data.settings;
    this.audio.settings = s; this.audio.applySettings();
    this.renderer.shakeEnabled = s.shake;
    this.ui.refreshMenu(this.save); this.ui.syncSettings(s);
    $('btn-mute').textContent = s.muted ? 'Mute' : 'Snd';
    this.applyTouch();
  }
  applyTouch() {
    const s = this.save.data.settings.touch;
    const coarse = matchMedia('(pointer: coarse)').matches;
    const on = (s === 'on' || (s === 'auto' && coarse)) && ['playing', 'intro', 'paused', 'inventory'].includes(this.state);
    this.ui.showTouch(on);
  }
  toggleMute() { this.save.setSetting('muted', !this.save.data.settings.muted); this.applySettings(); }

  act(a) {
    const ui = this.ui;
    switch (a) {
      case 'new': this.newGame(); break;
      case 'continue': this.continueGame(); break;
      case 'levels': ui.buildLevelSelect(this.save, (n) => { ui.closeAll(); this.startLevel(n); }); ui.open('levelselect'); break;
      case 'howto': ui.open('howto'); break;
      case 'settings': ui.open('settings'); break;
      case 'credits': ui.open('credits'); break;
      case 'sound': this.toggleMute(); break;
      case 'back': ui.close(); break;
      case 'close-inv': this.toggleInventory(); break;
      case 'resume': this.resume(); break;
      case 'restart': this.restartLevel(); break;
      case 'pause-settings': ui.open('settings'); break;
      case 'pause-howto': ui.open('howto'); break;
      case 'menu': this.toMenu(); break;
      case 'next': this.nextLevel(); break;
    }
  }

  onAction(a) {
    if (this.input.enabled === false && a !== 'pause') return;
    switch (a) {
      case 'pause':
        if (this.state === 'playing') this.pause();
        else if (this.state === 'inventory') this.toggleInventory();
        else if (this.state === 'paused') { if (this.ui.screen === 'pause') this.resume(); else this.ui.close(); }
        else if (this.state === 'menu' && this.ui.screen && this.ui.screen !== 'menu') this.ui.close();
        break;
      case 'inventory': if (this.state === 'playing' || this.state === 'inventory') this.toggleInventory(); break;
      case 'dsa': if (this.state === 'playing' || this.state === 'paused') this.toggleDsa(); break;
      case 'mute': this.toggleMute(); break;
    }
  }

  onCanvasClick(x, y, button, shift) {
    if (this.state !== 'playing' || !this.world) return;
    this.audio.unlock();
    const { tx, ty } = this.renderer.screenToTile(x, y);
    if (shift && this.dsaOpen) {
      this.viz.customTarget = { x: tx, y: ty }; this.viz.targetKind = 'click'; this.ui.refreshDsaTargets(this.world); this.viz.run(this.world); return;
    }
    this.world.clickMove(tx, ty);
  }

  // ------------------------------------------------------------------ state transitions
  hooks() {
    return {
      sfx: (n) => this.audio.sfx(n),
      toast: (t, k) => this.ui.toast(t, k),
      event: (name, data) => this.onWorldEvent(name, data),
    };
  }

  onWorldEvent(name, data) {
    if (name === 'gameOver') { this.state = 'gameover'; this.audio.stopMusic(); this.ui.showGameOver(this.world); this.input.clear(); }
    else if (name === 'levelComplete') this.onLevelComplete(data);
    else if (name === 'inventory' && this.state === 'inventory') this.ui.renderInventory(this.world, (id) => this.world.equip(id), () => this.world.usePotion());
  }

  newGame() {
    this.save.newGame();
    this.ui.refreshMenu(this.save);
    this.ui.closeAll();
    this.startLevel(1, defaultLoadout());
  }
  continueGame() {
    if (!this.save.hasProgress) return;
    this.ui.closeAll();
    this.startLevel(this.save.data.nextLevel);
  }

  async startLevel(n, loadout) {
    n = Math.min(MAX_LEVEL, Math.max(1, n));
    this.audio.unlock();
    this.state = 'transition'; this.input.clear();
    this.ui.fade(true); await sleep(450);
    this.ui.closeAll(); this.ui.clearToasts(); this.ui.resetHud();
    this.audio.stopMusic(true);
    const lo = loadout || this.save.loadoutFor(n);
    this.level = n; this.startLoadout = lo;
    this.world = new World(n, lo, this.hooks());
    this.renderer.setTheme(this.world.def.theme); this.renderer.cam.init = false;
    this.viz.clear(); this.viz.compare = null;
    this.ui.showHud(true);
    if (this.dsaOpen) this.ui.refreshDsaTargets(this.world);
    this.ui.titleCard(n, this.world.def, true);
    this.state = 'intro';
    this.audio.startMusic(this.world.def.theme);
    this.ui.fade(false);
    this.applyTouch();
    await sleep(2600);
    if (this.state !== 'intro') return;
    this.ui.titleCard(n, this.world.def, false);
    this.state = 'playing'; this.applyTouch();
    this.world.toast(`Objective: find the Dungeon Key, defeat the ${this.world.wardenName}, escape.`, 'hint');
  }

  restartLevel() {
    this.ui.closeAll();
    this.startLevel(this.level, this.startLoadout);
  }
  nextLevel() { this.ui.closeAll(); this.startLevel(this.level + 1); }

  pause() { if (this.state !== 'playing') return; this.state = 'paused'; this.input.clear(); this.ui.open('pause'); }
  resume() { if (this.state !== 'paused') return; this.ui.closeAll(); this.state = 'playing'; this.input.clear(); }
  toggleInventory() {
    if (this.state === 'inventory') { this.state = 'playing'; this.ui.close(); this.input.clear(); }
    else if (this.state === 'playing') { this.state = 'inventory'; this.input.clear(); this.ui.renderInventory(this.world, (id) => this.world.equip(id), () => this.world.usePotion()); this.ui.open('inventory'); }
  }
  toggleDsa() {
    this.dsaOpen = !this.dsaOpen;
    this.ui.setDsaOpen(this.dsaOpen, this.world);
    if (this.dsaOpen && !this.viz.result) this.viz.run(this.world);
  }

  onLevelComplete(res) {
    this.save.completeLevel(res.level, res, res.end);
    this.state = 'ending'; this.input.clear();
    this.audio.stopMusic();
    setTimeout(() => {
      if (this.state !== 'ending') return;
      this.ui.buildLevelSelect(this.save, (n) => { this.ui.closeAll(); this.startLevel(n); });
      if (res.level >= MAX_LEVEL) { this.state = 'complete'; this.ui.showVictory(res, this.save); }
      else { this.state = 'complete'; this.ui.showComplete(res, this.world.def, false); }
    }, 1600);
  }

  toMenu(first = false) {
    this.state = 'menu'; this.input.clear();
    this.ui.closeAll(); this.ui.showHud(false); this.ui.titleCard(1, LEVELS[0], false); this.ui.setDsaOpen(false); this.dsaOpen = false;
    this.world = null;
    this.ui.refreshMenu(this.save);
    this.ui.open('menu'); this.applyTouch();
    this.menuLevel = first ? 0 : this.menuLevel;
    this.setupMenuScene(this.menuLevel);
    this.audio.stopMusic(true);
    if (this.audio.ctx) this.audio.startMusic(Object.keys(THEMES)[this.menuLevel % 5]);
  }

  /** Attract-mode background: the camera walks the BFS shortest route from spawn to exit. */
  setupMenuScene(i) {
    this.menuLevel = i % LEVELS.length;
    this.menuWorld = new World(this.menuLevel + 1, defaultLoadout(), {});
    this.menuWorld.player.dead = false;
    const d = this.menuWorld.dungeon;
    const pass = (x, y) => d.walkable(x, y) || ['D', 'C', 'X'].includes(d.tile(x, y));
    const r = bfs(d, d.spawns.player, d.exitPos, (x, y) => pass(x, y) && d.tile(x, y) !== 'L');
    this.menuPath = r.path; this.menuPos = 0; this.menuT = 0;
    this.renderer.setTheme(this.menuWorld.def.theme); this.renderer.cam.init = false;
  }

  // ------------------------------------------------------------------ main loop
  loop(ts) {
    const dt = Math.min(0.05, (ts - this.last) / 1000); this.last = ts; this.t += dt;
    try {
      const r = this.renderer;
      if (this.state === 'menu') this.menuFrame(dt);
      else if (this.world) {
        const w = this.world;
        if (this.state === 'playing') {
          w.update(dt, this.input.frame());
          this.viz.update(dt);
        } else if (this.state === 'ending' || this.state === 'complete') { w.update(dt, { move: { x: 0, y: 0 } }); }
        else if (this.state === 'gameover') { w.update(dt, { move: { x: 0, y: 0 } }); }
        else if (this.state === 'intro') w.fx.update(dt);
        if (this.state !== 'paused' && this.state !== 'inventory' && this.state !== 'transition') this.ui.updateHud(w);
        if (this.dsaOpen) this.ui.updateDsa(w, dt);
        r.render(w, this.t, { dsa: this.dsaOpen ? this.viz.view() : null });
      }
    } catch (err) {
      console.error(err);
      if (!this.errShown) { this.errShown = true; this.ui?.toast('Internal error: ' + err.message, 'warn'); }
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  menuFrame(dt) {
    const w = this.menuWorld; if (!w) return;
    this.menuT += dt;
    w.fx.update(dt);
    if (Math.random() < dt * 8) { const px = w.player.x, py = w.player.y; w.fx.ember(px + (Math.random() - .5) * 8, py + (Math.random() - .5) * 8, Math.random() < .5 ? '#ffb347' : '#ff7a2a'); }
    // walk the camera focus along the BFS path
    this.menuPos += dt * 1.1;
    const path = this.menuPath, last = path.length - 1;
    const f = Math.min(last, this.menuPos);
    const i = Math.floor(f), a = path[i], b = path[Math.min(last, i + 1)] || a, k = f - i;
    const fx = a.x + (b.x - a.x) * k + 0.5, fy = a.y + (b.y - a.y) * k + 0.5;
    w.player.x = fx; w.player.y = fy;
    if (this.menuT > 22 || this.menuPos > last + 1) {
      this.menuT = -1e9;
      this.ui.fade(true);
      setTimeout(() => { if (this.state === 'menu') { this.setupMenuScene(this.menuLevel + 1); if (this.audio.ctx) this.audio.startMusic(Object.keys(THEMES)[this.menuLevel % 5]); this.ui.fade(false); } }, 500);
    }
    this.renderer.render(w, this.t, { cam: { x: fx, y: fy }, hidePlayer: true, offsetX: Math.min(260, this.renderer.W * 0.18) });
  }
}

const game = new Game();
window.__game = game;           // exposed for debugging / automated tests
game.init().catch((e) => {
  console.error(e);
  const el = document.getElementById('loaderror'); if (el) { el.hidden = false; el.textContent = 'Failed to start: ' + e.message; }
});
