import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CSSProperties, MouseEvent, RefObject } from 'react';
import type { EpubChapter, FontFamilyMode, LayoutMetrics } from '../lib/epubTypes';

interface EpubCanvasProps {
  onViewportMount: (el: HTMLDivElement | null) => void;
  contentRef: RefObject<HTMLDivElement | null>;
  bookTitle: string;
  chapter: EpubChapter;
  chapterIndex: number;
  chapterCount: number;
  metrics: LayoutMetrics;
  fontFamily: FontFamilyMode;
  scrollProgress: number;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onInternalLinkClick: (href: string) => void;
}

export function EpubCanvas({
  onViewportMount,
  contentRef,
  bookTitle,
  chapter,
  chapterIndex,
  chapterCount,
  metrics,
  fontFamily,
  scrollProgress,
  onPrevChapter,
  onNextChapter,
  onInternalLinkClick,
}: EpubCanvasProps) {
  const isCompact = metrics.tier === 'compact';

  const sheetStyle: CSSProperties = {
    maxWidth: `${metrics.sheetMaxWidth}px`,
    paddingLeft: `${metrics.horizontalPadding}px`,
    paddingRight: `${metrics.horizontalPadding}px`,
    ['--reader-font-size' as string]: `${metrics.baseFontSize}px`,
    ['--reader-line-height' as string]: String(metrics.lineHeight),
    ['--reader-h1-scale' as string]: String(metrics.h1Scale),
    ['--reader-h2-scale' as string]: String(metrics.h2Scale),
  };

  const handleContentClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest('a');
    if (!anchor) return;

    const href = anchor.getAttribute('href');
    if (!href) return;
    if (/^https?:\/\//i.test(href)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
      return;
    }

    event.preventDefault();
    onInternalLinkClick(href);
  };

  return (
    <div className="relative flex-1 min-w-0 h-full flex flex-col bg-zinc-100 dark:bg-[#17181b]">
      {/* Subtle 2px reading progress hairline (visible once scrolling begins) */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-transparent shrink-0 overflow-hidden"
      >
        <div
          className="h-full bg-sky-500/75 dark:bg-sky-400/70 transition-[transform,opacity] duration-150 origin-left"
          style={{
            transform: `scaleX(${scrollProgress})`,
            opacity: scrollProgress > 0.005 ? 1 : 0,
          }}
        />
      </div>

      <main
        ref={onViewportMount}
        data-testid="reader-viewport"
        className={`flex-1 min-w-0 overflow-y-auto overflow-x-hidden reader-scroll ${
          isCompact ? 'px-0 py-0' : 'px-3 sm:px-5 py-4 sm:py-6'
        }`}
      >
        <article
          data-testid="epub-sheet"
          style={sheetStyle}
          className={`mx-auto w-full bg-white dark:bg-[#0b0b0d] transition-[padding] duration-150 ${
            isCompact
              ? 'min-h-full py-6 border-y border-zinc-200/80 dark:border-white/[0.06]'
              : 'min-h-[calc(100vh-112px)] py-9 sm:py-11 rounded-md border border-zinc-200/90 dark:border-white/[0.08] shadow-xs dark:shadow-none'
          }`}
        >
          {/* Quiet running header matching Chrome dark reading sheet */}
          <div className="flex items-center justify-between gap-4 text-[11px] text-zinc-400 dark:text-zinc-500 mb-7 select-none">
            <span className="truncate">{bookTitle}</span>
            <span className="font-mono tabular-nums shrink-0">
              {chapterIndex + 1} / {chapterCount}
            </span>
          </div>

          {/* Native top-level DOM prose — fully selectable by Chrome Ask Gemini */}
          <div
            ref={contentRef}
            data-testid="epub-prose"
            data-font={fontFamily}
            onClick={handleContentClick}
            className="epub-prose"
            dangerouslySetInnerHTML={{ __html: chapter.html }}
          />

          {/* Chapter pagination footer */}
          <footer className="mt-14 pt-6 border-t border-zinc-200 dark:border-white/[0.1] flex items-center justify-between gap-4 select-none">
            <button
              type="button"
              onClick={onPrevChapter}
              disabled={chapterIndex <= 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-30 disabled:pointer-events-none transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>上一章</span>
            </button>

            <span className="text-xs font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
              第 {chapterIndex + 1} / {chapterCount} 章
            </span>

            <button
              type="button"
              onClick={onNextChapter}
              disabled={chapterIndex >= chapterCount - 1}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-30 disabled:pointer-events-none transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <span>下一章</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </footer>
        </article>
      </main>
    </div>
  );
}
