/**
 * Procedural sprites — every character, enemy and item is drawn with canvas paths,
 * so the game ships with ZERO external image files (no broken asset links possible).
 * All functions draw with the origin at the character's FEET.
 */
import { ITEMS } from '../config.js';

const TAU = Math.PI * 2;

function shadow(ctx, rx = 13, ry = 6, a = 0.38) {
  ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
}
function ellipse(ctx, x, y, rx, ry, fill, stroke) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function poly(ctx, pts, fill, stroke) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function glow(ctx, x, y, r, color, a = 0.6) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

// ------------------------------------------------------------------ items
export function drawItemIcon(ctx, id, cx, cy, s = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  switch (id) {
    case 'potion': {
      poly(ctx, [[-3, -12], [3, -12], [3, -6], [10, 6], [10, 10], [-10, 10], [-10, 6], [-3, -6]], 'rgba(200,220,255,.25)', '#cfe3ff');
      poly(ctx, [[-8.6, 3], [8.6, 3], [9.4, 8.5], [-9.4, 8.5]], '#ff3b57');
      ellipse(ctx, 0, 3, 8.6, 2, '#ff7488');
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(-3.5, -15, 7, 4);
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-6, 4, 2, 4);
      break;
    }
    case 'silver_key': case 'dungeon_key': {
      const c = id === 'silver_key' ? ['#dfe7f5', '#8794ad'] : ['#ffe27a', '#c48a1c'];
      ctx.strokeStyle = c[1]; ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.arc(-6, -4, 6, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(-6, -4, 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.fillRect(-1, -6, 15, 4); ctx.strokeRect(-1, -6, 15, 4);
      ctx.fillRect(8, -2, 3, 6); ctx.fillRect(12, -2, 3, 4); ctx.strokeRect(8, -2, 3, 6);
      break;
    }
    case 'iron_sword': case 'knight_blade': case 'flame_sword': {
      const col = { iron_sword: ['#e3e9f3', '#7f8ba0'], knight_blade: ['#bfe3ff', '#5d8fc4'], flame_sword: ['#ffd27a', '#e5541a'] }[id];
      ctx.rotate(-Math.PI / 4);
      if (id === 'flame_sword') glow(ctx, 0, -2, 18, 'rgba(255,120,30,A)', 0.5);
      poly(ctx, [[-2.6, 8], [2.6, 8], [2.6, -14], [0, -19], [-2.6, -14]], col[0], col[1]);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -14); ctx.stroke();
      ctx.fillStyle = '#6a4a28'; ctx.fillRect(-7, 8, 14, 3.4); ctx.fillStyle = '#4a3320'; ctx.fillRect(-2, 11, 4, 7);
      ellipse(ctx, 0, 19, 2.6, 2.6, '#c9a24a');
      break;
    }
    case 'wooden_shield': case 'knight_shield': {
      const col = id === 'wooden_shield' ? ['#a8733f', '#5b3a1a'] : ['#9fbde0', '#44668f'];
      poly(ctx, [[-10, -11], [10, -11], [10, 2], [0, 14], [-10, 2]], col[0], col[1]);
      ctx.strokeStyle = col[1]; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 14); ctx.moveTo(-10, -2); ctx.lineTo(10, -2); ctx.stroke();
      ellipse(ctx, 0, -2, 3.4, 3.4, '#ffd24a', col[1]);
      break;
    }
    case 'heart_crystal': {
      glow(ctx, 0, 0, 18, 'rgba(255,107,214,A)', 0.55);
      poly(ctx, [[0, -13], [9, -4], [9, 5], [0, 13], [-9, 5], [-9, -4]], '#ff6bd6', '#ffd0f4');
      poly(ctx, [[0, -13], [9, -4], [0, 0], [-9, -4]], 'rgba(255,255,255,.55)');
      poly(ctx, [[0, 0], [9, 5], [0, 13]], 'rgba(120,0,100,.35)');
      break;
    }
    case 'gold': {
      for (const [x, y] of [[-5, 4], [5, 5], [0, 0]]) { ellipse(ctx, x, y + 3, 7, 3.2, '#a8741a'); ellipse(ctx, x, y, 7, 3.2, '#ffd24a', '#b88418'); }
      ellipse(ctx, 0, -6, 7, 3.2, '#ffe680', '#b88418'); ctx.fillStyle = '#d9a21e'; ctx.fillRect(-1, -8, 2, 4);
      break;
    }
    case 'ruby': {
      glow(ctx, 0, 0, 16, 'rgba(255,47,91,A)', 0.55);
      poly(ctx, [[-9, -3], [-4, -10], [4, -10], [9, -3], [0, 12]], '#e8184a', '#ffb3c4');
      poly(ctx, [[-9, -3], [-4, -10], [0, -3]], 'rgba(255,255,255,.5)'); poly(ctx, [[0, -3], [4, -10], [9, -3]], 'rgba(255,150,170,.5)');
      poly(ctx, [[-9, -3], [9, -3], [0, 12]], 'rgba(90,0,20,.35)');
      break;
    }
    case 'chest': drawChest(ctx, 0); break;
    default: ellipse(ctx, 0, 0, 8, 8, '#888');
  }
  ctx.restore();
}

export function drawChest(ctx, open) {
  poly(ctx, [[-14, -2], [14, -2], [14, 10], [-14, 10]], '#7a4a22', '#2c1708');
  ctx.fillStyle = '#c9a24a'; ctx.fillRect(-14, 2, 28, 2.5); ctx.fillRect(-2, -2, 4, 8);
  const lift = open * 12;
  ctx.save(); ctx.translate(0, -2); ctx.transform(1, 0, 0, 1 - open * 0.35, 0, -lift * 0.2);
  if (open > 0.2) { glow(ctx, 0, -4, 20, 'rgba(255,226,122,A)', 0.8); }
  poly(ctx, [[-14, 0], [-12, -9], [12, -9], [14, 0]], '#8a5628', '#2c1708');
  ctx.fillStyle = '#c9a24a'; ctx.fillRect(-14, -3, 28, 2.2); ctx.fillRect(-2, -9, 4, 9);
  ctx.restore();
}

/** Pre-render icons to data URLs for the DOM inventory. */
export function makeIconURLs(size = 56) {
  const urls = {};
  for (const id of Object.keys(ITEMS)) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    drawItemIcon(c.getContext('2d'), id, size / 2, size / 2, size / 36);
    urls[id] = c.toDataURL();
  }
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.translate(size / 2, size / 2 + 4); g.scale(size / 40, size / 40);
  g.fillStyle = '#c0c8d8'; poly(g, [[-2, 10], [2, 10], [2, -14], [0, -18], [-2, -14]], '#a9a39a', '#555'); g.fillStyle = '#6a4a28'; g.fillRect(-6, 10, 12, 3);
  urls.old_blade = c.toDataURL();
  return urls;
}

// ------------------------------------------------------------------ player
export function drawPlayer(ctx, p, t, flip) {
  ctx.save();
  shadow(ctx, 12, 5.5);
  const dead = p.dead, moving = p.moving && !dead;
  const bob = moving ? Math.abs(Math.sin(p.walkT)) * 2.4 : Math.sin(t * 2) * 0.6;
  const leg = moving ? Math.sin(p.walkT) * 4.5 : 0;
  if (dead) { const k = Math.min(1, p.deadT * 3); ctx.rotate(k * 1.45 * flip); ctx.globalAlpha = Math.max(0.35, 1 - Math.max(0, p.deadT - 0.6)); }
  else if (p.iframes > 0 && Math.floor(p.iframes * 18) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.scale(flip, 1);
  ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // boots
  ctx.fillStyle = '#2a1d17'; ctx.fillRect(-6 + leg * 0.3, -6, 5, 6); ctx.fillRect(1 - leg * 0.3, -6, 5, 6);
  ctx.translate(0, -bob);
  // cloak
  const g = ctx.createLinearGradient(0, -34, 0, -6); g.addColorStop(0, '#4f7a8a'); g.addColorStop(1, '#233845');
  ctx.fillStyle = g; ctx.strokeStyle = '#0f1c24';
  ctx.beginPath(); ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-13, -14, -10 - leg * 0.2, -5); ctx.lineTo(10 + leg * 0.2, -5); ctx.quadraticCurveTo(13, -14, 8, -28); ctx.closePath(); ctx.fill(); ctx.stroke();
  // tunic + belt
  ctx.fillStyle = '#8b5a2b'; ctx.fillRect(-7, -17, 14, 3);
  ctx.fillStyle = '#d6b25e'; ctx.fillRect(-1.5, -17.5, 3, 4);
  // hood & face
  ellipse(ctx, 0, -33, 8.5, 9, '#2f4856', '#0f1c24');
  ellipse(ctx, 1.5, -32, 5, 5.4, '#0b1116');
  ctx.fillStyle = '#bff6ff'; ctx.fillRect(2.4, -33.5, 1.8, 2.2); ctx.fillRect(-0.6, -33.5, 1.8, 2.2);
  // sword
  let ang = -0.55;
  if (p.attackT >= 0) { const k = Math.min(1, p.attackT / 0.28); ang = -1.9 + k * 3.4; }
  ctx.save(); ctx.translate(7, -19); ctx.rotate(ang + (p.attackT >= 0 ? 0 : (moving ? Math.sin(p.walkT) * 0.12 : 0)));
  const wcol = { old_blade: '#b5aea4', iron_sword: '#e3e9f3', knight_blade: '#bfe3ff', flame_sword: '#ffc46a' }[p.weaponId] || '#ddd';
  if (p.weaponId === 'flame_sword') glow(ctx, 0, -14, 20, 'rgba(255,120,30,A)', 0.5);
  poly(ctx, [[-2, 0], [2, 0], [2, -22], [0, -26], [-2, -22]], wcol, '#3b3f48');
  ctx.fillStyle = '#6a4a28'; ctx.fillRect(-5, 0, 10, 3); ctx.fillStyle = '#3a2a18'; ctx.fillRect(-1.5, 3, 3, 6);
  ctx.restore();
  // slash arc
  if (p.attackT >= 0.04 && p.attackT < 0.3) {
    const k = (p.attackT - 0.04) / 0.26;
    ctx.save(); ctx.translate(2, -18); ctx.globalAlpha = (1 - k) * (p.heavy ? 0.95 : 0.65);
    ctx.strokeStyle = p.heavy ? '#ffd27a' : '#ffffff'; ctx.lineWidth = p.heavy ? 5 : 3;
    ctx.beginPath(); ctx.arc(0, 0, 25 + (p.heavy ? 6 : 0), -1.7, -1.7 + k * 3.3); ctx.stroke(); ctx.restore();
  }
  // armour
  if (p.armorId) { ctx.save(); ctx.translate(-9, -20); ctx.scale(0.55, 0.55); drawItemIcon(ctx, p.armorId, 0, 0, 1); ctx.restore(); }
  ctx.restore();
}

// ------------------------------------------------------------------ enemies
function telegraph(ctx, e, t) {
  if (e.state === 'windup' || e.state === 'cast' || e.state === 'slam') {
    ctx.fillStyle = '#ff3b30'; ctx.font = 'bold 18px Georgia'; ctx.textAlign = 'center';
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30); ctx.fillText('!', 0, -(e.def.size * 40 + 12)); ctx.globalAlpha = 1;
  }
}

export function drawEnemy(ctx, e, t, flip) {
  ctx.save();
  const s = e.def.size;
  if (e.deadT >= 0) { ctx.globalAlpha = Math.max(0, 1 - e.deadT / 1.4); }
  shadow(ctx, 12 * s, 5.5 * s);
  ctx.scale(s * flip, s);
  const moving = e.moving && e.deadT < 0;
  const bob = moving ? Math.abs(Math.sin(e.walkT)) * 2 : Math.sin(t * 2 + e.seed) * 0.8;
  const leg = moving ? Math.sin(e.walkT) * 4 : 0;
  const lean = e.state === 'windup' ? -0.18 : e.state === 'recover' ? 0.12 : 0;
  if (e.deadT >= 0) { const k = Math.min(1, e.deadT * 2.5); ctx.rotate(k * 1.5); ctx.scale(1, 1 - k * 0.4); }
  ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.translate(0, -bob); ctx.rotate(lean);
  ({ goblin: goblin, skeleton: skeleton, guard: guard, fire: fire, boss: boss }[e.type])(ctx, e, t, leg);
  if (e.flashT > 0) { ctx.globalAlpha = 0.7; ellipse(ctx, 0, -18, 14, 20, '#ffffff'); ctx.globalAlpha = 1; }
  ctx.restore();
  if (e.deadT < 0) {
    ctx.save(); telegraph(ctx, e, t);
    if (e.warden && e.type !== 'boss') { ctx.translate(0, -(s * 40 + 8)); ctx.fillStyle = '#ffd24a'; poly(ctx, [[-6, 0], [-6, -6], [-3, -3], [0, -8], [3, -3], [6, -6], [6, 0]], '#ffd24a', '#6b4a05'); }
    ctx.restore();
  }
}

function goblin(ctx, e, t, leg) {
  ctx.fillStyle = '#3d2b1a'; ctx.fillRect(-5 + leg * .3, -5, 4, 5); ctx.fillRect(1 - leg * .3, -5, 4, 5);
  ellipse(ctx, 0, -14, 8.5, 10, '#5e9a3a', '#1c3310');
  poly(ctx, [[-8, -9], [8, -9], [6, -4], [-6, -4]], '#6a4a28');
  ellipse(ctx, 0, -27, 7.5, 7, '#76b84a', '#1c3310');
  poly(ctx, [[-6, -28], [-15, -33], [-7, -24]], '#76b84a', '#1c3310'); poly(ctx, [[6, -28], [15, -33], [7, -24]], '#76b84a', '#1c3310');
  ctx.fillStyle = '#ff3b30'; ctx.fillRect(-4, -29, 2.6, 2.6); ctx.fillRect(1.6, -29, 2.6, 2.6);
  ctx.fillStyle = '#f4f0e0'; ctx.fillRect(-2.5, -24, 1.6, 2.4); ctx.fillRect(1, -24, 1.6, 2.4);
  const sw = e.state === 'windup' ? -2.2 : e.state === 'recover' ? 0.8 : -0.6 + Math.sin(t * 3) * 0.08;
  ctx.save(); ctx.translate(8, -15); ctx.rotate(sw); poly(ctx, [[-1.5, 0], [1.5, 0], [1.5, -12], [0, -15], [-1.5, -12]], '#c9ccd2', '#44474f'); ctx.fillStyle = '#4a2f18'; ctx.fillRect(-3, 0, 6, 2); ctx.restore();
}

function skeleton(ctx, e, t, leg) {
  ctx.strokeStyle = '#e9e3d2'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(-3 + leg * .4, 0); ctx.moveTo(3, -5); ctx.lineTo(3 - leg * .4, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(-3, -5); ctx.moveTo(3, -12); ctx.lineTo(3, -5); ctx.stroke();
  ctx.strokeStyle = '#cfc8b4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -26); ctx.stroke();
  ctx.lineWidth = 1.8; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, -16 - i * 3.4, 6.5 - i * .6, 2.2, 0, 0, TAU); ctx.stroke(); }
  ellipse(ctx, 0, -31, 6.8, 6.6, '#f1ecdc', '#6a6556');
  ctx.fillStyle = '#10100c'; ctx.fillRect(-4.6, -33, 3.6, 4); ctx.fillRect(1.0, -33, 3.6, 4);
  ctx.fillStyle = '#5ff0ff'; ctx.fillRect(-3.2, -31.5, 1.4, 1.4); ctx.fillRect(2.4, -31.5, 1.4, 1.4);
  ctx.fillStyle = '#10100c'; ctx.fillRect(-2.5, -27, 5, 1.4);
  const sw = e.state === 'windup' ? -2.4 : e.state === 'recover' ? 0.9 : -0.5;
  ctx.save(); ctx.translate(8, -20); ctx.rotate(sw); poly(ctx, [[-1.6, 0], [1.6, 0], [1.6, -17], [0, -20], [-1.6, -17]], '#9ca09a', '#3a3d3a'); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-4, 0, 8, 2); ctx.restore();
  ctx.strokeStyle = '#e9e3d2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-5, -22); ctx.lineTo(-9, -14); ctx.stroke();
}

function guard(ctx, e, t, leg) {
  ctx.fillStyle = '#2a2d36'; ctx.fillRect(-6 + leg * .3, -7, 5, 7); ctx.fillRect(1 - leg * .3, -7, 5, 7);
  const g = ctx.createLinearGradient(-10, 0, 10, 0); g.addColorStop(0, '#7b8798'); g.addColorStop(1, '#3d4552');
  ctx.fillStyle = g; ctx.strokeStyle = '#161a22'; ctx.beginPath(); ctx.roundRect(-10, -26, 20, 21, 3); ctx.fill(); ctx.stroke();
  ellipse(ctx, -11, -24, 5, 5, '#8c98aa', '#161a22'); ellipse(ctx, 11, -24, 5, 5, '#8c98aa', '#161a22');
  ctx.fillStyle = '#c6a14a'; ctx.fillRect(-9, -13, 18, 2.6);
  ellipse(ctx, 0, -32, 7.5, 7.5, '#59647a', '#161a22');
  poly(ctx, [[-7, -35], [-12, -44], [-4, -37]], '#d8d2c2', '#555'); poly(ctx, [[7, -35], [12, -44], [4, -37]], '#d8d2c2', '#555');
  ctx.fillStyle = '#0a0a0e'; ctx.fillRect(-5, -33, 10, 2.6); ctx.fillStyle = '#ff3b30'; ctx.fillRect(-3.4, -32.7, 2, 2); ctx.fillRect(1.4, -32.7, 2, 2);
  ctx.save(); ctx.translate(-12, -17); poly(ctx, [[-6, -8], [6, -8], [6, 3], [0, 10], [-6, 3]], '#4d5668', '#161a22'); ellipse(ctx, 0, -1, 2.6, 2.6, '#c6a14a'); ctx.restore();
  const sw = e.state === 'windup' ? -2.6 : e.state === 'recover' ? 1.0 : -0.4;
  ctx.save(); ctx.translate(10, -20); ctx.rotate(sw); poly(ctx, [[-2.4, 0], [2.4, 0], [2.4, -22], [0, -27], [-2.4, -22]], '#c9d0dc', '#3b3f48'); ctx.fillStyle = '#6a4a28'; ctx.fillRect(-5, 0, 10, 3); ctx.restore();
}

function fire(ctx, e, t, leg) {
  glow(ctx, 0, -18, 34, 'rgba(255,110,20,A)', 0.55);
  const g = ctx.createRadialGradient(-2, -22, 2, 0, -18, 18); g.addColorStop(0, '#ffe27a'); g.addColorStop(0.5, '#ff8a2a'); g.addColorStop(1, '#c0300e');
  ctx.fillStyle = '#8a2208'; ctx.fillRect(-9 + leg * .3, -6, 6, 7); ctx.fillRect(3 - leg * .3, -6, 6, 7);
  ellipse(ctx, 0, -19, 14, 16, g, '#4a0f04');
  ctx.fillStyle = 'rgba(60,10,0,.65)'; for (const [x, y, r] of [[-6, -14, 3], [5, -24, 3.6], [6, -11, 2.4], [-5, -26, 2.2]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  poly(ctx, [[-8, -31], [-12, -41], [-3, -33]], '#ffd27a', '#7a2208'); poly(ctx, [[8, -31], [12, -41], [3, -33]], '#ffd27a', '#7a2208');
  ctx.fillStyle = '#fff6b0'; ctx.fillRect(-6, -24, 4, 3.4); ctx.fillRect(2, -24, 4, 3.4);
  ctx.fillStyle = '#3a0a02'; ctx.fillRect(-4, -15, 8, 2);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) { const a = t * 3 + i * 1.7 + e.seed; const x = Math.sin(a) * 10, y = -34 - ((t * 20 + i * 9) % 14); ctx.fillStyle = `rgba(255,${120 + i * 25},40,${0.55 - (((t * 20 + i * 9) % 14) / 28)})`; ctx.beginPath(); ctx.arc(x, y, 3 - (((t * 20 + i * 9) % 14) / 8), 0, TAU); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
}

function boss(ctx, e, t, leg) {
  const slam = e.state === 'slam' ? Math.min(1, e.stateT / 0.9) : 0;
  glow(ctx, 0, -26, 54, 'rgba(160,90,255,A)', 0.45);
  ctx.fillStyle = '#1a1030'; ctx.fillRect(-11 + leg * .3, -9, 8, 10); ctx.fillRect(3 - leg * .3, -9, 8, 10);
  const g = ctx.createLinearGradient(0, -44, 0, -6); g.addColorStop(0, '#4a3478'); g.addColorStop(1, '#171030');
  ctx.fillStyle = g; ctx.strokeStyle = '#08041a'; ctx.beginPath(); ctx.moveTo(-14, -38); ctx.quadraticCurveTo(-20, -20, -13, -7); ctx.lineTo(13, -7); ctx.quadraticCurveTo(20, -20, 14, -38); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(140,255,230,${0.55 + 0.3 * Math.sin(t * 4)})`; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(-3, -28); ctx.lineTo(3, -22); ctx.lineTo(-2, -14); ctx.stroke(); ctx.restore();
  for (const sd of [-1, 1]) {
    poly(ctx, [[sd * 12, -38], [sd * 24, -50], [sd * 17, -34]], '#2a1c4a', '#08041a');
    ctx.save(); ctx.translate(sd * 15, -34); ctx.rotate(sd * (0.3 - slam * 2.4)); ctx.fillStyle = '#2a1c4a'; ctx.fillRect(-4, 0, 8, 22); ellipse(ctx, 0, 24, 6, 6, '#3a2a62', '#08041a'); ctx.restore();
  }
  ellipse(ctx, 0, -46, 10, 9.5, '#34255a', '#08041a');
  for (const sd of [-1, 1]) { ctx.strokeStyle = '#d8d0e8'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(sd * 7, -52); ctx.quadraticCurveTo(sd * 18, -58, sd * 16, -70); ctx.stroke(); }
  ctx.fillStyle = '#7dfff0'; ctx.shadowColor = '#7dfff0'; ctx.shadowBlur = 8; ctx.fillRect(-6, -48, 4, 3.4); ctx.fillRect(2, -48, 4, 3.4); ctx.shadowBlur = 0;
  ctx.fillStyle = '#0a0618'; ctx.fillRect(-5, -41, 10, 2.4);
}

// ------------------------------------------------------------------ props
export function drawBarrel(ctx, hash = 0) {
  shadow(ctx, 14, 6.5, 0.4);
  const g = ctx.createLinearGradient(-11, 0, 11, 0); g.addColorStop(0, '#4a2d15'); g.addColorStop(0.45, '#8a5a2e'); g.addColorStop(1, '#3a2210');
  ctx.fillStyle = g; ctx.strokeStyle = '#1e1107'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-10, -26); ctx.quadraticCurveTo(-14, -14, -10, -2); ctx.ellipse(0, -2, 10, 4.5, 0, Math.PI, 0, true); ctx.quadraticCurveTo(14, -14, 10, -26); ctx.ellipse(0, -26, 10, 4.5, 0, 0, Math.PI, true); ctx.closePath(); ctx.fill(); ctx.stroke();
  ellipse(ctx, 0, -26, 10, 4.5, '#6a4322', '#1e1107');
  ctx.strokeStyle = '#2d3138'; ctx.lineWidth = 2.2;
  for (const y of [-21, -8]) { ctx.beginPath(); ctx.ellipse(0, y, 12.2, 4.2, 0, 0.05, Math.PI - 0.05); ctx.stroke(); }
}
export function drawOrbPedestal(ctx, color, t) {
  shadow(ctx, 13, 6, 0.4);
  poly(ctx, [[-9, 0], [9, 0], [7, -18], [-7, -18]], '#3b3550', '#14101f');
  poly(ctx, [[-10, -18], [10, -18], [8, -22], [-8, -22]], '#524a70', '#14101f');
  glow(ctx, 0, -32, 26, color.replace(')', ',A)').replace('rgb', 'rgba'), 0.5 + 0.2 * Math.sin(t * 2));
  const g = ctx.createRadialGradient(-2, -34, 1, 0, -32, 9); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, color); g.addColorStop(1, 'rgba(0,0,0,.6)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -32, 8.5, 0, TAU); ctx.fill();
}
export const ORB_COLORS = ['rgb(60,255,210)', 'rgb(90,255,90)', 'rgb(255,70,70)', 'rgb(255,150,40)'];
