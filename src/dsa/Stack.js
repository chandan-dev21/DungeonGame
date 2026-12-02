/**
 * Stack (LIFO) — used for:
 *   1. Player movement history  -> Undo (Z key).  Last tile entered is the first one undone.
 *   2. Depth-First Search       -> the "frontier" of DFS is a stack.
 *
 * Original Java:  java.util.Stack<int[]> movementHistory  /  Stack<int[]> in findPathDFS.
 * An optional capacity keeps memory bounded: when full, the OLDEST entry (bottom) is dropped.
 */
export class Stack {
  constructor(capacity = Infinity) {
    this.items = [];
    this.capacity = capacity;
  }
  push(value) {
    this.items.push(value);
    if (this.items.length > this.capacity) this.items.shift(); // drop bottom (oldest)
    return this;
  }
  pop() { return this.items.pop(); }                       // O(1), LIFO
  peek() { return this.items[this.items.length - 1]; }
  isEmpty() { return this.items.length === 0; }
  get size() { return this.items.length; }
  clear() { this.items.length = 0; }
  /** Top-first snapshot (for the DSA debug panel). */
  snapshot(limit = 8) { return this.items.slice(-limit).reverse(); }
}
