# DUNGEON ESCAPE

An isometric dark-fantasy dungeon crawler where **BFS, DFS, Dijkstra, Stack, Queue, PriorityQueue, HashMap and HashSet** are real gameplay systems — not decoration. Rebuilt from a Java terminal DSA project into a browser game: 5 levels, 5 enemy types plus a boss, real-time combat, dynamic lighting, procedural audio, saves, touch controls and an in-game **DSA Lab** that visualises the algorithms live.

**Zero dependencies. No build tooling required. No external art or audio files.** Open it, play it, deploy the folder.

---

## Run it

```bash
# needs Node 18+ (only to serve static files; the game itself has no dependencies)
npm start                 # http://localhost:5173
# alternatives:  python3 -m http.server 5173   |   npx serve .
```
> ES modules need `http://`, so double-clicking `index.html` (a `file://` URL) will not work in most browsers — use one of the commands above.

## Controls

| Key | Action |
|---|---|
| `W A S D` / arrows | Move (screen-relative) |
| `Space` | Attack — every 3rd swing is a heavy strike (more damage, wider arc, screen shake) |
| `E` | Interact: iron gates, chests, cracked walls |
| `H` | Drink Health Potion (+35) |
| `Z` | **Undo** your last steps (pops the movement Stack) |
| `I` | Inventory (click to equip / drink) |
| `Tab` or `B` | **DSA Lab** |
| `Esc` / `P` | Pause |
| `M` | Mute |
| Mouse click | Walk to that tile along a **Dijkstra** route (avoids lava and known traps); click a gate/chest to walk there and use it |
| Touch | On-screen joystick + Hit / Use / Heal / Undo |

**Goal of every level:** find the **Dungeon Key**, defeat the level's **Warden**, step through the exit. Iron gates need a **Silver Key**. (This is the original Java rule set: key + defeat the guardian.)

## The levels

| # | Name | Identity |
|---|---|---|
| 1 | The Forgotten Dungeon | Tutorial hints, goblins, first key + gate, hidden spike traps. Even terrain → enemies use **BFS**. |
| 2 | The Shadow Fortress | Rubble costs 2 → enemies switch to **Dijkstra**; skeletons; a cracked wall hiding a treasure chamber (`E`). |
| 3 | The Flooded Chamber | Water costs 3 and slows you; skeletons *swim* (cost 1) while goblins/guards route around it; key on a water-locked island. |
| 4 | The Lava Depths | Lava burns 18 HP/s; fire monsters wade through lava and throw fireballs; optional Flame Sword across 2 lava tiles (risk/reward). |
| 5 | The Final Abyss | Two keys, gauntlet, then the **Dungeon Boss**: slam attack with a telegraphed ring, summons skeletons at 50 % HP. Victory sequence. |

## Where each DSA concept is *actually used*

| Concept | File | Used for in the running game |
|---|---|---|
| **2D array / grid** | `src/core/Dungeon.js` | `tiles[y][x]` terrain, `objects[y][x]` pickups/traps/chests, `enemyAt[y][x]` occupancy. Built from the string maps in `src/levels.js` (same idea as the Java `char[][]`). |
| **Stack (LIFO)** | `src/dsa/Stack.js`, `Player.js`, `World.undoMove()` | Every tile you leave is pushed; **Z** pops the most recent one. Also the frontier of DFS. Capacity-bounded (400). Undo does not reverse pickups or damage. |
| **Queue (FIFO) + BFS** | `src/dsa/Queue.js`, `pathfinding.js → bfs` | Enemy chasing whenever the terrain has uniform cost for that enemy; also the menu's attract-mode camera route. |
| **DFS** | `pathfinding.js → dfs, floodReachable` | `floodReachable` (iterative, explicit Stack) tells an enemy whether the player is reachable at all (cached, invalidated when a gate opens / wall breaks) so enemies don't run at walls. Also validates that every level is solvable (`tests/unit.mjs`) and powers the DSA-Lab DFS view. *The AI does not use DFS to chase — DFS doesn't give shortest paths, and the DSA Lab shows why.* |
| **PriorityQueue + Dijkstra** | `src/dsa/PriorityQueue.js` (binary min-heap), `pathfinding.js → dijkstra` | Enemy chasing on weighted terrain (levels 2–3), click-to-move, DSA Lab. The same heap orders enemy updates so the strongest attacker acts first (port of the Java `Enemy.compareTo`). |
| **HashMap** | `src/game/Inventory.js` (`Map`) | Item id → quantity. |
| **HashSet** | `Dungeon.collected / activated / revealed` | An item can never be collected twice; a trap fires once; traps stay revealed. |

**Algorithm choice is automatic and honest:** `Enemy.algo` is `'dijkstra'` only if that enemy actually meets terrain with non-1 cost on that level, otherwise `'bfs'`. Floating labels in the DSA Lab show each enemy's algorithm.

### DSA Lab (`Tab`)
Pick BFS / DFS / Dijkstra and a target (exit, keys, nearest enemy, pickup, or `Shift+click` any tile). The map replays the exact search that the game code runs: visited cells (blue), frontier (yellow), current (white), final path (green), terrain costs and Dijkstra distances. The panel shows the live Queue / Stack / heap contents, a **Compare all** table (explored cells / path steps / cost for the three algorithms), plus the live Undo Stack, Inventory HashMap, HashSets and every enemy's algorithm. It never pauses the game.

## Mapping from the original Java project

| Java | JavaScript |
|---|---|
| `GameMap.java` (grid, tiles, 3 levels) | `src/core/Dungeon.js`, `src/levels.js` (now 5 levels) |
| `Enemy.java` (Comparable, chase) | `src/game/Enemy.js` (+ PQ ordering in `World.update`) |
| `Inventory.java` (HashMap) | `src/game/Inventory.js` |
| `PathFinder.java` (BFS, DFS, Dijkstra) | `src/dsa/pathfinding.js` + `Stack/Queue/PriorityQueue.js` |
| `Main.java` (loop, undo Stack, HashSets, combat) | `src/main.js`, `src/game/World.js`, `Player.js`, `Combat.js` |

The original is preserved untouched in `legacy-java/`. Biggest gameplay change: turn-based → real-time (enemies replan at every tile they reach, so they react to your movement).

## Project structure
```
index.html                 UI markup (menus, HUD, DSA panel, inventory, touch controls)
src/
  main.js                  bootstrap + state machine (menu/intro/playing/paused/…)
  config.js  levels.js     tuning, items, enemies, themes · the 5 maps
  dsa/                     Stack, Queue, PriorityQueue, pathfinding (BFS/DFS/Dijkstra/flood)
  core/                    Dungeon grid, isometric math
  game/                    World, Player, Enemy, Combat, Inventory, DSAViz
  render/                  Renderer (iso + lighting), tiles, sprites, FX/particles
  audio/AudioEngine.js     synthesised SFX + generative music (Web Audio)
  save/SaveManager.js      validated localStorage saves
  input/Input.js           keyboard / mouse / touch
  ui/UI.js styles.css      DOM UI
scripts/                   serve.mjs (dev server) · build.mjs (production build + link check)
tests/                     unit.mjs · e2e.mjs (Playwright) · bot.mjs (auto-player)
legacy-java/               your original project
```

## Tests
```bash
npm test                                   # 39 unit tests: data structures, pathfinding, level solvability, saves
node tests/bot.mjs 3                       # a bot plays all 5 levels through the real game logic
# browser end-to-end (70 checks) — needs Playwright:
npm i -D playwright && npx playwright install chromium
node scripts/serve.mjs . 5173 &  node tests/e2e.mjs
```

## Deploy

### Production build
```bash
npm run build        # -> dist/  (copies the game; fails if any import or asset path is broken)
npm run preview      # serve dist/ locally
```
All paths are relative, so the game also works from a sub-path (e.g. GitHub Pages `/dungeon-escape/`). Browser refresh never breaks it.

### GitHub
```bash
git init && git add . && git commit -m "Dungeon Escape"
git branch -M main
git remote add origin https://github.com/<you>/dungeon-escape.git
git push -u origin main
```
*Optional GitHub Pages:* repo → Settings → Pages → Source: *GitHub Actions* → add a workflow that runs `node scripts/build.mjs` and uploads `dist/` (or simply choose "Deploy from branch", folder `/ (root)` — the root `index.html` works as-is).

### Netlify
*Easiest:* run `npm run build`, then drag the **`dist`** folder onto https://app.netlify.com/drop.
*From GitHub:* Add new site → Import from Git → pick the repo. `netlify.toml` already sets build command `node scripts/build.mjs` and publish dir `dist`. 
*CLI:* `npm i -g netlify-cli && netlify deploy --prod --dir=dist`

### Vercel
*From GitHub:* Add New → Project → import the repo. `vercel.json` sets the build command and output directory (`dist`); framework preset "Other".
*CLI:* `npm i -g vercel && vercel --prod`

### Updating the live game
Commit and `git push` — Netlify/Vercel rebuild automatically. (Drag-and-drop users: rebuild and drop `dist` again.) Players' saves live in their browser's `localStorage` under the key `dungeon-escape-save-v1`; the save is validated on load, so updates never crash old saves.

## Notes & limits (please read)
- **Phaser/Vite were not used.** The environment this was built in had no network access, so I could not install or run them, and I would not hand you an untested engine port. The game uses its own small Canvas-2D engine instead, which has a practical advantage: no dependencies, ~200 KB total, deploys as a static folder. The code is modular, so a Phaser port of the rendering layer remains possible.
- Art is procedural (drawn in code); audio is synthesised in code. Nothing is copyrighted, nothing can 404. The Cinzel / Alegreya Sans fonts load from Google Fonts when online and fall back to system serif/sans offline.
- Browsers only start audio after the first click/key press.
- Verified in headless Chromium (desktop and phone-sized viewports, emulated touch). Not yet tried on Safari, Firefox, or a physical phone. The audio engine runs without errors, but sound quality is something only a human ear can judge.
- Difficulty was tuned with the bot: it clears levels 1–3 with little damage, level 4 is costly, level 5 moderate. Real players will be less precise than the bot, so expect it to be harder in practice.
