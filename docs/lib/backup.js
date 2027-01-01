// Library JSON backup & restore (progress, highlights, notes, folder categories, preferences)
// and combined Markdown digest export.
import { buildBookNotesMarkdown } from './annotations.js';
import { idbPutMeta, pickNewerProgress, writeLocalProgress } from './db.js';

export const BACKUP_FORMAT = 'inkleaf-backup';
export const BACKUP_VERSION = 1;

/**
 * Extracts a clean subfolder category from a dropped/selected relative file path.
 * e.g. "Library/Architecture/DDIA.epub" -> "Architecture"
 *      "Library/Tech/Systems/Book.epub" -> "Tech/Systems"
 *      "Library/Book.epub" -> "Library"
 *      "Book.epub" -> ""
 */
export function extractFolderCategory(relPath) {
  const normalized = String(relPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length <= 1) return '';
  if (parts.length === 2) return parts[0];
  return parts.slice(1, -1).join('/');
}

export function buildLibraryBackupPayload(books, preferences = {}) {
  const leanBooks = (books || []).map((b) => ({
    key: b.key,
    title: b.title || '',
    author: b.author || '',
    fileName: b.fileName || '',
    size: b.size || 0,
    folder: b.folder || '',
    progress: b.progress || null,
    bookmarks: Array.isArray(b.bookmarks) ? b.bookmarks : [],
    addedAt: b.addedAt || 0,
    lastReadAt: b.lastReadAt || 0,
    updatedAt: b.updatedAt || 0,
  }));
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    preferences,
    books: leanBooks,
  };
}

function mergeBookmarkLists(localList, incomingList) {
  const byId = new Map();
  const seenContent = new Set();

  function contentSig(bm) {
    return `${bm.chapterIndex || 0}::${(bm.exactText || bm.quote || '').trim()}::${(bm.note || '').trim()}`;
  }

  for (const bm of localList || []) {
    if (!bm || !bm.id) continue;
    byId.set(bm.id, { ...bm });
    seenContent.add(contentSig(bm));
  }

  let addedCount = 0;
  for (const bm of incomingList || []) {
    if (!bm || !bm.id) continue;
    const existing = byId.get(bm.id);
    if (existing) {
      const incTs = bm.updatedAt || bm.createdAt || 0;
      const curTs = existing.updatedAt || existing.createdAt || 0;
      if (incTs > curTs) {
        byId.set(bm.id, { ...existing, ...bm });
      }
      continue;
    }
    const sig = contentSig(bm);
    if (seenContent.has(sig)) continue;
    byId.set(bm.id, { ...bm });
    seenContent.add(sig);
    addedCount += 1;
  }

  const merged = Array.from(byId.values()).sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  );
  return { merged, addedCount };
}

/**
 * Validates and merges a JSON backup payload into the current local library metadata.
 * Never deletes local books; merges newer progress, deduplicates highlights/notes, and
 * records unmatched books so their progress can auto-restore when re-imported later.
 */
export function computeBackupMerge(rawPayload, existingBooks) {
  if (!rawPayload || typeof rawPayload !== 'object' || rawPayload.format !== BACKUP_FORMAT) {
    throw new Error('errInvalidBackup');
  }
  const incomingBooks = Array.isArray(rawPayload.books) ? rawPayload.books : [];
  const byKey = new Map();
  const byFileSig = new Map();
  for (const b of existingBooks || []) {
    byKey.set(b.key, b);
    if (b.fileName && b.size) {
      byFileSig.set(b.fileName.toLowerCase() + '::' + b.size, b);
    }
  }

  const updatedBooks = [];
  const pendingProgressEntries = [];
  let matchedBooks = 0;
  let addedNotes = 0;
  let unmatchedBooks = 0;

  for (const inc of incomingBooks) {
    if (!inc || !inc.key) continue;
    const local =
      byKey.get(inc.key) ||
      (inc.fileName && inc.size
        ? byFileSig.get(inc.fileName.toLowerCase() + '::' + inc.size)
        : null);

    if (!local) {
      unmatchedBooks += 1;
      if (inc.progress) {
        pendingProgressEntries.push({ key: inc.key, progress: inc.progress });
      }
      continue;
    }

    matchedBooks += 1;
    const next = { ...local };
    const mergedProg = pickNewerProgress(local.progress, inc.progress);
    if (mergedProg) {
      next.progress = mergedProg;
      if ((mergedProg.updatedAt || 0) > (next.lastReadAt || 0)) {
        next.lastReadAt = mergedProg.updatedAt;
      }
    }
    if ((inc.lastReadAt || 0) > (next.lastReadAt || 0)) {
      next.lastReadAt = inc.lastReadAt;
    }
    if (!next.folder && inc.folder) {
      next.folder = inc.folder;
    }
    const { merged, addedCount } = mergeBookmarkLists(local.bookmarks, inc.bookmarks);
    next.bookmarks = merged;
    addedNotes += addedCount;
    next.updatedAt = Date.now();
    updatedBooks.push(next);
  }

  return {
    updatedBooks,
    pendingProgressEntries,
    preferences:
      rawPayload.preferences && typeof rawPayload.preferences === 'object'
        ? rawPayload.preferences
        : null,
    matchedBooks,
    addedNotes,
    unmatchedBooks,
  };
}

/**
 * Exports all books that contain highlights or saved spots into one combined Markdown digest.
 */
export function buildAllNotesMarkdown(books, lang = 'zh') {
  const isZh = lang === 'zh';
  const withNotes = (books || []).filter(
    (b) => Array.isArray(b.bookmarks) && b.bookmarks.length > 0,
  );
  if (!withNotes.length) return '';
  const dateStr = new Date().toISOString().slice(0, 10);
  const header = isZh
    ? `# 墨叶阅读 · 全部笔记汇总（${dateStr}）\n\n共 ${withNotes.length} 本书\n\n`
    : `# InkLeaf Reader — All Reading Notes (${dateStr})\n\n${withNotes.length} books\n\n`;
  return header + withNotes.map((b) => buildBookNotesMarkdown(b, lang)).join('\n');
}

function formatStorageBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

export function createDataModalController({
  state,
  els,
  t,
  showToast,
  downloadTextFile,
  applyRestoredPreferences,
  loadLibraryMeta,
  onLibraryChanged,
}) {
  async function refreshStorageInfo() {
    if (!els.dataStorageText) return;
    els.dataStorageText.textContent = t('dataStorageReading');
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        els.dataStorageText.textContent = t('dataStorageUsage', {
          used: formatStorageBytes(est.usage || 0),
          quota: formatStorageBytes(est.quota || 0),
        });
      } catch {
        els.dataStorageText.textContent = t('dataStorageUnavailable');
      }
    } else {
      els.dataStorageText.textContent = t('dataStorageUnavailable');
    }

    if (navigator.storage && navigator.storage.persisted) {
      try {
        const persisted = await navigator.storage.persisted();
        els.dataPersistText.textContent = persisted
          ? t('dataPersistGranted')
          : t('dataPersistDefault');
        els.btnEnablePersist.hidden = persisted || !navigator.storage.persist;
      } catch {
        els.dataPersistText.textContent = '';
        els.btnEnablePersist.hidden = true;
      }
    } else {
      els.dataPersistText.textContent = '';
      els.btnEnablePersist.hidden = true;
    }
  }

  function open() {
    els.dataModal.hidden = false;
    refreshStorageInfo();
  }

  function close() {
    els.dataModal.hidden = true;
  }

  if (els.btnDataShelf) els.btnDataShelf.addEventListener('click', open);
  if (els.btnDataClose) els.btnDataClose.addEventListener('click', close);
  if (els.dataModal) {
    els.dataModal.addEventListener('click', (e) => {
      if (e.target === els.dataModal) close();
    });
  }
  if (els.btnEnablePersist) {
    els.btnEnablePersist.addEventListener('click', async () => {
      if (!navigator.storage || !navigator.storage.persist) return;
      const ok = await navigator.storage.persist().catch(() => false);
      showToast(ok ? t('toastPersistGranted') : t('toastPersistDenied'), 4200);
      refreshStorageInfo();
    });
  }
  if (els.btnExportBackup) {
    els.btnExportBackup.addEventListener('click', () => {
      const payload = buildLibraryBackupPayload(state.books, {
        themeMode: state.themeMode,
        fontFamily: state.fontFamily,
        fontScale: state.fontScale,
        lineHeightMode: state.lineHeightMode,
        pageWidthMode: state.pageWidthMode,
        imgMode: state.imgMode,
      });
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        `inkleaf-backup-${dateStr}.json`,
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8',
      );
      showToast(t('toastBackupExported', { n: state.books.length }));
    });
  }
  if (els.btnExportAllNotes) {
    els.btnExportAllNotes.addEventListener('click', () => {
      const md = buildAllNotesMarkdown(state.books, state.lang);
      if (!md) {
        showToast(t('toastNoLibraryNotes'));
        return;
      }
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadTextFile(`inkleaf-all-notes-${dateStr}.md`, md);
      showToast(t('toastAllNotesExported'));
    });
  }
  if (els.btnImportBackup) {
    els.btnImportBackup.addEventListener('click', () => els.backupFileInput?.click());
  }
  if (els.backupFileInput) {
    els.backupFileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const res = computeBackupMerge(parsed, state.books);
        for (const rec of res.updatedBooks) {
          await idbPutMeta(rec);
          if (rec.progress) writeLocalProgress(rec.key, rec.progress);
        }
        for (const pending of res.pendingProgressEntries) {
          writeLocalProgress(pending.key, pending.progress);
        }
        if (res.preferences && applyRestoredPreferences) {
          applyRestoredPreferences(res.preferences);
        }
        await loadLibraryMeta();
        if (onLibraryChanged) onLibraryChanged();
        close();
        showToast(
          res.unmatchedBooks > 0
            ? t('toastBackupRestoredUnmatched', {
                matched: res.matchedBooks,
                notes: res.addedNotes,
                unmatched: res.unmatchedBooks,
              })
            : t('toastBackupRestored', {
                matched: res.matchedBooks,
                notes: res.addedNotes,
              }),
          5500,
        );
      } catch {
        showToast(t('errInvalidBackup'), 4500);
      }
    });
  }

  return { open, close };
}

