// Library JSON backup & restore (progress, highlights, notes, folder categories, preferences)
// and combined Markdown digest export.
import { buildBookNotesMarkdown } from './annotations.js';
import { pickNewerProgress } from './db.js';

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
