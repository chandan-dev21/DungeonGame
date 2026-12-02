/**
 * Queue (FIFO) — used by Breadth-First Search.
 * Implemented with an array + moving head index so dequeue is amortised O(1)
 * (Array.shift() would be O(n)).  Original Java: Queue<int[]> queue = new LinkedList<>().
 */
export class Queue {
  constructor() {
    this.items = [];
    this.head = 0;
  }
  enqueue(value) { this.items.push(value); return this; }
  dequeue() {
    if (this.isEmpty()) return undefined;
    const value = this.items[this.head];
    this.items[this.head] = undefined;   // let GC reclaim
    this.head++;
    // Compact occasionally so the array does not grow forever.
    if (this.head > 64 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return value;
  }
  peek() { return this.items[this.head]; }
  isEmpty() { return this.head >= this.items.length; }
  get size() { return this.items.length - this.head; }
  /** Front-first snapshot (for the DSA debug panel). */
  snapshot(limit = 8) { return this.items.slice(this.head, this.head + limit); }
}
