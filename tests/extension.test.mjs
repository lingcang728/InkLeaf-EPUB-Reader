import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { parseZipFromBlob } from '../docs/lib/zip.js';
import { EXT_DIR, packExtensionZip, validateExtensionDir } from '../scripts/pack-extension.mjs';

test('chrome-extension manifest uses minimal MV3 permissions (storage only + single-origin host/sync)', () => {
  const manifest = validateExtensionDir(EXT_DIR);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.default_locale, 'en');
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.action?.default_popup, 'popup.html');
  assert.deepEqual(manifest.host_permissions, [
    'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*',
  ]);
  assert.equal(manifest.content_scripts?.length, 1);
  assert.deepEqual(manifest.content_scripts[0].matches, [
    'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*',
  ]);
  assert.deepEqual(manifest.content_scripts[0].js, ['sync.js']);
  assert.equal(fs.existsSync(path.join(EXT_DIR, 'bridge.js')), false);
});

test('chrome-extension/background.js handles OPEN_READER deep-link messages and focuses existing tabs', async () => {
  const src = fs.readFileSync(path.join(EXT_DIR, 'background.js'), 'utf8');
  let onMessageHandler = null;
  const calls = [];
  const fakeTabs = [];

  const sandbox = {
    chrome: {
      runtime: {
        onMessage: {
          addListener(fn) {
            onMessageHandler = fn;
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
          calls.push(['update', id, opts.active, opts.url || null]);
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
  assert.equal(typeof onMessageHandler, 'function');

  // First click: no open tab -> creates reader tab with book deep-link
  await new Promise((resolve) => {
    onMessageHandler({ type: 'OPEN_READER', hash: '#book=abc' }, {}, resolve);
  });
  assert.deepEqual(calls, [
    ['query', 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*'],
    ['create', 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/#book=abc'],
  ]);

  // Second click: reader tab exists -> updates hash & focuses existing tab
  calls.length = 0;
  await new Promise((resolve) => {
    onMessageHandler({ type: 'OPEN_READER', hash: '#book=xyz&ch=2' }, {}, resolve);
  });
  assert.deepEqual(calls, [
    ['query', 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*'],
    ['update', 1, true, 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/#book=xyz&ch=2'],
    ['focusWindow', 10, true],
  ]);
});

test('packExtensionZip produces a valid ZIP matching every runtime file in chrome-extension/', async () => {
  const tmpZip = path.join(os.tmpdir(), `inkleaf-ext-test-${Date.now()}.zip`);
  try {
    const res = packExtensionZip(EXT_DIR, tmpZip);
    assert.ok(res.fileCount >= 11);
    const zipBytes = fs.readFileSync(tmpZip);
    const parsed = await parseZipFromBlob(new Blob([zipBytes]));

    assert.equal(
      await parsed.readEntry('README.txt'),
      null,
      'README.txt should be excluded from CWS zip',
    );
    for (const rel of [
      'manifest.json',
      'background.js',
      'sync.js',
      'popup.html',
      'popup.css',
      'popup.js',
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
