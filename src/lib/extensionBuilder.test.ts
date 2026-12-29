import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_READER_URL,
  generateChromeExtensionFiles,
} from './extensionBuilder';

test('generateChromeExtensionFiles outputs a valid bilingual InkLeaf Reader v1.0.0 MV3 bundle', () => {
  const files = generateChromeExtensionFiles();
  const manifest = JSON.parse(files['manifest.json']);
  const enMsgs = JSON.parse(files['_locales/en/messages.json']);
  const zhMsgs = JSON.parse(files['_locales/zh_CN/messages.json']);

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.default_locale, 'en');
  assert.equal(manifest.name, '__MSG_extName__');
  assert.equal(manifest.short_name, '__MSG_extShortName__');
  assert.equal(manifest.version, '1.0.0');
  assert.equal(enMsgs.extName.message, 'InkLeaf Reader');
  assert.equal(zhMsgs.extName.message, '墨叶阅读 · InkLeaf Reader');
  assert.ok(enMsgs.extDescription.message.length <= 132);
  assert.ok(manifest.host_permissions.includes('file:///*.epub'));
  assert.ok(manifest.host_permissions.includes(DEFAULT_READER_URL + '*'));
  assert.ok(manifest.host_permissions.includes('https://api.gumroad.com/*'));
  assert.equal(manifest.content_scripts[0].js[0], 'bridge.js');
  assert.ok(files['background.js'].includes(DEFAULT_READER_URL));
  assert.ok(files['background.js'].includes('api.gumroad.com/v2/licenses/verify'));
  assert.ok(!files['background.js'].includes('chrome.runtime.getURL'));
  assert.ok(files['icons/icon128.png'].byteLength > 100);
});

test('chrome-extension/ directory stays in sync with extensionBuilder output', () => {
  const files = generateChromeExtensionFiles();
  const extDir = path.resolve(process.cwd(), 'chrome-extension');

  for (const [relPath, expected] of Object.entries(files)) {
    const diskPath = path.join(extDir, relPath);
    assert.ok(fs.existsSync(diskPath), `Missing file on disk: ${relPath}`);
    if (typeof expected === 'string') {
      const actual = fs.readFileSync(diskPath, 'utf8').replace(/\r\n/g, '\n');
      assert.equal(actual, expected.replace(/\r\n/g, '\n'), `Mismatch in ${relPath}`);
    } else {
      const actualBuf = new Uint8Array(fs.readFileSync(diskPath));
      assert.deepEqual(actualBuf, expected, `Binary mismatch in ${relPath}`);
    }
  }
});
