import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { parseZipFromBlob } from '../docs/lib/zip.js';
import { EXT_DIR, packExtensionZip, validateExtensionDir } from '../scripts/pack-extension.mjs';

test('chrome-extension manifest uses minimal MV3 permissions (no tabs, storage, or broad host_permissions)', () => {
  const manifest = validateExtensionDir(EXT_DIR);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.default_locale, 'en');
  assert.equal(manifest.permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.deepEqual(manifest.host_permissions, [
    'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*',
  ]);
  assert.equal(fs.existsSync(path.join(EXT_DIR, 'bridge.js')), false);
});

test('chrome-extension/background.js has valid syntax and opens or focuses the reader tab', async () => {
  const src = fs.readFileSync(path.join(EXT_DIR, 'background.js'), 'utf8');
  let onClickHandler = null;
  const calls = [];
  const fakeTabs = [];

  const sandbox = {
    chrome: {
      action: {
        onClicked: {
          addListener(fn) {
            onClickHandler = fn;
          },
        },
      },
      tabs: {
        async query(q) {
          calls.push(['query', q.url]);
          return fakeTabs.slice();
        },
        async create(opts) {
          calls.push(['create', opts.url]);
          const tab = { id: 1, windowId: 10, url: opts.url };
          fakeTabs.push(tab);
          return tab;
        },
        async update(id, opts) {
          calls.push(['update', id, opts.active]);
          return { id };
        },
      },
      windows: {
        async update(id, opts) {
          calls.push(['focusWindow', id, opts.focused]);
        },
      },
    },
  };

  vm.runInNewContext(src, sandbox, { filename: 'background.js' });
  assert.equal(typeof onClickHandler, 'function');

  // First click: no open tab -> creates reader tab
  onClickHandler();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(calls, [
    ['query', 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*'],
    ['create', 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/'],
  ]);

  // Second click: reader tab exists -> focuses existing tab instead of duplicating
  calls.length = 0;
  onClickHandler();
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(calls, [
    ['query', 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*'],
    ['update', 1, true],
    ['focusWindow', 10, true],
  ]);
});

test('packExtensionZip produces a valid ZIP matching every file in chrome-extension/', async () => {
  const tmpZip = path.join(os.tmpdir(), `inkleaf-ext-test-${Date.now()}.zip`);
  try {
    const res = packExtensionZip(EXT_DIR, tmpZip);
    assert.ok(res.fileCount >= 7);
    const zipBytes = fs.readFileSync(tmpZip);
    const parsed = await parseZipFromBlob(new Blob([zipBytes]));

    assert.equal(await parsed.readEntry('README.txt'), null, 'README.txt should be excluded from CWS zip');
    for (const rel of [
      'manifest.json',
      'background.js',
      '_locales/en/messages.json',
      '_locales/zh_CN/messages.json',
      'icons/icon16.png',
      'icons/icon48.png',
      'icons/icon128.png',
    ]) {
      const fromZip = await parsed.readEntry(rel);
      assert.ok(fromZip, `Missing in zip: ${rel}`);
      const onDisk = new Uint8Array(fs.readFileSync(path.join(EXT_DIR, rel)));
      assert.deepEqual(fromZip, onDisk, `Content mismatch for ${rel}`);
    }
  } finally {
    if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip);
  }
});
