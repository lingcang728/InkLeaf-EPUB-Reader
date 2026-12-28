import { X } from 'lucide-react';
import type { EpubTocItem } from '../lib/epubTypes';

interface TocSidebarProps {
  open: boolean;
  docked: boolean;
  bookTitle: string;
  author: string;
  toc: EpubTocItem[];
  activeChapterIndex: number;
  onSelectItem: (item: EpubTocItem) => void;
  onClose: () => void;
}

export function TocSidebar({
  open,
  docked,
  bookTitle,
  author,
  toc,
  activeChapterIndex,
  onSelectItem,
  onClose,
}: TocSidebarProps) {
  if (!open) return null;

  const sidebarClasses = docked
    ? 'w-68 shrink-0 h-full bg-white dark:bg-[#1c1d20] border-r border-zinc-200 dark:border-white/[0.09] flex flex-col z-10'
    : 'absolute inset-y-0 left-0 w-72 max-w-[85%] bg-white dark:bg-[#1c1d20] border-r border-zinc-200 dark:border-white/[0.1] shadow-2xl flex flex-col z-30';

  return (
    <>
      {!docked && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="absolute inset-0 bg-black/50 z-20 transition-opacity"
        />
      )}

      <aside className={sidebarClasses} aria-label="电子书目录">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-white/[0.08] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              目录
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {author ? `${bookTitle} · ${author}` : bookTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭目录"
            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto reader-scroll p-2 space-y-0.5">
          {toc.map((item) => {
            const isActive = item.chapterIndex === activeChapterIndex;
            const indentPx = Math.min(item.depth, 3) * 14;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectItem(item)}
                style={{ paddingLeft: `${12 + indentPx}px` }}
                className={`w-full text-left pr-3 py-2 rounded-md text-[13px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  isActive
                    ? 'bg-sky-500/12 text-zinc-950 dark:text-white font-medium'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/[0.06] hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="line-clamp-2">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-white/[0.08] text-[11px] text-zinc-500 dark:text-zinc-400">
          {docked ? '宽屏停靠模式' : '窄屏自动悬浮，不挤压正文'}
        </div>
      </aside>
    </>
  );
}
