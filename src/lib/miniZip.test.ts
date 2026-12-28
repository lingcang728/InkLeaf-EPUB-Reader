import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleEpubBuffer } from './sampleEpub';
import { extractZipEntry, parseZipDirectory } from './miniZip';

test('miniZip parses and extracts both STORE and DEFLATE entries from a real EPUB 3 archive', async () => {
  const epubBytes = await buildSampleEpubBuffer();
  const directory = parseZipDirectory(epubBytes);

  assert.ok(directory.has('mimetype'));
  assert.ok(directory.has('META-INF/container.xml'));
  assert.ok(directory.has('OEBPS/content.opf'));
  assert.ok(directory.has('OEBPS/ch1.xhtml'));

  const mimeBytes = await extractZipEntry(epubBytes, directory.get('mimetype')!);
  assert.equal(new TextDecoder().decode(mimeBytes), 'application/epub+zip');

  const ch1Bytes = await extractZipEntry(epubBytes, directory.get('OEBPS/ch1.xhtml')!);
  const ch1Text = new TextDecoder().decode(ch1Bytes);
  assert.ok(ch1Text.includes('为什么要在 Chrome 里直接打开 EPUB'));
});
