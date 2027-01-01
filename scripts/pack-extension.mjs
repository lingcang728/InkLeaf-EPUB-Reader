// Zero-dependency Chrome Web Store extension validator & ZIP packager.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
export const EXT_DIR = path.join(ROOT_DIR, 'chrome-extension');
export const DEFAULT_OUT_ZIP = path.join(ROOT_DIR, 'dist', 'inkleaf-reader-cws.zip');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function walkFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, base));
    } else if (entry.isFile()) {
      out.push({
        relPath: path.relative(base, full).replace(/\\/g, '/'),
        fullPath: full,
      });
    }
  }
  return out.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

export function validateExtensionDir(extDir = EXT_DIR) {
  const manifestPath = path.join(extDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('Missing chrome-extension/manifest.json');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.manifest_version !== 3) {
    throw new Error('manifest_version must be 3');
  }
  const csFiles = (manifest.content_scripts || []).flatMap((cs) => [
    ...(cs.js || []),
    ...(cs.css || []),
  ]);
  const requiredFiles = [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    ...csFiles,
    ...Object.values(manifest.icons || {}),
    '_locales/en/messages.json',
    '_locales/zh_CN/messages.json',
  ].filter(Boolean);

  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(extDir, rel))) {
      throw new Error(`Missing required extension file: ${rel}`);
    }
  }

  const enMsgs = JSON.parse(
    fs.readFileSync(path.join(extDir, '_locales/en/messages.json'), 'utf8'),
  );
  const zhMsgs = JSON.parse(
    fs.readFileSync(path.join(extDir, '_locales/zh_CN/messages.json'), 'utf8'),
  );
  if ((enMsgs.extDescription?.message || '').length > 132) {
    throw new Error('English extDescription exceeds 132 characters');
  }
  const enKeys = Object.keys(enMsgs).sort().join(',');
  const zhKeys = Object.keys(zhMsgs).sort().join(',');
  if (enKeys !== zhKeys) {
    throw new Error(`Locale key mismatch: en=[${enKeys}] vs zh_CN=[${zhKeys}]`);
  }

  return manifest;
}

export function packExtensionZip(extDir = EXT_DIR, outZipPath = DEFAULT_OUT_ZIP) {
  validateExtensionDir(extDir);
  const files = walkFiles(extDir).filter((f) => f.relPath !== 'README.txt');
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const { relPath, fullPath } of files) {
    const nameBytes = Buffer.from(relPath, 'utf8');
    const raw = fs.readFileSync(fullPath);
    const body = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = body.length < raw.length;
    const payload = useDeflate ? body : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBytes.length, 26);
    localParts.push(lfh, nameBytes, payload);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBytes.length, 28);
    cdh.writeUInt32LE(offset, 42);
    cdParts.push(cdh, nameBytes);

    offset += 30 + nameBytes.length + payload.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  const zipBuf = Buffer.concat([...localParts, cdBuf, eocd]);
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  fs.writeFileSync(outZipPath, zipBuf);
  return { outZipPath, fileCount: files.length, bytes: zipBuf.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { outZipPath, fileCount, bytes } = packExtensionZip();
  console.log(`Packed ${fileCount} files -> ${path.relative(ROOT_DIR, outZipPath)} (${bytes} bytes)`);
}
