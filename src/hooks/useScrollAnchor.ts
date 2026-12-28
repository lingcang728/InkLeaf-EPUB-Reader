import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { ReadingAnchor } from '../lib/epubTypes';
import { computeRestoredScrollTop } from '../lib/layoutMath';

const READING_LINE_OFFSET_PX = 40;

/**
 * Observes the reading viewport width via ResizeObserver and locks the user's
 * current paragraph reading position across responsive reflows (e.g. when Chrome's
 * Ask Gemini side panel pushes the viewport narrower) and font-size changes.
 */
export function useScrollAnchor(
  viewportEl: HTMLElement | null,
  contentRef: RefObject<HTMLElement | null>,
  chapterKey: string,
  fontScale: number,
) {
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [activeBlockId, setActiveBlockId] = useState<string>('');

  const anchorRef = useRef<ReadingAnchor | null>(null);
  const isRestoringRef = useRef<boolean>(false);
  const lastWidthRef = useRef<number>(0);

  const captureAnchor = useCallback(() => {
    const viewport = viewportEl;
    const content = contentRef.current;
    if (!viewport || !content) return;

    const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    const fallbackScrollRatio = maxScroll > 0 ? viewport.scrollTop / maxScroll : 0;
    setScrollProgress(Math.max(0, Math.min(1, fallbackScrollRatio)));

    const blocks = content.querySelectorAll<HTMLElement>('[data-block-id]');
    if (blocks.length === 0) return;

    const vpRect = viewport.getBoundingClientRect();
    const readLineY = vpRect.top + READING_LINE_OFFSET_PX;

    for (const block of blocks) {
      const rect = block.getBoundingClientRect();
      if (rect.bottom >= readLineY) {
        const blockId = block.dataset.blockId || '';
        const offsetRatio =
          rect.height > 0
            ? Math.max(0, Math.min(1, (readLineY - rect.top) / rect.height))
            : 0;
        anchorRef.current = {
          blockId,
          offsetRatio,
          fallbackScrollRatio,
        };
        setActiveBlockId(blockId);
        return;
      }
    }
  }, [viewportEl, contentRef]);

  const restoreAnchor = useCallback(() => {
    const viewport = viewportEl;
    const content = contentRef.current;
    const anchor = anchorRef.current;
    if (!viewport || !content || !anchor) return;

    const target = content.querySelector<HTMLElement>(
      `[data-block-id="${CSS.escape(anchor.blockId)}"]`,
    );
    const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);

    isRestoringRef.current = true;
    if (target) {
      const vpRect = viewport.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const blockTopRelativeToContainer =
        targetRect.top - vpRect.top + viewport.scrollTop;

      viewport.scrollTop = computeRestoredScrollTop({
        blockTopRelativeToContainer,
        blockHeight: targetRect.height,
        offsetRatio: anchor.offsetRatio,
        readingLineOffsetPx: READING_LINE_OFFSET_PX,
        maxScrollTop,
      });
    } else if (maxScrollTop > 0) {
      viewport.scrollTop = Math.round(anchor.fallbackScrollRatio * maxScrollTop);
    }

    requestAnimationFrame(() => {
      isRestoringRef.current = false;
    });
  }, [viewportEl, contentRef]);

  // Reset anchor & scroll position when switching chapters
  useEffect(() => {
    anchorRef.current = null;
    setScrollProgress(0);
    setActiveBlockId('');
    if (viewportEl) {
      viewportEl.scrollTop = 0;
    }
    const id = requestAnimationFrame(() => {
      captureAnchor();
    });
    return () => cancelAnimationFrame(id);
  }, [chapterKey, viewportEl, captureAnchor]);

  // Track scroll position cleanly
  useEffect(() => {
    if (!viewportEl) return;

    let rafId = 0;
    const onScroll = () => {
      if (isRestoringRef.current) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(captureAnchor);
    };

    viewportEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      viewportEl.removeEventListener('scroll', onScroll);
    };
  }, [viewportEl, captureAnchor]);

  // Observe container width changes (both real window resize and side-panel squeeze)
  useEffect(() => {
    if (!viewportEl) return;

    const updateWidth = (rawWidth: number) => {
      const nextWidth = Math.round(rawWidth);
      if (nextWidth > 0 && nextWidth !== lastWidthRef.current) {
        lastWidthRef.current = nextWidth;
        setContainerWidth(nextWidth);
      }
    };

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateWidth(entry.contentRect.width);
      }
    });

    ro.observe(viewportEl);
    updateWidth(viewportEl.clientWidth);

    return () => ro.disconnect();
  }, [viewportEl]);

  // Immediately restore anchor in layout phase whenever width or fontScale triggers reflow
  useLayoutEffect(() => {
    if (anchorRef.current) {
      restoreAnchor();
    }
  }, [containerWidth, fontScale, restoreAnchor]);

  return {
    containerWidth,
    scrollProgress,
    activeBlockId,
    captureAnchor,
  };
}
