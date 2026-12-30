import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanText, guessMime, resolvePath } from '../docs/lib/epub.js';
import { I18N, translate } from '../docs/lib/i18n.js';

test('resolvePath resolves sibling, nested, parent, absolute, and percent-encoded paths', () => {
  assert.equal(resolvePath('OEBPS/content.opf', 'text/ch1.xhtml'), 'OEBPS/text/ch1.xhtml');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', '../images/fig1.png'), 'OEBPS/images/fig1.png');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', 'ch2.xhtml#sec-2?v=1'), 'OEBPS/text/ch2.xhtml');
  assert.equal(resolvePath('OEBPS/text/ch1.xhtml', '/images/cover.jpg'), 'images/cover.jpg');
  assert.equal(resolvePath('OEBPS/content.opf', 'ch%201.xhtml'), 'OEBPS/ch 1.xhtml');
});

test('guessMime identifies common EPUB image formats', () => {
  assert.equal(guessMime('cover.jpg'), 'image/jpeg');
  assert.equal(guessMime('fig.PNG'), 'image/png');
  assert.equal(guessMime('diagram.svg'), 'image/svg+xml');
  assert.equal(guessMime('photo.webp'), 'image/webp');
  assert.equal(guessMime('blob.bin'), 'application/octet-stream');
});

test('cleanText collapses whitespace and truncates cleanly', () => {
  assert.equal(cleanText('  hello \n\t  world  '), 'hello world');
  assert.equal(cleanText('abcdefghij', 5), 'abcde…');
});

test('I18N zh and en dictionaries have identical key sets and interpolate placeholders', () => {
  const zhKeys = Object.keys(I18N.zh).sort();
  const enKeys = Object.keys(I18N.en).sort();
  assert.deepEqual(zhKeys, enKeys);
  assert.equal(translate('en', 'countBooks', { count: 4 }), '4 books');
  assert.equal(translate('zh', 'countBooks', { count: 4 }), '4 本书');
});
