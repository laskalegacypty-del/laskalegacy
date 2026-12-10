// Runs every Weekly Quiz test in its own process against an in-memory fake of the database.
// Usage: npm run test:quiz      (set WMG_SHEET=path\to\question-bank.xlsx to include the real spreadsheet import test)
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter((f) => f.endsWith('.test.mjs')).sort();
let failed = 0;
for (const f of files) {
  process.stdout.write(`\n▶ ${f}\n`);
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(path.join(here, 'register.mjs')).href, path.join(here, f)], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  if (r.status !== 0) { failed += 1; process.stdout.write(`✗ ${f} FAILED\n${r.stderr}\n`); } else process.stdout.write(`✓ ${f}\n`);
}
console.log(failed ? `\n${failed} of ${files.length} test files failed` : `\nAll ${files.length} test files passed`);
process.exit(failed ? 1 : 0);
