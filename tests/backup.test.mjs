import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_FORMAT,
  buildAllNotesMarkdown,
  buildLibraryBackupPayload,
  computeBackupMerge,
  extractFolderCategory,
} from '../docs/lib/backup.js';

test('extractFolderCategory preserves meaningful subfolder names cleanly', () => {
  assert.equal(extractFolderCategory('Book.epub'), '');
  assert.equal(extractFolderCategory('Library/Book.epub'), 'Library');
  assert.equal(extractFolderCategory('Library/Architecture/DDIA.epub'), 'Architecture');
  assert.equal(extractFolderCategory('Library/Tech/Systems/DDIA.epub'), 'Tech/Systems');
});

test('computeBackupMerge merges newer progress, deduplicates notes, and saves pending progress for unmatched books', () => {
  const existing = [
    {
      key: 'k1',
      title: 'Book One',
      fileName: 'one.epub',
      size: 1000,
      folder: '',
      progress: { chapterIndex: 0, percent: 10, updatedAt: 1000 },
      bookmarks: [{ id: 'bm-1', chapterIndex: 0, quote: 'Q1', note: 'Old note', createdAt: 100 }],
      lastReadAt: 1000,
    },
  ];
  const payload = buildLibraryBackupPayload(
    [
      {
        key: 'k1',
        title: 'Book One',
        fileName: 'one.epub',
        size: 1000,
        folder: 'Tech',
        progress: { chapterIndex: 2, percent: 60, updatedAt: 5000 },
        bookmarks: [
          { id: 'bm-1', chapterIndex: 0, quote: 'Q1', note: 'Updated note', createdAt: 100, updatedAt: 5000 },
          { id: 'bm-2', chapterIndex: 2, quote: 'Q2', note: 'New note', createdAt: 4000 },
        ],
        lastReadAt: 5000,
      },
      {
        key: 'k-unimported',
        title: 'Future Book',
        fileName: 'future.epub',
        size: 2000,
        progress: { chapterIndex: 1, percent: 30, updatedAt: 3000 },
        bookmarks: [],
      },
    ],
    { themeMode: 'sepia', fontScale: 120 },
  );

  assert.equal(payload.format, BACKUP_FORMAT);
  const res = computeBackupMerge(payload, existing);
  assert.equal(res.matchedBooks, 1);
  assert.equal(res.addedNotes, 1);
  assert.equal(res.unmatchedBooks, 1);
  assert.equal(res.updatedBooks[0].progress.percent, 60);
  assert.equal(res.updatedBooks[0].folder, 'Tech');
  assert.equal(res.updatedBooks[0].bookmarks.length, 2);
  assert.equal(
    res.updatedBooks[0].bookmarks.find((b) => b.id === 'bm-1').note,
    'Updated note',
  );
  assert.equal(res.pendingProgressEntries.length, 1);
  assert.equal(res.pendingProgressEntries[0].key, 'k-unimported');
  assert.equal(res.preferences.themeMode, 'sepia');
});

test('computeBackupMerge rejects malformed backup files', () => {
  assert.throws(() => computeBackupMerge({ foo: 'bar' }, []), /errInvalidBackup/);
});

test('buildAllNotesMarkdown combines only books that have bookmarks/notes', () => {
  const md = buildAllNotesMarkdown(
    [
      { title: 'Empty Book', bookmarks: [] },
      {
        title: 'Rich Book',
        bookmarks: [{ chapterIndex: 0, chapterTitle: 'Ch 1', quote: 'Hello', note: 'World', createdAt: 1 }],
      },
    ],
    'en',
  );
  assert.ok(md.includes('InkLeaf Reader — All Reading Notes'));
  assert.ok(md.includes('Rich Book'));
  assert.equal(md.includes('Empty Book'), false);
});
