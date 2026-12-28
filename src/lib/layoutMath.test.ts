import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFontScale,
  computeLayoutMetrics,
  computeRestoredScrollTop,
  formatViewportSplitLabel,
} from './layoutMath';

test('computeLayoutMetrics switches cleanly across wide, split, and compact tiers', () => {
  const wide = computeLayoutMetrics(1440, 100);
  assert.equal(wide.tier, 'wide');
  assert.equal(wide.canDockToc, true);
  assert.equal(wide.compactToolbar, false);
  assert.equal(wide.sheetMaxWidth, 860);

  const split = computeLayoutMetrics(820, 100);
  assert.equal(split.tier, 'split');
  assert.equal(split.canDockToc, false);
  assert.ok(split.baseFontSize < wide.baseFontSize);
  assert.ok(split.horizontalPadding < wide.horizontalPadding);

  const compact = computeLayoutMetrics(460, 100);
  assert.equal(compact.tier, 'compact');
  assert.equal(compact.canDockToc, false);
  assert.equal(compact.compactToolbar, true);
  assert.equal(compact.sheetMaxWidth, 460);
});

test('clampFontScale enforces min and max bounds', () => {
  assert.equal(clampFontScale(50), 75);
  assert.equal(clampFontScale(110), 110);
  assert.equal(clampFontScale(220), 150);
});

test('computeRestoredScrollTop preserves exact paragraph offset after reflow', () => {
  // Paragraph started at 1200px, grew taller to 400px after narrowing, user was halfway through (0.5)
  const restored = computeRestoredScrollTop({
    blockTopRelativeToContainer: 1200,
    blockHeight: 400,
    offsetRatio: 0.5,
    readingLineOffsetPx: 40,
    maxScrollTop: 5000,
  });
  assert.equal(restored, 1360);

  // Clamps cleanly to 0 and maxScrollTop
  assert.equal(
    computeRestoredScrollTop({
      blockTopRelativeToContainer: 10,
      blockHeight: 20,
      offsetRatio: 0,
      readingLineOffsetPx: 40,
      maxScrollTop: 1000,
    }),
    0,
  );
});

test('formatViewportSplitLabel formats percentage and pixel width', () => {
  assert.equal(formatViewportSplitLabel(920, 1440), '64% · 920px');
});
