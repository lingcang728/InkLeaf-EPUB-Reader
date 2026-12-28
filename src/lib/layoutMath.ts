import type { LayoutMetrics, LayoutTier } from './epubTypes';

export const MIN_FONT_SCALE = 75;
export const MAX_FONT_SCALE = 150;
export const FONT_SCALE_STEP = 10;

export function clampFontScale(scale: number): number {
  return Math.max(MIN_FONT_SCALE, Math.min(MAX_FONT_SCALE, Math.round(scale)));
}

/**
 * Computes responsive reading metrics based on the actual reading viewport width.
 * Designed specifically for Chrome side-panel workflows (e.g., full page vs Ask Gemini squeezing left).
 */
export function computeLayoutMetrics(containerWidth: number, fontScalePercent: number): LayoutMetrics {
  const safeWidth = Math.max(280, Math.round(containerWidth));
  const scale = clampFontScale(fontScalePercent) / 100;

  let tier: LayoutTier;
  if (safeWidth >= 1020) {
    tier = 'wide';
  } else if (safeWidth >= 620) {
    tier = 'split';
  } else {
    tier = 'compact';
  }

  // Fluid horizontal padding that shrinks smoothly as the right side panel squeezes the viewport
  const horizontalPadding =
    tier === 'wide'
      ? Math.min(64, Math.round(safeWidth * 0.055))
      : tier === 'split'
        ? Math.max(24, Math.round(safeWidth * 0.048))
        : Math.max(16, Math.round(safeWidth * 0.04));

  // Optimal reading measure: capped cleanly on wide monitors, fluid 100% fill on squeezed viewports
  const sheetMaxWidth =
    tier === 'wide'
      ? 860
      : tier === 'split'
        ? Math.min(760, safeWidth - 24)
        : safeWidth;

  // Fluid typography compensation so narrow split panes remain balanced (20-28 CJK chars/line)
  const rawBaseFont =
    tier === 'wide'
      ? 17.5
      : tier === 'split'
        ? 16.5
        : safeWidth < 420
          ? 15
          : 15.75;

  const baseFontSize = Number((rawBaseFont * scale).toFixed(2));

  const lineHeight =
    tier === 'wide' ? 1.84 : tier === 'split' ? 1.78 : 1.7;

  const h1Scale =
    tier === 'wide' ? 1.9 : tier === 'split' ? 1.65 : 1.42;

  const h2Scale =
    tier === 'wide' ? 1.38 : tier === 'split' ? 1.28 : 1.2;

  return {
    tier,
    containerWidth: safeWidth,
    sheetMaxWidth,
    horizontalPadding,
    baseFontSize,
    lineHeight,
    h1Scale,
    h2Scale,
    canDockToc: safeWidth >= 1080,
    compactToolbar: safeWidth < 760,
  };
}

/**
 * Given a block element's updated offsetTop and height after a viewport resize reflow,
 * calculates the exact scrollTop that locks the user's original reading line in place.
 */
export function computeRestoredScrollTop(params: {
  blockTopRelativeToContainer: number;
  blockHeight: number;
  offsetRatio: number;
  readingLineOffsetPx: number;
  maxScrollTop: number;
}): number {
  const {
    blockTopRelativeToContainer,
    blockHeight,
    offsetRatio,
    readingLineOffsetPx,
    maxScrollTop,
  } = params;

  const clampedRatio = Math.max(0, Math.min(1, offsetRatio));
  const targetY =
    blockTopRelativeToContainer + blockHeight * clampedRatio - readingLineOffsetPx;

  return Math.max(0, Math.min(Math.max(0, maxScrollTop), Math.round(targetY)));
}

/**
 * Formats the split ratio badge text cleanly (e.g. "64% · 840px").
 */
export function formatViewportSplitLabel(readerWidth: number, totalWidth: number): string {
  const pct = totalWidth > 0 ? Math.round((readerWidth / totalWidth) * 100) : 100;
  return `${pct}% · ${Math.round(readerWidth)}px`;
}
