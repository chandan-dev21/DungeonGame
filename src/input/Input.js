/**
 * Keyboard, mouse and touch input.
 *  - held keys give continuous movement
 *  - one-shot actions (interact, potion, undo) are queued and consumed by the game loop
 *  - UI-level actions (inventory, pause, DSA panel) are forwarded through `onAction`
 */
export class Input {
  constructor(canvas, onAction, onClick) {
    this.keys = new Set(); this.pending = new Set(); this.touchMove = { x: 0, y: 0 }; this.touchAttack = false;
    this.onAction = onAction; this.onClick = onClick; this.enabled = true;
    const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '') && e.target.type !== 'range' && e.target.type !== 'checkbox';
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      const c = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(c);
      if (c === 'KeyE') this.pending.add('interact');
      else if (c === 'KeyH') this.pending.add('potion');
      else if (c === 'KeyZ') this.pending.add('undo');
      else if (c === 'Space') this.pending.add('attack');
      else if (c === 'KeyI') this.onAction('inventory');
      else if (c === 'Escape' || c === 'KeyP') this.onAction('pause');
      else if (c === 'Tab' || c === 'KeyB') this.onAction('dsa');
      else if (c === 'KeyM') this.onAction('mute');
      else if (c === 'Enter') this.onAction('enter');
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.touchMove = { x: 0, y: 0 }; this.touchAttack = false; });
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.pointerType === 'touch' && e.target !== canvas) return;
      const r = canvas.getBoundingClientRect();
      this.onClick(e.clientX - r.left, e.clientY - r.top, e.button, e.shiftKey);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** Screen-space movement vector, each axis -1..1. */
  move() {
    const k = this.keys; let x = 0, y = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    x += this.touchMove.x; y += this.touchMove.y;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    return { x, y };
  }
  /** Snapshot for one game frame; clears the queued one-shot actions. */
  frame() {
    const p = this.pending;
    const f = { move: this.move(), attack: p.has('attack') || this.keys.has('Space') || this.touchAttack, interact: p.has('interact'), potion: p.has('potion'), undo: p.has('undo') };
    p.clear();
    return f;
  }
  press(name) { this.pending.add(name); }
  clear() { this.keys.clear(); this.pending.clear(); this.touchMove = { x: 0, y: 0 }; this.touchAttack = false; }
}
