// Refreshes the code part of the knowledge graph in graphify-out/.
// Runs graphify's own update, which re-maps changed code files with no model calls,
// then replaces the em dashes graphify writes into its generated files (project rule: no em dashes).
// Doc changes (SPEC, CHANGELOG, README, HANDOFF, CLAUDE.md) still need `/graphify . --update`
// in Claude Code, because reading docs needs the model.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const out = 'graphify-out';
// A fixed command string (no user input), run through the shell so Windows finds graphify.exe on PATH.
const run = spawnSync('graphify update .', { stdio: 'inherit', shell: true });
if (run.status !== 0) {
  console.error('graphify update failed. Is graphify installed (pipx install graphifyy)?');
  process.exit(run.status ?? 1);
}

for (const file of ['GRAPH_REPORT.md', 'graph.html']) {
  const path = join(out, file);
  if (!existsSync(path)) continue;
  const text = readFileSync(path, 'utf8');
  const fixed = text.replaceAll('\u2014', '-');
  if (fixed !== text) writeFileSync(path, fixed, 'utf8');
}

// graphify keeps a dated backup folder (YYYY-MM-DD) of the previous graph; it is not needed in the repo.
for (const name of readdirSync(out)) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(name)) rmSync(join(out, name), { recursive: true, force: true });
}
console.log('Graph updated: graphify-out/');
