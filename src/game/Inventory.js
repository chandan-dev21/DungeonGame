/**
 * Inventory — a HashMap (JavaScript Map) from item id -> quantity.
 * Direct port of the Java Inventory class (HashMap<String,Integer>).
 */
export class Inventory {
  constructor(entries = []) {
    this.items = new Map();                    // HashMap<String, Integer>
    for (const [id, n] of entries) if (n > 0) this.items.set(id, n);
  }
  add(id, n = 1) { this.items.set(id, (this.items.get(id) || 0) + n); }
  qty(id) { return this.items.get(id) || 0; }
  has(id) { return this.qty(id) > 0; }
  /** Consume one unit; returns false if none available. */
  use(id) {
    const q = this.qty(id);
    if (q <= 0) return false;
    if (q === 1) this.items.delete(id); else this.items.set(id, q - 1);
    return true;
  }
  remove(id) { this.items.delete(id); }
  entries() { return [...this.items.entries()]; }
  clone() { return new Inventory(this.entries()); }
}
