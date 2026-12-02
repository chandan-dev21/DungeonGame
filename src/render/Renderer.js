/**
 * Canvas 2D isometric renderer.
 *   floor pass  -> DSA overlay -> depth-sorted pass (walls, props, items, characters)
 *   -> particles -> dynamic lighting (darkness mask with light holes) -> glow -> vignette
 */
import { TW, TH, WALL_H, THEMES, TERRAIN } from '../config.js';
import { toScreen, toWorld, clamp } from '../core/iso.js';
import { TileAtlas } from './tiles.js';
import { drawPlayer, drawEnemy, drawItemIcon, drawChest, drawBarrel, drawOrbPedestal, ORB_COLORS } from './sprites.js';

const TAU = Math.PI * 2;
const hash2 = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.light = document.createElement('canvas'); this.lctx = this.light.getContext('2d');
    this.cam = { x: 0, y: 0, init: false };
    this.atlasKey = null; this.atlas = null;
    this.dpr = 1; this.W = 0; this.H = 0; this.zoom = 1;
    this.vignette = null; this.shakeEnabled = true;
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(1, Math.round(r.width)); this.H = Math.max(1, Math.round(r.height));
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
    this.light.width = this.canvas.width; this.light.height = this.canvas.height;
    this.zoom = clamp(Math.min(this.W / 900, this.H / 560), this.W < 700 ? 1.0 : 0.75, 1.7);
    this.vignette = null;
  }

  setTheme(key) {
    if (this.atlasKey === key) return;
    if (!this.atlases) this.atlases = new Map();
    if (!this.atlases.has(key)) this.atlases.set(key, new TileAtlas(key));   // cached: switching levels is instant
    this.atlas = this.atlases.get(key); this.atlasKey = key; this.cam.init = false;
  }

  /** Convert a mouse position (CSS px relative to canvas) to a tile. */
  screenToTile(px, py) {
    const sx = (px - this.W / 2) / this.zoom + this.cam.x, sy = (py - this.H / 2) / this.zoom + this.cam.y;
    const w = toWorld(sx, sy);
    return { tx: Math.floor(w.x), ty: Math.floor(w.y), wx: w.x, wy: w.y };
  }

  render(world, t, opts = {}) {
    const { ctx, W, H, dpr, zoom } = this;
    const d = world.dungeon, th = THEMES[world.def.theme], p = world.player;
    this.setTheme(world.def.theme);

    // ---- camera ----
    const target = opts.cam ? toScreen(opts.cam.x, opts.cam.y) : toScreen(p.x, p.y);
    if (!this.cam.init) { this.cam.x = target.x; this.cam.y = target.y - 14; this.cam.init = true; }
    if (opts.offsetX) target.x -= opts.offsetX / zoom;
    const k = opts.cam ? 0.2 : 0.12;
    this.cam.x += (target.x - this.cam.x) * k; this.cam.y += (target.y - 14 - this.cam.y) * k;
    let shx = 0, shy = 0;
    if (this.shakeEnabled && world.fx.shakeAmt > 0) { shx = (Math.random() - .5) * world.fx.shakeAmt * 2; shy = (Math.random() - .5) * world.fx.shakeAmt * 2; }
    const setCam = (c) => c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (W / 2 - this.cam.x * zoom + shx), dpr * (H / 2 - this.cam.y * zoom + shy));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05040a'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    setCam(ctx);

    // visible world-screen rect
    const vx0 = this.cam.x - W / 2 / zoom - TW, vx1 = this.cam.x + W / 2 / zoom + TW;
    const vy0 = this.cam.y - H / 2 / zoom - WALL_H - TH * 2, vy1 = this.cam.y + H / 2 / zoom + TH * 2;
    const visible = (x, y) => { const s = toScreen(x, y); return s.x > vx0 && s.x < vx1 && s.y > vy0 && s.y < vy1; };

    const atlas = this.atlas;
    const lights = [];
    const sorted = [];
    const isWallAt = (x, y) => d.tile(x, y) === '#';
    const nearOpen = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (d.inBounds(x + i, y + j) && d.tile(x + i, y + j) !== '#') return true; return false; };

    // ================= floor pass =================
    for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) {
      if (!visible(x, y)) continue;
      const ch = d.tiles[y][x], s = toScreen(x, y), h = hash2(x, y);
      if (ch === '#') {
        if (nearOpen(x, y)) sorted.push({ depth: x + y + 1, kind: 'wall', x, y, s });
        continue;
      }
      const ox = s.x - TW / 2;
      if (ch === 'C') { sorted.push({ depth: x + y + 1, kind: 'cracked', x, y, s }); continue; }
      if (ch === 'L') { ctx.drawImage(atlas.lava[h % 3], ox, s.y); }
      else if (ch === '~') { ctx.drawImage(atlas.water, ox, s.y); this._waterFx(ctx, s, t, h); }
      else if (ch === 'V') { ctx.drawImage(atlas.void, ox, s.y); }
      else if (ch === ',') { ctx.drawImage(atlas.rubble[h & 1], ox, s.y); }
      else { ctx.drawImage(atlas.floor[h & 3], ox, s.y); }
      if (ch === 'L') {
        const a = 0.18 + 0.18 * Math.sin(t * 1.4 + h % 7); ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ffa02e';
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + TW / 2, s.y + TH / 2); ctx.lineTo(s.x, s.y + TH); ctx.lineTo(s.x - TW / 2, s.y + TH / 2); ctx.closePath(); ctx.fill(); ctx.restore();
        if (x % 3 === 0 && y % 3 === 0) lights.push({ x: x + .5, y: y + .5, r: 3.1, a: 0.85, color: '255,110,30', flicker: 0.1, phase: h });
      }
      // traps (revealed ones are drawn on the floor)
      const o = d.objects[y][x], key = d.key(x, y);
      if (o?.type === 'trap' && (d.revealed.has(key) || d.activated.has(key))) this._trap(ctx, s, d.activated.has(key), t, h);
      if (d.exitPos && d.exitPos.x === x && d.exitPos.y === y) sorted.push({ depth: x + y + 1, kind: 'exit', x, y, s });
      if (ch === 'D') sorted.push({ depth: x + y + 1, kind: 'gate', x, y, s });
      if (ch === 'o') sorted.push({ depth: x + y + 1, kind: 'barrel', x, y, s, h });
      if (ch === 'O') { sorted.push({ depth: x + y + 1, kind: 'orb', x, y, s, h }); lights.push({ x: x + .5, y: y + .5, r: 2.8, a: 0.8, color: ORB_COLORS[h % 4].slice(4, -1), flicker: 0.12, phase: h, lift: 30 }); }
      if (o?.type === 'item') sorted.push({ depth: x + y + 1, kind: 'item', x, y, s, id: o.id, h });
      if (o?.type === 'chest') sorted.push({ depth: x + y + 1, kind: 'chest', x, y, s, o });
    }
    // opening-gate animations (tile already '.' but bars are still rising)
    for (const [k, v] of d.gateAnim) { const [gx, gy] = k.split(',').map(Number); sorted.push({ depth: gx + gy + 1, kind: 'gate', x: gx, y: gy, s: toScreen(gx, gy), anim: v }); }

    // ================= DSA overlay =================
    if (opts.dsa) this._dsa(ctx, world, opts.dsa, t);

    // ================= entities =================
    if (!opts.hidePlayer) sorted.push({ depth: p.x + p.y, kind: 'player' });
    for (const e of world.enemies) sorted.push({ depth: e.x + e.y, kind: 'enemy', e });
    for (const pr of world.projectiles) sorted.push({ depth: pr.x + pr.y, kind: 'proj', pr });
    sorted.sort((a, b) => a.depth - b.depth);

    const ps = toScreen(p.x, p.y);
    for (const it of sorted) {
      switch (it.kind) {
        case 'wall': case 'cracked': {
          const fade = it.depth > p.x + p.y + 0.4 && Math.abs(it.s.x - ps.x) < TW * 0.8 && ps.y > it.s.y - WALL_H && ps.y < it.s.y + TH + 6 && !opts.hidePlayer;
          ctx.globalAlpha = fade ? 0.28 : 1;
          ctx.drawImage(it.kind === 'wall' ? atlas.wall : atlas.cracked, it.s.x - TW / 2, it.s.y - WALL_H);
          ctx.globalAlpha = 1;
          break;
        }
        case 'gate': this._gate(ctx, d, it, t); break;
        case 'exit': this._exit(ctx, d, it, t, lights); break;
        case 'barrel': { const c = toScreen(it.x + .5, it.y + .5); ctx.save(); ctx.translate(c.x, c.y + 4); drawBarrel(ctx, it.h); ctx.restore(); break; }
        case 'orb': { const c = toScreen(it.x + .5, it.y + .5); ctx.save(); ctx.translate(c.x, c.y + 4); drawOrbPedestal(ctx, ORB_COLORS[it.h % 4], t + it.h); ctx.restore(); break; }
        case 'item': {
          const c = toScreen(it.x + .5, it.y + .5), bob = Math.sin(t * 3 + it.h) * 3;
          ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(c.x, c.y + 4, 9 - bob * .4, 3.6, 0, 0, TAU); ctx.fill(); ctx.restore();
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const col = hexToRgb(TERRAIN && itemColor(it.id)); const g = ctx.createRadialGradient(c.x, c.y - 10, 0, c.x, c.y - 10, 24);
          g.addColorStop(0, `rgba(${col},.45)`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y - 10, 24, 0, TAU); ctx.fill(); ctx.restore();
          drawItemIcon(ctx, it.id, c.x, c.y - 12 - bob, 1.05);
          lights.push({ x: it.x + .5, y: it.y + .5, r: 1.5, a: 0.55, color: col, flicker: 0.08, phase: it.h, lift: 14 });
          break;
        }
        case 'chest': { const c = toScreen(it.x + .5, it.y + .5); ctx.save(); ctx.translate(c.x, c.y + 4); ctx.scale(1.1, 1.1); if (it.o.opened) { it.o.openT = Math.min(1, (it.o.openT ?? 1) + 0.05); } drawChest(ctx, it.o.opened ? it.o.openT ?? 1 : 0); ctx.restore(); break; }
        case 'player': this._char(ctx, d, p, t, () => drawPlayer(ctx, p, t, (p.fx - p.fy) >= 0 ? 1 : -1)); break;
        case 'enemy': this._char(ctx, d, it.e, t, () => drawEnemy(ctx, it.e, t, (it.e.fx - it.e.fy) >= 0 ? 1 : -1), true); break;
        case 'proj': {
          const c = toScreen(it.pr.x, it.pr.y); ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(c.x, c.y - 16, 0, c.x, c.y - 16, 16); g.addColorStop(0, 'rgba(255,240,160,1)'); g.addColorStop(0.4, 'rgba(255,130,30,.8)'); g.addColorStop(1, 'rgba(255,60,0,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y - 16, 16, 0, TAU); ctx.fill(); ctx.restore();
          lights.push({ x: it.pr.x, y: it.pr.y, r: 2.2, a: 0.8, color: '255,140,40', flicker: 0.2, phase: 0, lift: 16 });
          break;
        }
      }
    }

    // torches on wall faces (drawn after walls, flames flicker)
    for (const tc of d.torches) {
      if (!visible(tc.x, tc.y)) continue;
      const s = toScreen(tc.x, tc.y);
      const fx = tc.face === 'L' ? s.x - TW / 4 : s.x + TW / 4, fy = s.y + TH * 0.75 - 22;
      this._torch(ctx, fx, fy, t, tc.phase, th.torch);
      const wx = tc.face === 'L' ? tc.x + .5 : tc.x + 1.15, wy = tc.face === 'L' ? tc.y + 1.15 : tc.y + .5;
      lights.push({ x: wx, y: wy, r: 3.4, a: 0.95, color: th.torch.join(','), flicker: 0.18, phase: tc.phase, lift: 20 });
    }

    // ground rings (telegraphs), then particles & texts
    for (const r of world.fx.rings) {
      const c = toScreen(r.x, r.y), k = 1 - r.life / r.max;
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(1, TH / TW);
      ctx.globalAlpha = r.fill ? (1 - k) * 0.6 : 0.35 + 0.35 * Math.sin(k * 20);
      ctx.strokeStyle = r.color; ctx.lineWidth = 3; ctx.fillStyle = r.color;
      const rad = r.radius * TW * 0.707 * (r.fill ? (0.3 + k * 0.7) : 1);
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); r.fill ? ctx.fill() : ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const q of world.fx.particles) {
      const c = toScreen(q.x, q.y); ctx.globalAlpha = Math.max(0, q.life / q.max); ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(c.x, c.y - q.z * 26, q.size, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // ================= lighting =================
    this._lighting(world, t, th, lights, setCam);

    // floating text is drawn above the darkness so numbers stay readable
    setCam(ctx);
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const q of world.fx.texts) {
      const c = toScreen(q.x, q.y); ctx.globalAlpha = Math.min(1, q.life / q.max * 1.6);
      ctx.font = `700 ${q.size}px Cinzel, Georgia, serif`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
      ctx.strokeText(q.str, c.x, c.y - q.z * 30); ctx.fillStyle = q.color; ctx.fillText(q.str, c.x, c.y - q.z * 30);
    }
    ctx.globalAlpha = 1;
    // enemy health bars & debug labels
    for (const e of world.enemies) {
      if (!e.alive || (e.hp >= e.maxHp && !e.aggro && !e.warden && !opts.dsa)) continue;
      const c = toScreen(e.x, e.y), w = 34 * Math.max(1, e.def.size * 0.8), yy = c.y - (e.def.size * 42 + 14);
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(c.x - w / 2 - 1, yy - 1, w + 2, 6);
      ctx.fillStyle = e.warden ? '#ffd24a' : '#e8473d'; ctx.fillRect(c.x - w / 2, yy, w * e.hp / e.maxHp, 4);
      if (e.warden || opts.dsa) { ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; const lab = opts.dsa ? `${e.name} · ${e.algo.toUpperCase()}` : e.name; ctx.strokeText(lab, c.x, yy - 4); ctx.fillText(lab, c.x, yy - 4); }
    }

    // ================= screen-space finish =================
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (world.fx.flash > 0.01) { ctx.globalAlpha = world.fx.flash; ctx.fillStyle = world.fx.flashColor; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); ctx.globalAlpha = 1; }
    if (!this.vignette) {
      const g = ctx.createRadialGradient(this.canvas.width / 2, this.canvas.height / 2, Math.min(this.canvas.width, this.canvas.height) * 0.35, this.canvas.width / 2, this.canvas.height / 2, Math.max(this.canvas.width, this.canvas.height) * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.7)'); this.vignette = g;
    }
    ctx.fillStyle = this.vignette; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (p.hp / p.maxHp < 0.3 && !p.dead && !opts.hidePlayer) {      // low-health pulse
      ctx.globalAlpha = 0.12 + 0.1 * Math.sin(t * 6); ctx.fillStyle = '#b00'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- helpers
  _waterFx(ctx, s, t, h) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + TW / 2, s.y + TH / 2); ctx.lineTo(s.x, s.y + TH); ctx.lineTo(s.x - TW / 2, s.y + TH / 2); ctx.closePath(); ctx.clip();
    ctx.strokeStyle = 'rgba(190,245,255,.28)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const yy = s.y + 8 + i * 9 + Math.sin(t * 1.6 + h % 9 + i * 1.7) * 2.2;
      ctx.beginPath(); ctx.moveTo(s.x - 20, yy); ctx.quadraticCurveTo(s.x - 8, yy - 3, s.x, yy); ctx.quadraticCurveTo(s.x + 8, yy + 3, s.x + 20, yy); ctx.stroke();
    }
    ctx.globalAlpha = 0.10 + 0.08 * Math.sin(t * 1.1 + h); ctx.fillStyle = '#8fefff'; ctx.fillRect(s.x - TW / 2, s.y, TW, TH);
    ctx.restore();
  }

  _trap(ctx, s, sprung, t, h) {
    const cx = s.x, cy = s.y + TH / 2;
    ctx.save();
    ctx.globalAlpha = sprung ? 1 : 0.55 + 0.25 * Math.sin(t * 5 + h);
    ctx.fillStyle = '#2b2b30'; ctx.strokeStyle = sprung ? '#a22' : '#c9a24a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx, cy - 11); ctx.lineTo(cx + 22, cy); ctx.lineTo(cx, cy + 11); ctx.lineTo(cx - 22, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const [dx, dy] of [[-9, 0], [0, -4], [9, 0], [0, 4], [0, 0]]) {
      if (sprung) { ctx.fillStyle = '#d9dde6'; ctx.beginPath(); ctx.moveTo(cx + dx - 2.4, cy + dy + 1); ctx.lineTo(cx + dx, cy + dy - 11); ctx.lineTo(cx + dx + 2.4, cy + dy + 1); ctx.fill(); }
      else { ctx.fillStyle = '#0a0a0c'; ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, 2.6, 1.3, 0, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  _torch(ctx, x, y, t, phase, col) {
    ctx.save();
    ctx.fillStyle = '#2a2420'; ctx.fillRect(x - 1.8, y, 3.6, 12); ctx.fillStyle = '#4a3f36'; ctx.fillRect(x - 4, y - 1, 8, 3);
    const f = 1 + 0.18 * Math.sin(t * 13 + phase) + 0.1 * Math.sin(t * 23 + phase * 2);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y - 6, 0, x, y - 6, 20 * f); g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},.5)`); g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 6, 20 * f, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgb(${Math.min(255, col[0] + 30)},${Math.min(255, col[1] + 40)},${Math.min(255, col[2] + 20)})`;
    ctx.beginPath(); ctx.moveTo(x - 3.6, y - 1); ctx.quadraticCurveTo(x - 4.6 * f, y - 8, x + Math.sin(t * 9 + phase) * 1.5, y - 14 * f); ctx.quadraticCurveTo(x + 4.6 * f, y - 8, x + 3.6, y - 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.ellipse(x, y - 4.5, 1.7, 3.6 * f, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /** Characters are drawn at their feet; submerge them when wading. */
  _char(ctx, d, ent, t, draw, isEnemy) {
    const s = toScreen(ent.x, ent.y);
    const terr = d.terrain(Math.floor(ent.x), Math.floor(ent.y));
    const inWater = terr.name === 'water' && !(isEnemy && ent.agent?.swims === false && false);
    ctx.save(); ctx.translate(s.x, s.y);
    if (inWater) {
      ctx.strokeStyle = 'rgba(200,245,255,.45)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 2; i++) { const r = 8 + ((t * 14 + i * 9) % 18); ctx.globalAlpha = 1 - (r - 8) / 18; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.45, 0, 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.rect(-80, -120, 160, 120 - 7); ctx.clip();
    }
    draw(); ctx.restore();
  }

  _gate(ctx, d, it, t) {
    const { x, y } = it; let open = it.anim !== undefined ? it.anim : 0;
    const horizontalPlane = !(d.walkable(x - 1, y) || d.tile(x - 1, y) === 'D') && !(d.walkable(x + 1, y));
    const pt = (s) => horizontalPlane ? toScreen(x + s, y + .5) : toScreen(x + .5, y + s);
    const H = WALL_H * 0.86 * (1 - Math.min(1, open) * 0.95);
    ctx.save(); ctx.lineCap = 'round';
    const a = pt(0.04), b = pt(0.96);
    ctx.strokeStyle = '#4b4e58'; ctx.lineWidth = 6; for (const q of [a, b]) { ctx.beginPath(); ctx.moveTo(q.x, q.y + 3); ctx.lineTo(q.x, q.y - WALL_H * 0.92); ctx.stroke(); }
    ctx.strokeStyle = '#2c2e36'; ctx.lineWidth = 2.6;
    for (let i = 0; i < 6; i++) { const q = pt(0.12 + i * 0.152); ctx.beginPath(); ctx.moveTo(q.x, q.y + 2); ctx.lineTo(q.x, q.y - H); ctx.stroke(); ctx.strokeStyle = '#7d8190'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q.x - .8, q.y + 2); ctx.lineTo(q.x - .8, q.y - H); ctx.stroke(); ctx.strokeStyle = '#2c2e36'; ctx.lineWidth = 2.6; }
    ctx.strokeStyle = '#5a5e6c'; ctx.lineWidth = 3;
    for (const hh of [H * 0.3, H * 0.75]) { ctx.beginPath(); ctx.moveTo(a.x, a.y - hh); ctx.lineTo(b.x, b.y - hh); ctx.stroke(); }
    ctx.restore();
  }

  _exit(ctx, d, it, t, lights) {
    const { x, y } = it, unlocked = d.exitUnlocked;
    const along = d.walkable(x - 1, y) || d.walkable(x + 1, y);       // passage along x -> frame plane along y
    const pt = (s) => along ? toScreen(x + .5, y + s) : toScreen(x + s, y + .5);
    const H = WALL_H * 0.88;
    const outline = [], inner = [];
    for (let i = 0; i <= 12; i++) { const s = 0.03 + 0.94 * i / 12, q = pt(s), hh = H * (0.72 + 0.28 * Math.sin(Math.PI * i / 12)); outline.push([q.x, q.y - hh]); }
    ctx.save();
    ctx.beginPath(); const a0 = pt(0.03), a1 = pt(0.97); ctx.moveTo(a0.x, a0.y + 3); outline.forEach(([qx, qy]) => ctx.lineTo(qx, qy)); ctx.lineTo(a1.x, a1.y + 3); ctx.closePath();
    ctx.fillStyle = '#17131f'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#6b6a7c'; ctx.stroke();
    ctx.save(); ctx.clip();
    const cx = (a0.x + a1.x) / 2, cy = (a0.y + a1.y) / 2 - H * 0.45;
    const col = unlocked ? '90,255,170' : '255,70,60';
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 40);
    g.addColorStop(0, `rgba(${col},${unlocked ? 0.95 : 0.35})`); g.addColorStop(1, `rgba(${col},0.05)`); ctx.fillStyle = g; ctx.fillRect(cx - 50, cy - 60, 100, 120);
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(${col},.7)`; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, 6 + ((t * 18 * (unlocked ? 1 : .3) + i * 9) % 26), 10 + ((t * 24 + i * 12) % 34), 0.4, 0, TAU); ctx.stroke(); }
    ctx.restore();
    if (!unlocked) { ctx.fillStyle = '#ff5a4a'; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(t * 3); ctx.font = '700 15px serif'; ctx.textAlign = 'center'; ctx.fillText('ᛉ', cx, cy + 4); }
    ctx.restore();
    lights.push({ x: x + .5, y: y + .5, r: unlocked ? 4 : 2.4, a: 0.9, color: unlocked ? '90,255,170' : '255,70,60', flicker: unlocked ? 0.12 : 0.05, phase: 3, lift: 24 });
  }

  _dsa(ctx, world, v, t) {
    const d = world.dungeon;
    const diamond = (x, y, fill, inset = 0) => {
      const s = toScreen(x, y); ctx.fillStyle = fill; ctx.beginPath();
      ctx.moveTo(s.x, s.y + inset * .5); ctx.lineTo(s.x + TW / 2 - inset, s.y + TH / 2); ctx.lineTo(s.x, s.y + TH - inset * .5); ctx.lineTo(s.x - TW / 2 + inset, s.y + TH / 2); ctx.closePath(); ctx.fill();
    };
    ctx.save();
    if (v.showCosts) {
      ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let y = 0; y < d.rows; y++) for (let x = 0; x < d.cols; x++) {
        const c = d.terrain(x, y); if (!c.walk) continue;
        const s = toScreen(x + .5, y + .5), cost = c.hazard === 'lava' ? '∞' : c.cost;
        if (cost === 1 && !v.showAllCosts) continue;
        ctx.fillStyle = cost === '∞' ? 'rgba(255,80,60,.9)' : cost === 3 ? 'rgba(90,200,255,.95)' : cost === 2 ? 'rgba(255,210,90,.95)' : 'rgba(255,255,255,.4)';
        ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3; ctx.strokeText(String(cost), s.x, s.y); ctx.fillText(String(cost), s.x, s.y);
      }
    }
    for (const k of v.visited) { const [x, y] = k.split(',').map(Number); diamond(x, y, 'rgba(70,140,255,.38)', 4); }
    for (const c of v.frontier) diamond(c.x, c.y, 'rgba(255,214,70,.6)', 5);
    if (v.current) diamond(v.current.x, v.current.y, 'rgba(255,255,255,.75)', 6);
    if (v.dist) {
      ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const k of v.visited) { const [x, y] = k.split(',').map(Number); const dv = v.dist.get?.(k); if (dv === undefined) continue; const s = toScreen(x + .5, y + .5); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(String(dv), s.x, s.y + 8); ctx.fillText(String(dv), s.x, s.y + 8); }
    }
    if (v.path?.length) {
      ctx.strokeStyle = 'rgba(80,255,150,.95)'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.shadowColor = '#4dff9a'; ctx.shadowBlur = 10;
      ctx.beginPath(); v.path.forEach((c, i) => { const s = toScreen(c.x + .5, c.y + .5); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.stroke(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#9dffc4'; for (const c of v.path) { const s = toScreen(c.x + .5, c.y + .5); ctx.beginPath(); ctx.arc(s.x, s.y, 3, 0, TAU); ctx.fill(); }
    }
    if (v.target) { const s = toScreen(v.target.x + .5, v.target.y + .5); ctx.strokeStyle = '#ff5ad1'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(s.x, s.y, 16 + Math.sin(t * 6) * 2, 8, 0, 0, TAU); ctx.stroke(); }
    if (v.enemyPaths) {
      for (const e of world.enemies) {
        if (!e.alive || !e.path?.length) continue;
        ctx.strokeStyle = e.algo === 'dijkstra' ? 'rgba(255,170,60,.9)' : 'rgba(255,90,90,.9)'; ctx.lineWidth = 2.2; ctx.setLineDash([6, 4]);
        ctx.beginPath(); e.path.forEach((c, i) => { const s = toScreen(c.x + .5, c.y + .5); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  _lighting(world, t, th, lights, setCam) {
    const { lctx, canvas, light, dpr } = this;
    const p = world.player;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, light.width, light.height);
    lctx.fillStyle = `rgba(${th.ambient[0]},${th.ambient[1]},${th.ambient[2]},${th.dark})`; lctx.fillRect(0, 0, light.width, light.height);
    setCam(lctx);
    lctx.globalCompositeOperation = 'destination-out';
    const pool = (x, y, rTiles, a, lift = 0, flick = 0, phase = 0) => {
      const c = toScreen(x, y), f = 1 + flick * (Math.sin(t * 11 + phase) * 0.6 + Math.sin(t * 17 + phase * 1.7) * 0.4);
      const R = rTiles * f * TW * 0.707;
      lctx.save(); lctx.translate(c.x, c.y - lift); lctx.scale(1, 0.62);
      const g = lctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g; lctx.beginPath(); lctx.arc(0, 0, R, 0, TAU); lctx.fill(); lctx.restore();
    };
    pool(p.x, p.y, th.lantern, 1, 18, 0.04, 1);
    for (const l of lights) pool(l.x, l.y, l.r, l.a, l.lift || 0, l.flicker || 0, l.phase || 0);
    lctx.globalCompositeOperation = 'source-over';
    const ctx = this.ctx;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(light, 0, 0); ctx.restore();

    // coloured glow (additive) on top of the lit areas
    setCam(ctx); ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const glowAt = (x, y, rTiles, col, a, lift, flick, phase) => {
      const c = toScreen(x, y), f = 1 + flick * Math.sin(t * 11 + phase), R = rTiles * f * TW * 0.707;
      ctx.save(); ctx.translate(c.x, c.y - lift); ctx.scale(1, 0.62);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); ctx.restore();
    };
    glowAt(p.x, p.y, th.lantern * 0.9, th.torch.join(','), 0.10, 18, 0.05, 1);
    for (const l of lights) glowAt(l.x, l.y, l.r * 0.9, l.color, 0.16 * l.a, l.lift || 0, l.flicker || 0, l.phase || 0);
    ctx.restore();
  }
}

function itemColor(id) { return ITEM_COLORS[id] || '#ffffff'; }
import { ITEMS } from '../config.js';
const ITEM_COLORS = Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [k, v.color]));
function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; }
