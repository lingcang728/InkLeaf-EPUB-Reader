import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '..', 'docs');

function walkDocs(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkDocs(full, base));
    else if (entry.isFile()) out.push('./' + path.relative(base, full).replace(/\\/g, '/'));
  }
  return out;
}

test('docs/sw.js SHELL_ASSETS covers every runtime asset in docs/ so offline mode cannot drift', () => {
  const swSrc = fs.readFileSync(path.join(DOCS_DIR, 'sw.js'), 'utf8');
  const arrMatch = swSrc.match(/const SHELL_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(arrMatch, 'SHELL_ASSETS array not found in docs/sw.js');
  const listed = new Set(
    Array.from(arrMatch[1].matchAll(/'([^']+)'/g), (m) => m[1]),
  );

  const diskAssets = walkDocs(DOCS_DIR).filter((p) => p !== './sw.js');
  for (const asset of diskAssets) {
    assert.ok(listed.has(asset), `Missing from docs/sw.js SHELL_ASSETS: ${asset}`);
  }
  // Ensure every non-root entry in SHELL_ASSETS actually exists on disk
  for (const asset of listed) {
    if (asset === './') continue;
    const diskPath = path.join(DOCS_DIR, asset.slice(2));
    assert.ok(fs.existsSync(diskPath), `SHELL_ASSETS lists missing file: ${asset}`);
  }
});

test('docs/manifest.webmanifest includes 192x192 and 512x512 PNG icons that exist with exact dimensions', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(DOCS_DIR, 'manifest.webmanifest'), 'utf8'),
  );
  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  for (const size of [192, 512]) {
    const entry = icons.find(
      (ic) => ic.type === 'image/png' && ic.sizes === `${size}x${size}`,
    );
    assert.ok(entry, `Missing ${size}x${size} PNG entry in manifest.webmanifest`);
    const filePath = path.join(DOCS_DIR, entry.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing PNG file on disk: ${entry.src}`);
    const bytes = fs.readFileSync(filePath);
    const w = bytes.readUInt32BE(16);
    const h = bytes.readUInt32BE(20);
    assert.equal(w, size, `Expected ${entry.src} width=${size}, got ${w}`);
    assert.equal(h, size, `Expected ${entry.src} height=${size}, got ${h}`);
  }
});
