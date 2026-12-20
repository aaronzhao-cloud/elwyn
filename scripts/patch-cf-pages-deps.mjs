#!/usr/bin/env node
// Cloudflare Pages builds Pages Functions with an esbuild that cannot parse
// `import x from './x.json' with { type: 'json' }` (ES import attributes).
// @cantoo/pdf-lib's ESM build uses that syntax in two files, so the Pages build
// fails with `Expected ";" but found "with"` while local wrangler/tests pass.
//
// This runs automatically before `npm run build` (npm prebuild hook) and strips
// the attribute inside node_modules. It is idempotent and does nothing once the
// files are clean. If pdf-lib is upgraded, re-check the build on Cloudflare Pages.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const targets = ['node_modules/@cantoo/pdf-lib/es', 'node_modules/@cantoo/fontkit'];
const attr = /\s+(?:with|assert)\s*\{\s*type\s*:\s*['"]json['"]\s*\}/g;

let patched = 0;

function walk(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      walk(p);
    } else if (name.endsWith('.js') || name.endsWith('.mjs')) {
      const src = readFileSync(p, 'utf8');
      const next = src.replace(attr, '');
      if (next !== src) {
        writeFileSync(p, next);
        patched++;
      }
    }
  }
}

for (const t of targets) walk(join(root, t));
if (patched > 0) console.log(`patch-cf-pages-deps: stripped JSON import attributes in ${patched} file(s)`);
