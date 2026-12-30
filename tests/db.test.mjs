import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBookPercent,
  pickNewerProgress,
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

test('sortBooksForShelf returns a sorted copy without mutating input', () => {
  const books = [
    { key: 'a', addedAt: 100, updatedAt: 100 },
    { key: 'b', addedAt: 200, updatedAt: 300 },
  ];
  const sorted = sortBooksForShelf(books);
  assert.deepEqual(
    sorted.map((b) => b.key),
    ['b', 'a'],
  );
  assert.equal(books[0].key, 'a');
});
