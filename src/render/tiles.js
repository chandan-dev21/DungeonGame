/**
 * Pre-rendered isometric tile sprites for a level theme.
 * Textures are drawn in "unit space" and projected onto the diamond with a canvas transform,
 * so cobbles and bricks get true perspective foreshortening.
 */
import { TW, TH, WALL_H, THEMES } from '../config.js';
import { rng } from '../core/iso.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  r = Math.min(255, Math.max(0, r * k)); g = Math.min(255, Math.max(0, g * k)); b = Math.min(255, Math.max(0, b * k));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};

function diamondPath(ctx, ox = 0, oy = 0) {
  ctx.beginPath(); ctx.moveTo(ox + TW / 2, oy); ctx.lineTo(ox + TW, oy + TH / 2); ctx.lineTo(ox + TW / 2, oy + TH); ctx.lineTo(ox, oy + TH / 2); ctx.closePath();
}

/** Cobblestone pattern in unit space, projected onto the floor diamond. */
function cobbles(ctx, base, line, seed, oy = 0, n = 4) {
  const R = rng(seed);
  ctx.save(); diamondPath(ctx, 0, oy); ctx.clip();
  ctx.fillStyle = base; ctx.fillRect(0, oy, TW, TH);
  ctx.transform(TW / 2, TH / 2, -TW / 2, TH / 2, TW / 2, oy);
  // jittered lattice -> irregular stones
  const pts = [];
  for (let j = 0; j <= n; j++) { pts.push([]); for (let i = 0; i <= n; i++) {
    const edge = i === 0 || j === 0 || i === n || j === n;
    pts[j].push([i / n + (edge ? 0 : (R() - .5) * 0.5 / n * 1.6), j / n + (edge ? 0 : (R() - .5) * 0.5 / n * 1.6)]);
  } }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]];
    const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
    ctx.beginPath(); q.forEach(([x, y], k) => { const px = cx + (x - cx) * 0.9, py = cy + (y - cy) * 0.9; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath();
    ctx.fillStyle = shade(base.startsWith('#') ? base : '#666666', 0.85 + R() * 0.32); ctx.fill();
    ctx.lineWidth = 0.035; ctx.strokeStyle = line; ctx.stroke();
    ctx.lineWidth = 0.02; ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.moveTo(q[0][0] + .02, q[0][1] + .03); ctx.lineTo(q[1][0] - .02, q[1][1] + .03); ctx.stroke();
  }
  // grime
  for (let i = 0; i < 4; i++) { ctx.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.08})`; ctx.beginPath(); ctx.arc(R(), R(), 0.08 + R() * 0.14, 0, 7); ctx.fill(); }
  ctx.restore();
}

function brickFace(ctx, side, base, line, seed) {
  const R = rng(seed);
  const P = side === 'L'
    ? (s, t) => [s * TW / 2, TH / 2 + s * TH / 2 + t * WALL_H]
    : (s, t) => [TW / 2 + s * TW / 2, TH - s * TH / 2 + t * WALL_H];
  const rows = 5, cols = 2;
  const k = side === 'L' ? 0.78 : 0.56;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 0.5 / cols;
    for (let c = -1; c <= cols; c++) {
      const s0 = Math.max(0, c / cols + off), s1 = Math.min(1, (c + 1) / cols + off);
      if (s1 <= s0) continue;
      const t0 = r / rows, t1 = (r + 1) / rows;
      const q = [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)];
      ctx.beginPath(); q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
      ctx.fillStyle = shade(base, k * (0.82 + R() * 0.34)); ctx.fill();
      ctx.strokeStyle = line; ctx.lineWidth = 1.1; ctx.stroke();
    }
  }
  // vertical gradient: darker toward the bottom
  const g = ctx.createLinearGradient(0, 0, 0, TH + WALL_H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.38)');
  ctx.fillStyle = g;
  const a = P(0, 0), b = P(1, 0), c = P(1, 1), d = P(0, 1);
  ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); ctx.fill();
}

export class TileAtlas {
  constructor(themeKey) {
    const th = THEMES[themeKey];
    this.theme = th;
    this.floor = [0, 1, 2, 3].map(i => this._tile(c => cobbles(c, th.floor[i & 1], th.floorLine, 100 + i * 17)));
    this.rubble = [0, 1].map(i => this._tile(c => {
      cobbles(c, th.floor[1], th.floorLine, 300 + i);
      const R = rng(500 + i);
      for (let k = 0; k < 9; k++) {
        const x = 12 + R() * (TW - 24), y = 8 + R() * (TH - 14), r = 2 + R() * 3.2;
        c.fillStyle = shade('#7a7468', 0.7 + R() * 0.5); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 0.8;
        c.beginPath(); c.ellipse(x, y, r * 1.5, r, 0, 0, 7); c.fill(); c.stroke();
      }
    }));
    this.water = this._tile(c => {
      diamondPath(c); c.clip();
      const g = c.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, '#1f7d95'); g.addColorStop(1, '#0d3e57'); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
    });
    this.lava = [0, 1, 2].map(i => this._tile(c => {
      diamondPath(c); c.clip();
      const g = c.createRadialGradient(TW / 2, TH / 2, 2, TW / 2, TH / 2, TW / 2); g.addColorStop(0, '#ffb23a'); g.addColorStop(0.6, '#ff5a1a'); g.addColorStop(1, '#a31c06');
      c.fillStyle = g; c.fillRect(0, 0, TW, TH);
      const R = rng(700 + i); c.fillStyle = 'rgba(40,8,2,.55)';
      for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(8 + R() * (TW - 16), 6 + R() * (TH - 12), 3 + R() * 7, 1.5 + R() * 3, R() * 3, 0, 7); c.fill(); }
    }));
    this.void = this._tile(c => {
      diamondPath(c); c.clip();
      const g = c.createRadialGradient(TW / 2, TH / 2, 1, TW / 2, TH / 2, TW / 2); g.addColorStop(0, '#000'); g.addColorStop(1, '#1b0f3a'); c.fillStyle = g; c.fillRect(0, 0, TW, TH);
    });
    const wallSprite = (crack) => {
      const c = mk(TW, TH + WALL_H), x = c.getContext('2d');
      // faces first, then top
      x.save(); x.beginPath(); x.moveTo(0, TH / 2); x.lineTo(TW / 2, TH); x.lineTo(TW / 2, TH + WALL_H); x.lineTo(0, TH / 2 + WALL_H); x.closePath(); x.clip();
      brickFace(x, 'L', th.wall, th.wallLine, 11); x.restore();
      x.save(); x.beginPath(); x.moveTo(TW / 2, TH); x.lineTo(TW, TH / 2); x.lineTo(TW, TH / 2 + WALL_H); x.lineTo(TW / 2, TH + WALL_H); x.closePath(); x.clip();
      brickFace(x, 'R', th.wall, th.wallLine, 12); x.restore();
      cobbles(x, th.wallTop, th.wallLine, 77, 0, 3);
      x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1; diamondPath(x, 0, 0); x.stroke();
      if (crack) {
        x.strokeStyle = 'rgba(255,200,120,.9)'; x.lineWidth = 1.6; x.lineCap = 'round';
        for (const [ox, oy, pts] of [[TW * .25, TH + 6, [[0, 0], [5, 7], [2, 14], [8, 22], [5, 30]]], [TW * .75, TH + 4, [[0, 0], [-4, 9], [-1, 16], [-7, 26]]]]) {
          x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(ox + a, oy + b) : x.moveTo(ox + a, oy + b)); x.stroke();
        }
      }
      return c;
    };
    this.wall = wallSprite(false); this.cracked = wallSprite(true);
  }
  _tile(fn) { const c = mk(TW, TH), x = c.getContext('2d'); fn(x); return c; }
}
