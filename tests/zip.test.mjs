import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { computeBlobKey, decodeZipFileName, parseZipFromBlob } from '../docs/lib/zip.js';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries, { comment = '' } = {}) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;
  for (const { name, data, compress = true, rawCompressed } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const body = rawCompressed || (compress ? zlib.deflateRawSync(raw) : raw);
    const method = rawCompressed || compress ? 8 : 0;
    const crc = crc32(raw);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(body.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBytes.length, 26);
    localParts.push(lfh, nameBytes, body);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(body.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBytes.length, 28);
    cdh.writeUInt32LE(offset, 42);
    cdParts.push(cdh, nameBytes);

    offset += 30 + nameBytes.length + body.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const commentBytes = Buffer.from(comment, 'utf8');
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(commentBytes.length, 20);

  return new Blob([Buffer.concat([...localParts, cdBuf, eocd, commentBytes])]);
}

test('parseZipFromBlob reads both STORE and DEFLATE entries case-insensitively with uncompSize', async () => {
  const blob = buildZip([
    { name: 'mimetype', data: 'application/epub+zip', compress: false },
    { name: 'OEBPS/Ch1.xhtml', data: '<h1>你好 InkLeaf</h1><p>Hello world</p>', compress: true },
  ]);

  const zip = await parseZipFromBlob(blob);
  const mime = await zip.readEntry('mimetype');
  assert.equal(new TextDecoder().decode(mime), 'application/epub+zip');

  const ch1 = await zip.readEntry('/oebps/ch1.xhtml');
  assert.equal(new TextDecoder().decode(ch1), '<h1>你好 InkLeaf</h1><p>Hello world</p>');
  assert.equal(
    zip.entries.get('oebps/ch1.xhtml').uncompSize,
    Buffer.from('<h1>你好 InkLeaf</h1><p>Hello world</p>', 'utf8').length,
  );
  assert.equal(await zip.readEntry('missing.xhtml'), null);
});

test('decodeZipFileName decodes legacy GBK/GB18030 ZIP entry names when UTF-8 flag is unset', () => {
  // GBK bytes for "中文.xhtml": 中=0xD6 0xD0, 文=0xCE 0xC4
  const gbkBytes = new Uint8Array([0xd6, 0xd0, 0xce, 0xc4, 0x2e, 0x78, 0x68, 0x74, 0x6d, 0x6c]);
  assert.equal(decodeZipFileName(gbkBytes, 0), '中文.xhtml');
  const utf8Bytes = new TextEncoder().encode('章节一.xhtml');
  assert.equal(decodeZipFileName(utf8Bytes, 0x0800), '章节一.xhtml');
});

test('parseZipFromBlob handles ZIP comments and rejects corrupted central directory or bad deflate cleanly', async () => {
  const commented = buildZip(
    [{ name: 'a.txt', data: 'ok', compress: false }],
    { comment: 'ZIP archive comment with trailing text' },
  );
  const zip = await parseZipFromBlob(commented);
  assert.equal(new TextDecoder().decode(await zip.readEntry('a.txt')), 'ok');

  const badDeflate = buildZip([
    { name: 'bad.txt', data: 'ignored', rawCompressed: Buffer.from([0xff, 0xff, 0xff, 0xff]) },
  ]);
  const badZip = await parseZipFromBlob(badDeflate);
  await assert.rejects(() => badZip.readEntry('bad.txt'));

  const badBytes = Buffer.from(await commented.arrayBuffer());
  // Corrupt the central directory signature (PK\x01\x02)
  const cdSigPos = badBytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.ok(cdSigPos > 0);
  badBytes[cdSigPos] = 0x00;
  await assert.rejects(() => parseZipFromBlob(new Blob([badBytes])), /errCorruptZip/);
});

test('parseZipFromBlob rejects non-ZIP input cleanly', async () => {
  const bad = new Blob([Buffer.from('not a zip archive at all')]);
  await assert.rejects(() => parseZipFromBlob(bad), /errInvalidZip/);
});

test('computeBlobKey produces deterministic fingerprints for small and large Blobs', async () => {
  const smallA = new Blob([Buffer.from('hello world')]);
  const smallB = new Blob([Buffer.from('hello world')]);
  const smallC = new Blob([Buffer.from('hello worlD')]);
  assert.equal(await computeBlobKey(smallA), await computeBlobKey(smallB));
  assert.notEqual(await computeBlobKey(smallA), await computeBlobKey(smallC));

  const largeA = new Uint8Array(260_000).fill(7);
  const largeB = new Uint8Array(260_000).fill(7);
  largeB[130_000] = 9;
  assert.notEqual(
    await computeBlobKey(new Blob([largeA])),
    await computeBlobKey(new Blob([largeB])),
  );
});
