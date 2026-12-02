/**
 * PriorityQueue — binary MIN-heap stored in an array.
 *  - push / pop are O(log n), peek is O(1).
 *  - Used by Dijkstra (lowest accumulated movement cost first)
 *    and by the enemy scheduler (strongest attacker acts first, as in the Java Enemy.compareTo).
 * Original Java: PriorityQueue<int[]> with Comparator.comparingInt(node -> node[2]).
 */
export class PriorityQueue {
  /** @param {(a:any,b:any)=>number} compare  negative if a should come out before b */
  constructor(compare = (a, b) => a - b) {
    this.heap = [];
    this.compare = compare;
  }
  push(value) {
    const h = this.heap;
    h.push(value);
    let i = h.length - 1;
    while (i > 0) {                       // sift up
      const parent = (i - 1) >> 1;
      if (this.compare(h[i], h[parent]) >= 0) break;
      [h[i], h[parent]] = [h[parent], h[i]];
      i = parent;
    }
    return this;
  }
  pop() {
    const h = this.heap;
    if (h.length === 0) return undefined;
    const top = h[0];
    const last = h.pop();
    if (h.length > 0) {
      h[0] = last;
      let i = 0;
      for (;;) {                          // sift down
        const l = 2 * i + 1, r = l + 1;
        let smallest = i;
        if (l < h.length && this.compare(h[l], h[smallest]) < 0) smallest = l;
        if (r < h.length && this.compare(h[r], h[smallest]) < 0) smallest = r;
        if (smallest === i) break;
        [h[i], h[smallest]] = [h[smallest], h[i]];
        i = smallest;
      }
    }
    return top;
  }
  peek() { return this.heap[0]; }
  isEmpty() { return this.heap.length === 0; }
  get size() { return this.heap.length; }
  /** Sorted preview of the next items (for the debug panel). Does not modify the heap. */
  snapshot(limit = 8) {
    return [...this.heap].sort(this.compare).slice(0, limit);
  }
}
