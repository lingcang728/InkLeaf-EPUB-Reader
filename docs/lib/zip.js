// On-demand Blob-sliced ZIP reader & O(1)-memory Blob fingerprinting.
// Supports legacy GBK/GB18030 ZIP entry names when UTF-8 flag (bit 11) is unset.

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

const utf8Strict = new TextDecoder('utf-8', { fatal: true });
const utf8Loose = new TextDecoder('utf-8');
let gbkDecoder = null;
try {
  gbkDecoder = new TextDecoder('gb18030');
} catch {
  gbkDecoder = null;
}

/**
 * Decodes ZIP entry name bytes. Uses UTF-8 when bit 11 is set or bytes are valid UTF-8,
 * falling back to GB18030 for legacy Windows-zipped Chinese EPUBs.
 */
export function decodeZipFileName(bytes, flags = 0) {
  if ((flags & 0x0800) !== 0) {
    return utf8Loose.decode(bytes);
  }
  let hasHighBit = false;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] >= 0x80) {
      hasHighBit = true;
      break;
    }
  }
  if (!hasHighBit) return utf8Loose.decode(bytes);
  try {
    return utf8Strict.decode(bytes);
  } catch {
    return gbkDecoder ? gbkDecoder.decode(bytes) : utf8Loose.decode(bytes);
  }
}

/**
 * Computes a deterministic content fingerprint from head + middle + tail slices (<= 192 KiB).
 */
export async function computeBlobKey(blob) {
  const size = blob.size || 0;
  const WIN = 65536;
  let h = 0x811c9dc5;
  function mixBytes(buf) {
    const u = new Uint8Array(buf);
    for (let i = 0; i < u.length; i++) {
      h ^= u[i];
      h = Math.imul(h, 0x01000193);
    }
  }
  if (size <= WIN * 3) {
    mixBytes(await blob.arrayBuffer());
  } else {
    const mid = Math.floor((size - WIN) / 2);
    mixBytes(await blob.slice(0, WIN).arrayBuffer());
    mixBytes(await blob.slice(mid, mid + WIN).arrayBuffer());
    mixBytes(await blob.slice(size - WIN, size).arrayBuffer());
  }
  return 'epub:' + size + ':' + (h >>> 0).toString(36);
}

/**
 * Parses a ZIP central directory by slicing only the tail & directory bytes from a Blob.
 */
export async function parseZipFromBlob(blob, formatError) {
  const err =
    formatError ||
    ((key, vars) => (key === 'errUnsupportedZip' ? `Unsupported ZIP method: ${vars?.m}` : key));

  const size = blob.size;
  if (size < 22) throw new Error(err('errInvalidZip'));

  const tailLen = Math.min(size, 65557);
  const tailStart = size - tailLen;
  const tailBuf = await blob.slice(tailStart, size).arrayBuffer();
  const tailView = new DataView(tailBuf);

  let eocdOff = -1;
  let fallbackOff = -1;
  for (let i = tailLen - 22; i >= 0; i--) {
    if (tailView.getUint32(i, true) === EOCD_SIG) {
      const commentLen = tailView.getUint16(i + 20, true);
      if (i + 22 + commentLen === tailLen) {
        eocdOff = i;
        break;
      }
      if (fallbackOff === -1) fallbackOff = i;
    }
  }
  if (eocdOff === -1) eocdOff = fallbackOff;
  if (eocdOff === -1) throw new Error(err('errInvalidZip'));

  const entryCount = tailView.getUint16(eocdOff + 10, true);
  const cdSize = tailView.getUint32(eocdOff + 12, true);
  const cdOffset = tailView.getUint32(eocdOff + 16, true);
  if (cdOffset + cdSize > size) throw new Error(err('errCorruptZip'));

  const cdBuf = await blob.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
  const cdBytes = new Uint8Array(cdBuf);
  const cdView = new DataView(cdBuf);
  const entries = new Map();

  let pos = 0;
  for (let i = 0; i < entryCount; i++) {
    if (pos + 46 > cdBytes.byteLength || cdView.getUint32(pos, true) !== CD_SIG) {
      throw new Error(err('errCorruptZip'));
    }
    const flags = cdView.getUint16(pos + 8, true);
    const method = cdView.getUint16(pos + 10, true);
    const compSize = cdView.getUint32(pos + 20, true);
    const uncompSize = cdView.getUint32(pos + 24, true);
    const nameLen = cdView.getUint16(pos + 28, true);
    const extraLen = cdView.getUint16(pos + 30, true);
    const commentLen = cdView.getUint16(pos + 32, true);
    const lfhOffset = cdView.getUint32(pos + 42, true);
    if (pos + 46 + nameLen > cdBytes.byteLength) {
      throw new Error(err('errCorruptZip'));
    }
    const name = decodeZipFileName(cdBytes.subarray(pos + 46, pos + 46 + nameLen), flags).replace(
      /\\/g,
      '/',
    );
    entries.set(name.replace(/^\/+/, '').toLowerCase(), {
      name,
      method,
      compSize,
      uncompSize,
      lfhOffset,
    });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  async function readEntry(path) {
    const key = String(path || '').replace(/^\/+/, '').replace(/\\/g, '/').toLowerCase();
    const entry = entries.get(key);
    if (!entry) return null;
    if (entry.lfhOffset + 30 > size) throw new Error(err('errCorruptZip'));
    const lfhBuf = await blob.slice(entry.lfhOffset, entry.lfhOffset + 30).arrayBuffer();
    const lfhView = new DataView(lfhBuf);
    if (lfhView.getUint32(0, true) !== LFH_SIG) {
      throw new Error(err('errCorruptZip'));
    }
    const nLen = lfhView.getUint16(26, true);
    const eLen = lfhView.getUint16(28, true);
    const dataStart = entry.lfhOffset + 30 + nLen + eLen;
    if (dataStart + entry.compSize > size) throw new Error(err('errCorruptZip'));
    const compBuf = await blob.slice(dataStart, dataStart + entry.compSize).arrayBuffer();

    if (entry.method === 0) return new Uint8Array(compBuf);
    if (entry.method === 8) {
      const ds = new DecompressionStream('deflate-raw');
      const w = ds.writable.getWriter();
      const writePromise = w
        .write(new Uint8Array(compBuf))
        .then(() => w.close())
        .catch(() => {});

      const chunks = [];
      const r = ds.readable.getReader();
      let total = 0;
      try {
        while (true) {
          const { done, value } = await r.read();
          if (done) break;
          chunks.push(value);
          total += value.byteLength;
        }
      } finally {
        await writePromise;
      }

      const out = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        out.set(c, off);
        off += c.byteLength;
      }
      return out;
    }
    throw new Error(err('errUnsupportedZip', { m: entry.method }));
  }

  return { entries, readEntry };
}
