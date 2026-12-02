/** Particles, floating damage numbers, rings and screen shake. Pure data; Renderer draws it. */
export class FX {
  constructor() { this.particles = []; this.texts = []; this.rings = []; this.shakeAmt = 0; this.flash = 0; this.flashColor = '#fff'; }
  spark(x, y, color = '#ffd27a', n = 8, speed = 2.5, z = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random());
      this.particles.push({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 1 + Math.random() * 2.2, life: 0.45 + Math.random() * 0.4, max: 0.85, color, size: 2 + Math.random() * 2 });
    }
  }
  ember(x, y, color = '#ff8a2a') {
    this.particles.push({ x, y, z: 0.1, vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3, vz: 0.6 + Math.random() * 0.8, life: 1 + Math.random(), max: 2, color, size: 1.5 + Math.random() * 1.5, grav: -0.2 });
  }
  text(x, y, str, color = '#fff', size = 16) { this.texts.push({ x, y, z: 1.1, str, color, size, life: 0.9, max: 0.9 }); }
  ring(x, y, radius, color = '#ff3b30', life = 0.9, fill = false) { this.rings.push({ x, y, radius, color, life, max: life, fill }); }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  flashScreen(color = '#fff', a = 0.5) { this.flash = a; this.flashColor = color; }
  update(dt) {
    for (const p of this.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= (p.grav ?? 6) * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= .6; p.vy *= .6; }
    }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const t of this.texts) { t.life -= dt; t.z += dt * 0.9; }
    this.texts = this.texts.filter(t => t.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter(r => r.life > 0);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 22);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
  }
}
