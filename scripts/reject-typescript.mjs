import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const forbidden = /\.(?:ts|tsx|mts|cts)$/i;
const ignored = new Set(['node_modules', '.git', 'dist', 'coverage']);
const violations = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (forbidden.test(entry.name) || /^tsconfig(?:\..+)?\.json$/i.test(entry.name)) violations.push(path);
  }
}
await walk('.');
if (violations.length) {
  console.error('TypeScript is forbidden in ROOM-FORGE:\n' + violations.join('\n'));
  process.exit(1);
}
console.log('Zero-TypeScript audit passed.');