import test from 'node:test';
import assert from 'node:assert/strict';
import { generateChromeExtensionFiles } from './extensionBuilder';

test('generateChromeExtensionFiles outputs a valid MV3 manifest and standalone viewer bundle', () => {
  const files = generateChromeExtensionFiles();
  const manifest = JSON.parse(files['manifest.json']);

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.service_worker, 'background.js');
  assert.ok(manifest.host_permissions.includes('file:///*.epub'));

  // Ensure standalone viewer uses native DOM dark-mode detection and zero inline scripts (MV3 CSP)
  assert.ok(files['viewer.js'].includes("prefers-color-scheme: dark"));
  assert.ok(files['viewer.js'].includes("DecompressionStream('deflate-raw')"));
  assert.ok(files['viewer.js'].includes('ResizeObserver'));
  assert.ok(!/<script>[\s\S]+<\/script>/i.test(files['viewer.html']));
});
