// Production build: copies the static game into dist/ (no bundler needed — the game has zero dependencies).
// Also writes dist/build.json and verifies that every local file referenced by index.html and every ES-module import exists.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const copy = (from, to) => {
  const st = fs.statSync(from);
  if (st.isDirectory()) { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) copy(path.join(from, f), path.join(to, f)); }
  else fs.copyFileSync(from, to);
};
copy(path.join(root, 'index.html'), path.join(dist, 'index.html'));
copy(path.join(root, 'src'), path.join(dist, 'src'));

// --- verify: no broken imports or asset links, no absolute (non-deployment-safe) local paths
const problems = [];
const walk = (dir) => fs.readdirSync(dir).flatMap(f => { const p = path.join(dir, f); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
for (const file of walk(dist).filter(f => f.endsWith('.js'))) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:import|export)[^'"`]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith('.')) { if (!fs.existsSync(path.resolve(path.dirname(file), spec))) problems.push(`${path.relative(dist, file)}: missing import ${spec}`); }
    else problems.push(`${path.relative(dist, file)}: bare/absolute import ${spec}`);
  }
}
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
  const u = m[1];
  if (/^(https?:|data:)/.test(u)) continue;
  if (u.startsWith('/')) problems.push(`index.html: absolute path ${u} would break under a sub-path`);
  else if (!fs.existsSync(path.join(dist, u))) problems.push(`index.html: missing file ${u}`);
}
if (problems.length) { console.error('BUILD FAILED:\n  ' + problems.join('\n  ')); process.exit(1); }

const files = walk(dist);
fs.writeFileSync(path.join(dist, 'build.json'), JSON.stringify({ name: 'dungeon-escape', built: new Date().toISOString(), files: files.length }, null, 2));
const kb = files.reduce((a, f) => a + fs.statSync(f).size, 0) / 1024;
console.log(`Build OK -> dist/  (${files.length} files, ${kb.toFixed(0)} KB, 0 dependencies)`);
