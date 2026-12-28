import {
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
  Menu,
  Minus,
  Monitor,
  Moon,
  PanelRight,
  Plus,
  Sun,
  Type,
} from 'lucide-react';
import type { FontFamilyMode, ResolvedTheme, ThemeMode } from '../lib/epubTypes';

interface ReaderToolbarProps {
  bookTitle: string;
  chapterIndex: number;
  chapterCount: number;
  fontScale: number;
  fontFamily: FontFamilyMode;
  themeMode: ThemeMode;
  systemScheme: ResolvedTheme;
  tocOpen: boolean;
  splitPreviewOpen: boolean;
  compact: boolean;
  onToggleToc: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onResetZoom: () => void;
  onToggleFontFamily: () => void;
  onCycleTheme: () => void;
  onToggleSplitPreview: () => void;
  onTriggerOpenFile: () => void;
  onOpenExtensionModal: () => void;
}

export function ReaderToolbar({
  bookTitle,
  chapterIndex,
  chapterCount,
  fontScale,
  fontFamily,
  themeMode,
  systemScheme,
  tocOpen,
  splitPreviewOpen,
  compact,
  onToggleToc,
  onPrevChapter,
  onNextChapter,
  onZoomOut,
  onZoomIn,
  onResetZoom,
  onToggleFontFamily,
  onCycleTheme,
  onToggleSplitPreview,
  onTriggerOpenFile,
  onOpenExtensionModal,
}: ReaderToolbarProps) {
  const themeLabel =
    themeMode === 'dark'
      ? '深色'
      : themeMode === 'light'
        ? '浅色'
        : systemScheme === 'dark'
          ? '系统·深'
          : '系统·浅';

  const ThemeIcon =
    themeMode === 'dark' ? Moon : themeMode === 'light' ? Sun : Monitor;

  const themeTooltip = `当前主题：${themeLabel}（检测到系统偏好：${
    systemScheme === 'dark' ? '深色模式' : '浅色模式'
  }，点击切换）`;

  return (
    <header
      className="h-12 shrink-0 bg-white dark:bg-[#202124] border-b border-zinc-200 dark:border-white/[0.09] px-2.5 sm:px-3.5 flex items-center justify-between gap-2 select-none z-30"
      aria-label="阅读器工具栏"
    >
      {/* Left: TOC Toggle + Document Title */}
      <div className="flex items-center gap-2 min-w-0 shrink">
        <button
          type="button"
          onClick={onToggleToc}
          aria-label="切换目录"
          aria-expanded={tocOpen}
          title="目录"
          className={`h-8 w-8 inline-flex items-center justify-center rounded-md transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
            tocOpen
              ? 'bg-zinc-200/80 dark:bg-white/14 text-zinc-900 dark:text-white'
              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10'
          }`}
        >
          <Menu className="w-4 h-4" />
        </button>

        <span
          className="text-[13px] font-medium text-zinc-800 dark:text-zinc-100 truncate max-w-[110px] sm:max-w-[200px] lg:max-w-[280px]"
          title={bookTitle}
        >
          {bookTitle}
        </span>
      </div>

      {/* Center: Chapter Stepper + Zoom + Font */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onPrevChapter}
          disabled={chapterIndex <= 0}
          aria-label="上一章"
          title="上一章（←）"
          className="h-8 w-7 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span
          className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300 px-1 whitespace-nowrap"
          aria-label={`当前第 ${chapterIndex + 1} 章，共 ${chapterCount} 章`}
        >
          {chapterCount > 0 ? `${chapterIndex + 1} / ${chapterCount}` : '0 / 0'}
        </span>

        <button
          type="button"
          onClick={onNextChapter}
          disabled={chapterIndex >= chapterCount - 1}
          aria-label="下一章"
          title="下一章（→）"
          className="h-8 w-7 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        <span
          aria-hidden="true"
          className="hidden sm:inline-block h-4 w-px bg-zinc-200 dark:bg-white/12 mx-1.5"
        />

        <div className="hidden sm:flex items-center gap-0.5">
          <button
            type="button"
            onClick={onZoomOut}
            aria-label="缩小字号"
            title="缩小字号"
            className="h-8 w-7 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onResetZoom}
            aria-label={`当前字号缩放 ${fontScale}%，点击重置为 100%`}
            title="点击重置为 100%"
            className="h-7 px-2 rounded bg-zinc-100 dark:bg-white/[0.08] text-xs font-mono tabular-nums text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-white/14 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            {fontScale}%
          </button>

          <button
            type="button"
            onClick={onZoomIn}
            aria-label="放大字号"
            title="放大字号"
            className="h-8 w-7 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {!compact && (
          <button
            type="button"
            onClick={onToggleFontFamily}
            aria-label={`切换字体，当前为${fontFamily === 'sans' ? '无衬线' : '衬线'}`}
            title={`字体：${fontFamily === 'sans' ? '无衬线（点击切衬线）' : '衬线（点击切无衬线）'}`}
            className="hidden md:inline-flex h-8 px-2 items-center gap-1 rounded-md text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Type className="w-3.5 h-3.5" />
            <span>{fontFamily === 'sans' ? '黑体' : '宋体'}</span>
          </button>
        )}
      </div>

      {/* Right: Theme Detection Switch + Squeeze Tester + Open EPUB + Export Chrome Extension */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onCycleTheme}
          aria-label={`切换主题模式，当前为${themeLabel}`}
          title={themeTooltip}
          className="h-8 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <ThemeIcon className="w-3.5 h-3.5" />
          {!compact && <span className="hidden lg:inline">{themeLabel}</span>}
        </button>

        <button
          type="button"
          onClick={onToggleSplitPreview}
          aria-label="切换右侧 Ask Gemini 分屏挤压模拟"
          aria-pressed={splitPreviewOpen}
          title="模拟右侧 Ask Gemini 挤压视口"
          className={`h-8 px-2 inline-flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
            splitPreviewOpen
              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/35'
              : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 border border-transparent'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          {!compact && <span className="hidden md:inline">分屏模拟</span>}
        </button>

        <button
          type="button"
          onClick={onTriggerOpenFile}
          aria-label="打开本地 EPUB 文件"
          title="打开本地 .epub 文件（也支持直接拖入窗口）"
          className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>{compact ? '打开' : '打开 EPUB'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExtensionModal}
          aria-label="导出 Chrome 插件包"
          title="下载可直接加载到 chrome://extensions/ 的最小 EPUB 插件包"
          className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{compact ? '插件' : '导出插件'}</span>
        </button>
      </div>
    </header>
  );
}
