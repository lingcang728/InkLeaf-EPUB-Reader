import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBookPercent,
  pickNewerProgress,
  pickRecentBook,
  sortBooksForShelf,
  stripLegacyHeavyMeta,
} from '../docs/lib/db.js';

test('pickNewerProgress keeps the record with the newest updatedAt timestamp', () => {
  const older = { chapterIndex: 1, updatedAt: 1000 };
  const newer = { chapterIndex: 3, updatedAt: 2000 };
  assert.equal(pickNewerProgress(older, newer), newer);
  assert.equal(pickNewerProgress(newer, older), newer);
  assert.equal(pickNewerProgress(null, older), older);
  assert.equal(pickNewerProgress(older, null), older);
});

test('getBookPercent computes clamped reading percentage', () => {
  assert.equal(getBookPercent({ chapterCount: 10, progress: null }), 0);
  assert.equal(getBookPercent({ chapterCount: 10, progress: { percent: 42 } }), 42);
  assert.equal(getBookPercent({ chapterCount: 10, progress: { percent: 150 } }), 100);
  assert.equal(
    getBookPercent({ chapterCount: 4, progress: { chapterIndex: 1, scrollRatio: 0.5 } }),
    38,
  );
});

test('stripLegacyHeavyMeta removes embedded chapters and toc without mutating input', () => {
  const raw = { key: 'k1', title: 'Book', chapters: [{}], toc: [{}] };
  const cleaned = stripLegacyHeavyMeta(raw);
  assert.equal('chapters' in cleaned, false);
  assert.equal('toc' in cleaned, false);
  assert.equal(Array.isArray(raw.chapters), true);
});

test('sortBooksForShelf and pickRecentBook keep read books above newly imported unread books', () => {
  const books = [
    { key: 'read-old', addedAt: 100, lastReadAt: 500, updatedAt: 500 },
    { key: 'unread-new-1', addedAt: 2000, lastReadAt: 0, updatedAt: 2000 },
    { key: 'unread-new-2', addedAt: 3000, lastReadAt: 0, updatedAt: 3000 },
  ];
  const sorted = sortBooksForShelf(books);
  assert.deepEqual(
    sorted.map((b) => b.key),
    ['read-old', 'unread-new-2', 'unread-new-1'],
  );
  assert.equal(pickRecentBook(books).key, 'read-old');
  assert.equal(books[0].key, 'read-old');
});
