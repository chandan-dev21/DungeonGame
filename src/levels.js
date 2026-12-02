/**
 * The five dungeon levels.
 * Each map is built with a tiny carving API and turned into an array of strings
 * (one char per tile — exactly like the char[][] map in the original Java GameMap).
 * See config.js for the legend.
 */

function build(w, h, fn) {
  const g = Array.from({ length: h }, () => Array(w).fill('#'));
  const api = {
    set(x, y, ch) { g[y][x] = ch; },
    fill(x1, y1, x2, y2, ch = '.') {
      for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++)
        for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) g[y][x] = ch;
    },
    room(x1, y1, x2, y2, ch = '.') { api.fill(x1, y1, x2, y2, ch); },
    many(ch, pts) { for (const [x, y] of pts) g[y][x] = ch; },
  };
  fn(api);
  return g.map(r => r.join(''));
}

/* ---------- LEVEL 1 — THE FORGOTTEN DUNGEON ---------- */
const L1 = build(24, 16, m => {
  m.room(1, 1, 5, 5);            // start room
  m.room(7, 1, 16, 5);           // goblin hall
  m.set(6, 3, '.');
  m.room(18, 1, 22, 5);          // key vault
  m.set(17, 3, 'D');             // locked gate (Silver Key)
  m.room(1, 7, 8, 13);           // west chamber
  m.fill(3, 6, 3, 6);
  m.room(10, 8, 22, 14);         // warden hall
  m.set(9, 10, '.');
  m.fill(12, 6, 12, 7);
  m.set(23, 12, 'X');            // exit
  m.set(2, 2, 'P');
  m.many('#', [[13, 10], [13, 12], [16, 10], [16, 12]]);
  m.many('o', [[1, 5], [16, 1], [22, 1], [1, 7], [10, 14], [22, 14]]);
  m.many('1', [[11, 2], [14, 4], [6, 10]]);
  m.set(19, 11, 'W');
  m.set(15, 13, '1');
  m.many('T', [[11, 3], [10, 5], [4, 9], [15, 3], [14, 11]]);
  m.set(15, 2, 'h'); m.set(8, 8, 'h'); m.set(21, 9, 'h');
  m.set(2, 12, 'k');
  m.set(7, 12, 's');
  m.set(20, 3, 'K');
  m.many('g', [[22, 3], [18, 1], [22, 5], [5, 12]]);
});

/* ---------- LEVEL 2 — THE SHADOW FORTRESS (weighted terrain, hidden treasure) ---------- */
const L2 = build(26, 18, m => {
  m.room(1, 1, 5, 4);            // start
  m.set(6, 2, '.');
  m.room(7, 1, 18, 9);           // great hall
  m.fill(9, 3, 16, 7, ',');      // rubble field (cost 2)
  m.many('#', [[11, 5], [14, 5], [11, 3], [14, 7]]);
  m.set(3, 5, '.');
  m.room(1, 6, 5, 16);           // west gallery
  m.room(20, 1, 24, 5);          // vault
  m.set(19, 3, 'D');             // gate (Silver Key)
  m.room(7, 11, 20, 16);         // south hall
  m.fill(10, 12, 16, 15, ',');
  m.set(6, 13, '.');
  m.fill(12, 10, 12, 10);
  m.fill(18, 10, 18, 10);
  m.room(22, 12, 24, 16);        // secret chamber
  m.set(21, 14, 'C');            // cracked wall — press E
  m.room(20, 7, 24, 9);          // exit room
  m.set(19, 8, '.');
  m.set(25, 8, 'X');
  m.set(2, 2, 'P');
  m.many('2', [[13, 2], [16, 8], [3, 12]]);
  m.many('1', [[10, 13], [17, 15]]);
  m.set(22, 8, 'W');
  m.many('T', [[10, 2], [17, 4], [3, 9], [13, 12], [18, 14], [8, 6]]);
  m.set(3, 8, 'h'); m.set(8, 15, 'h'); m.set(23, 3, 'h');
  m.set(2, 15, 'k');
  m.set(9, 14, 'w');
  m.set(2, 10, 'a');
  m.set(22, 2, 'K');
  m.set(23, 13, 'r'); m.set(23, 15, 'x');
  m.many('g', [[8, 2], [17, 1], [2, 7], [19, 12], [1, 16]]);
  m.many('o', [[7, 1], [18, 1], [7, 16], [20, 16], [1, 6]]);
});

/* ---------- LEVEL 3 — THE FLOODED CHAMBER (water, special obstacles, new traps) ---------- */
const L3 = build(26, 18, m => {
  m.room(1, 1, 4, 4);            // start
  m.set(5, 2, '.');
  m.room(6, 1, 21, 13, '~');     // flooded hall
  m.room(7, 2, 9, 4);            // NW island
  m.room(18, 2, 20, 4);          // NE island
  m.room(7, 8, 9, 11);           // SW island
  m.room(18, 8, 20, 11);         // SE island
  m.fill(7, 6, 20, 6);           // dry spine
  m.fill(8, 5, 8, 7);
  m.fill(19, 5, 19, 7);
  m.room(12, 2, 15, 4);          // treasure island (only via water)
  m.room(12, 8, 15, 10);         // armour island (one water tile from spine)
  m.set(5, 2, '.'); m.set(6, 2, '.');
  m.set(21, 6, 'D');             // gate (Silver Key)
  m.room(22, 3, 24, 10);         // exit wing
  m.set(25, 9, 'X');
  m.set(2, 5, '.'); m.set(2, 6, '.');
  m.room(1, 7, 4, 15);           // SW vault with Dungeon Key
  m.set(5, 12, '.');             // side door to a reedy passage
  m.fill(5, 14, 20, 14, '~'); m.fill(5, 15, 20, 15, '~');
  m.fill(5, 12, 5, 14, '.');
  m.set(2, 2, 'P');
  m.many('2', [[10, 6], [16, 6], [14, 9]]);
  m.many('1', [[19, 3], [23, 5]]);
  m.set(2, 12, 'W');
  m.set(23, 9, '2');
  m.many('T', [[8, 3], [13, 6], [19, 9], [23, 7], [3, 9], [8, 10]]);
  m.set(13, 3, 'h'); m.set(14, 3, 'k'); m.set(12, 2, 'r');
  m.set(14, 9, 'A');
  m.set(2, 14, 'K'); m.set(4, 8, 'h');
  m.set(23, 4, 'h');
  m.many('g', [[8, 9], [19, 10], [20, 2], [3, 13], [24, 6]]);
  m.set(15, 4, 'x');
  m.many('o', [[1, 15], [4, 15], [22, 3], [24, 3], [1, 1]]);
});

/* ---------- LEVEL 4 — THE LAVA DEPTHS (hazards, fire monsters, flame sword) ---------- */
const L4 = build(28, 18, m => {
  m.room(1, 1, 4, 4);            // start
  m.set(5, 2, '.');
  m.room(6, 1, 26, 16, 'L');     // lava cavern
  m.fill(5, 2, 9, 2);
  m.fill(9, 2, 9, 8);
  m.fill(9, 8, 16, 8);
  m.fill(16, 8, 16, 14);
  m.fill(16, 14, 23, 14);
  m.fill(23, 14, 23, 5);
  m.fill(23, 5, 26, 5);
  m.set(27, 5, 'X');
  m.room(11, 3, 14, 6);          // island A (silver key) — bridged
  m.fill(10, 4, 10, 4);
  m.room(19, 2, 22, 4);          // island B (flame sword) — two lava tiles away
  m.room(12, 10, 15, 13);        // island C (dungeon key) — touches path
  m.room(18, 9, 21, 12);         // island D (chest)
  m.fill(17, 11, 17, 11);
  m.set(23, 10, 'D');            // gate (Silver Key)
  m.fill(6, 12, 8, 15, '.');     // west ledge
  m.fill(8, 14, 8, 14, '.');
  m.fill(9, 14, 9, 14, '.'); m.fill(9, 8, 9, 14);
  m.set(2, 2, 'P');
  m.many('4', [[13, 4], [19, 11], [21, 13]]);
  m.set(23, 7, 'W');
  m.many('3', [[9, 6], [12, 8]]);
  m.many('T', [[9, 5], [16, 11], [20, 14], [23, 12], [14, 8], [7, 13]]);
  m.set(8, 2, 'h'); m.set(16, 13, 'h'); m.set(7, 14, 'h'); m.set(24, 5, 'h');
  m.set(12, 4, 'k');
  m.set(21, 3, 'f');
  m.set(13, 12, 'K');
  m.set(20, 10, 'x'); m.set(19, 9, 'r');
  m.set(7, 12, 'c');
  m.many('g', [[11, 6], [14, 11], [22, 4], [24, 14], [10, 8]]);
  m.many('o', [[1, 1], [4, 4]]);
});

/* ---------- LEVEL 5 — THE FINAL ABYSS (boss fight) ---------- */
const L5 = build(28, 18, m => {
  m.room(1, 1, 4, 4);            // start
  m.set(5, 2, '.');
  m.room(6, 1, 14, 9);           // gauntlet
  m.fill(8, 3, 12, 7, ',');
  m.many('O', [[7, 2], [13, 2], [7, 8], [13, 8]]);
  m.set(2, 5, '.'); m.set(2, 6, '.');
  m.room(1, 7, 4, 14);           // silver key chamber
  m.fill(9, 10, 9, 10);
  m.room(6, 11, 14, 16);         // dungeon key chamber
  m.set(15, 4, 'D');             // gate (Silver Key)
  m.room(16, 1, 26, 16);         // boss arena
  m.fill(16, 1, 16, 1, 'V');
  m.fill(25, 1, 26, 2, 'V'); m.fill(25, 15, 26, 16, 'V'); m.fill(16, 15, 17, 16, 'V');
  m.many('#', [[19, 4], [23, 4], [19, 13], [23, 13]]);
  m.many('O', [[21, 2], [21, 15]]);
  m.set(27, 14, 'X');
  m.set(2, 2, 'P');
  m.set(21, 8, '5');
  m.many('3', [[10, 5], [12, 3]]);
  m.many('2', [[3, 11], [10, 14]]);
  m.many('4', [[24, 8]]);
  m.set(8, 13, 'W');            // gate warden: a guard protecting the dungeon key
  m.many('T', [[9, 2], [11, 6], [3, 9], [12, 13], [8, 15], [20, 6], [22, 11], [18, 8]]);
  m.set(3, 8, 'k');
  m.set(13, 15, 'K');
  m.set(10, 8, 'A'); m.set(8, 2, 'h'); m.set(13, 5, 'h'); m.set(4, 14, 'h'); m.set(2, 13, 'c');
  m.set(11, 12, 'h'); m.set(17, 3, 'h'); m.set(25, 12, 'h'); m.set(17, 12, 'h');
  m.set(14, 16, 'r'); m.set(25, 5, 'r');
  m.many('g', [[3, 13], [6, 15], [9, 12], [24, 3], [18, 15]]);
  m.set(3, 7, 'c');
});

/** Level metadata. `warden` = enemy archetype of the mini-boss that must fall before the exit opens. */
export const LEVELS = [
  { id: 1, name: 'The Forgotten Dungeon', theme: 'dungeon', map: L1, warden: 'goblin',
    story: 'Rusted chains and cold stone. Somewhere above, daylight waits.',
    hints: [
      { x: 2, y: 3, text: 'Move with W A S D or the arrow keys.' },
      { x: 6, y: 3, text: 'Press SPACE to swing your sword. Goblins are weak, but they hit back.' },
      { x: 11, y: 2, text: 'Hidden spike traps flicker when you get close. Watch your step.' },
      { x: 16, y: 3, text: 'Iron gates need a Silver Key. Press E beside a gate to open it.' },
      { x: 12, y: 7, text: 'Press Z to undo your last steps — the Stack remembers your path.' },
    ] },
  { id: 2, name: 'The Shadow Fortress', theme: 'fortress', map: L2, warden: 'skeleton',
    story: 'The torches burn violet here. Rubble slows you down — and the skeletons know the shortest way around it.',
    hints: [
      { x: 8, y: 2, text: 'Rubble costs extra effort. Enemies use Dijkstra to avoid it. Try the DSA panel (Tab).' },
      { x: 20, y: 14, text: 'This wall looks cracked… press E next to it.' },
    ] },
  { id: 3, name: 'The Flooded Chamber', theme: 'flooded', map: L3, warden: 'guard',
    story: 'Black water laps at ancient stones. Wading is slow; skeletons swim, guards will not.',
    hints: [
      { x: 8, y: 6, text: 'Deep water slows you down by almost half.' },
      { x: 12, y: 6, text: 'The island to the north is worth a swim.' },
    ] },
  { id: 4, name: 'The Lava Depths', theme: 'lava', map: L4, warden: 'fire',
    story: 'The air shimmers. Fire monsters wade through lava as if it were water.',
    hints: [
      { x: 9, y: 3, text: 'Lava burns for 18 health per second. Stay on the stone.' },
      { x: 17, y: 3, text: 'Fire monsters throw fireballs. Keep moving, then strike.' },
    ] },
  { id: 5, name: 'The Final Abyss', theme: 'abyss', map: L5, warden: 'guard',
    story: 'The last gate. Something enormous is breathing beyond it.',
    hints: [
      { x: 14, y: 4, text: 'Collect both keys. The Dungeon Boss will not let you leave without a fight.' },
      { x: 18, y: 6, text: 'The Boss slams the ground — step out of the red ring!' },
    ] },
];
