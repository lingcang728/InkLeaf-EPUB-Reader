// Local IndexedDB (3-store split: meta / toc / files) & localStorage progress dual-write.

export const DB_NAME = 'inkleaf-library-v2';
export const DB_VERSION = 2;
export const META_STORE = 'meta';
export const TOC_STORE = 'toc';
export const FILES_STORE = 'files';
export const LOCAL_PROGRESS_PREFIX = 'inkleaf-prog:';

let dbPromise = null;

export function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(TOC_STORE)) {
          db.createObjectStore(TOC_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(FILES_STORE)) {
          db.createObjectStore(FILES_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

export function idbGet(storeName, key) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      }),
  );
}

export function idbGetAllMeta() {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readonly');
        const req = tx.objectStore(META_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      }),
  );
}

export function idbPutMeta(meta) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(META_STORE, 'readwrite');
        tx.objectStore(META_STORE).put(meta);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export function idbSaveBook(meta, tocRecord, blob) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction([META_STORE, TOC_STORE, FILES_STORE], 'readwrite');
        tx.objectStore(META_STORE).put(meta);
        tx.objectStore(TOC_STORE).put(tocRecord);
        tx.objectStore(FILES_STORE).put({ key: meta.key, blob });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export function idbDeleteBook(key) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction([META_STORE, TOC_STORE, FILES_STORE], 'readwrite');
        tx.objectStore(META_STORE).delete(key);
        tx.objectStore(TOC_STORE).delete(key);
        tx.objectStore(FILES_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

export function readLocalProgress(key) {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function writeLocalProgress(key, progress) {
  try {
    localStorage.setItem(LOCAL_PROGRESS_PREFIX + key, JSON.stringify(progress));
  } catch {}
}

export function removeLocalProgress(key) {
  try {
    localStorage.removeItem(LOCAL_PROGRESS_PREFIX + key);
  } catch {}
}

export function pruneOrphanLocalProgress(validKeys) {
  try {
    const valid = new Set(validKeys || []);
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LOCAL_PROGRESS_PREFIX)) {
        const bookKey = k.slice(LOCAL_PROGRESS_PREFIX.length);
        if (!valid.has(bookKey)) toRemove.push(k);
      }
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch {}
}

export function pickNewerProgress(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return (b.updatedAt || 0) > (a.updatedAt || 0) ? b : a;
}

/**
 * Computes byte-weighted reading progress across chapters so short front-matter
 * pages (cover, copyright, TOC) do not distort the overall percentage.
 */
export function computeWeightedProgress(chapterSizes, chapterIndex, withinRatio = 0) {
  const ratio = Math.max(0, Math.min(1, Number(withinRatio) || 0));
  if (!Array.isArray(chapterSizes) || !chapterSizes.length) {
    return { overall: ratio, remainingBytes: 0, totalBytes: 0 };
  }
  const idx = Math.max(0, Math.min(chapterSizes.length - 1, chapterIndex || 0));
  let totalBytes = 0;
  let beforeBytes = 0;
  for (let i = 0; i < chapterSizes.length; i++) {
    const w = Math.max(256, Number(chapterSizes[i]) || 1024);
    if (i < idx) beforeBytes += w;
    totalBytes += w;
  }
  const currentWeight = Math.max(256, Number(chapterSizes[idx]) || 1024);
  const doneBytes = beforeBytes + currentWeight * ratio;
  const overall = totalBytes > 0 ? Math.max(0, Math.min(1, doneBytes / totalBytes)) : 0;
  return {
    overall,
    remainingBytes: Math.max(0, Math.round(totalBytes - doneBytes)),
    totalBytes,
  };
}

export function getBookPercent(meta) {
  if (!meta || !meta.progress) return 0;
  if (typeof meta.progress.percent === 'number') {
    return Math.max(0, Math.min(100, Math.round(meta.progress.percent)));
  }
  if (Array.isArray(meta.chapterSizes) && meta.chapterSizes.length) {
    const { overall } = computeWeightedProgress(
      meta.chapterSizes,
      meta.progress.chapterIndex || 0,
      meta.progress.scrollRatio || 0,
    );
    return Math.max(0, Math.min(100, Math.round(overall * 100)));
  }
  const total = meta.chapterCount || 1;
  const ch = meta.progress.chapterIndex || 0;
  const ratio = meta.progress.scrollRatio || 0;
  return Math.max(0, Math.min(100, Math.round(((ch + ratio) / total) * 100)));
}

export function getLastReadTimestamp(meta) {
  if (!meta) return 0;
  return Math.max(
    meta.lastReadAt || 0,
    (meta.progress && meta.progress.updatedAt) || 0,
  );
}

/**
 * Keeps actively read books at the top (sorted by lastReadAt desc), followed by
 * unread books sorted by addedAt desc, so batch-importing unread EPUBs never
 * evicts the book the user is currently reading.
 */
export function sortBooksForShelf(books) {
  return books.slice().sort((a, b) => {
    const readDiff = getLastReadTimestamp(b) - getLastReadTimestamp(a);
    if (readDiff !== 0) return readDiff;
    return (b.addedAt || b.updatedAt || 0) - (a.addedAt || a.updatedAt || 0);
  });
}

export function pickRecentBook(books) {
  if (!books || !books.length) return null;
  return sortBooksForShelf(books)[0];
}
