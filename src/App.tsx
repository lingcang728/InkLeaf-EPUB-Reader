import { AlertCircle, BookOpen, Upload, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { EpubCanvas } from './components/EpubCanvas';
import { ExtensionModal } from './components/ExtensionModal';
import { ReaderToolbar } from './components/ReaderToolbar';
import { SplitSqueezePanel } from './components/SplitSqueezePanel';
import { TocSidebar } from './components/TocSidebar';
import { useColorScheme } from './hooks/useColorScheme';
import { useScrollAnchor } from './hooks/useScrollAnchor';
import { loadEpubFromBuffer, revokeEpubUrls } from './lib/epubLoader';
import { resolveEpubPath } from './lib/epubSanitizer';
import type { EpubBook, EpubTocItem, FontFamilyMode } from './lib/epubTypes';
import {
  clampFontScale,
  computeLayoutMetrics,
  FONT_SCALE_STEP,
} from './lib/layoutMath';
import { buildSampleEpubBuffer } from './lib/sampleEpub';

export default function App() {
  const { themeMode, systemScheme, cycleThemeMode } = useColorScheme();

  const [book, setBook] = useState<EpubBook | null>(null);
  const [chapterIndex, setChapterIndex] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const [tocOpen, setTocOpen] = useState<boolean>(false);
  const [fontScale, setFontScale] = useState<number>(100);
  const [fontFamily, setFontFamily] = useState<FontFamilyMode>('sans');

  // Optional right-side Ask Gemini squeeze preview — starts OFF so reader occupies 100% full width
  const [splitPreviewOpen, setSplitPreviewOpen] = useState<boolean>(false);
  const [panelRatio, setPanelRatio] = useState<number>(0.34);
  const [windowWidth, setWindowWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const [selectedText, setSelectedText] = useState<string>('');

  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [extensionModalOpen, setExtensionModalOpen] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<EpubBook | null>(null);

  // Track window width for split-panel pixel math
  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Live native DOM selection listener (proves top-level window.getSelection() works for Chrome Ask Gemini)
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (text) {
        setSelectedText(text.slice(0, 600));
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  // Load built-in real EPUB 3 sample book through the exact same parser pipeline on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const buffer = await buildSampleEpubBuffer();
        const parsed = await loadEpubFromBuffer(
          buffer,
          '置身长文 · Chrome EPUB 深色阅读原型.epub',
          { isSample: true },
        );
        if (cancelled) {
          revokeEpubUrls(parsed);
          return;
        }
        bookRef.current = parsed;
        setBook(parsed);
        setChapterIndex(0);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : '加载示例 EPUB 失败，请手动选择本地文件。',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      revokeEpubUrls(bookRef.current);
      bookRef.current = null;
    };
  }, []);

  const currentChapter = book?.chapters[chapterIndex] ?? null;
  const chapterKey = `${book?.fileName ?? 'empty'}:${chapterIndex}`;

  const { containerWidth, scrollProgress } = useScrollAnchor(
    viewportEl,
    contentRef,
    chapterKey,
    fontScale,
  );

  const metrics = useMemo(
    () => computeLayoutMetrics(containerWidth, fontScale),
    [containerWidth, fontScale],
  );

  // Open a local .epub File
  const openEpubFile = useCallback(async (file: File) => {
    setErrorMessage('');
    if (!/\.epub$/i.test(file.name) && file.type !== 'application/epub+zip') {
      setErrorMessage(`「${file.name}」不是 .epub 电子书文件，请选择有效的 EPUB 文件。`);
      return;
    }

    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await loadEpubFromBuffer(buffer, file.name, { isSample: false });
      revokeEpubUrls(bookRef.current);
      bookRef.current = parsed;
      setBook(parsed);
      setChapterIndex(0);
      setSelectedText('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '解析 EPUB 失败，请确认文件未损坏或未加密。',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void openEpubFile(file);
    }
    event.target.value = '';
  };

  // Drag-and-drop local .epub anywhere on the window
  useEffect(() => {
    let dragDepth = 0;

    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragDepth += 1;
      setIsDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setIsDraggingFile(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepth = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void openEpubFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [openEpubFile]);

  const goToChapter = useCallback(
    (index: number, fragment?: string) => {
      if (!book) return;
      const clamped = Math.max(0, Math.min(book.chapters.length - 1, index));
      setChapterIndex(clamped);

      if (fragment) {
        requestAnimationFrame(() => {
          const el = contentRef.current?.querySelector<HTMLElement>(
            `#${CSS.escape(fragment)}`,
          );
          el?.scrollIntoView({ behavior: 'auto', block: 'start' });
        });
      }
    },
    [book],
  );

  // Keyboard shortcuts: Left/Right arrows for chapters, +/- for zoom
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (extensionModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft' && !e.altKey && !e.metaKey && !e.ctrlKey) {
        if (chapterIndex > 0) goToChapter(chapterIndex - 1);
      } else if (e.key === 'ArrowRight' && !e.altKey && !e.metaKey && !e.ctrlKey) {
        if (book && chapterIndex < book.chapters.length - 1) {
          goToChapter(chapterIndex + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [book, chapterIndex, extensionModalOpen, goToChapter]);

  const handleSelectTocItem = (item: EpubTocItem) => {
    goToChapter(item.chapterIndex, item.fragment);
    if (!metrics.canDockToc) {
      setTocOpen(false);
    }
  };

  const handleInternalLinkClick = (href: string) => {
    if (!book || !currentChapter) return;
    const [rawPath, fragment] = href.split('#');
    if (!rawPath && fragment) {
      const target = contentRef.current?.querySelector<HTMLElement>(
        `#${CSS.escape(fragment)}`,
      );
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const resolved = resolveEpubPath(currentChapter.href, rawPath).toLowerCase();
    const targetIdx = book.chapters.findIndex(
      (ch) => ch.href.toLowerCase() === resolved,
    );
    if (targetIdx !== -1) {
      goToChapter(targetIdx, fragment);
    }
  };

  // Dragging the split-squeeze simulator divider
  const handleResizeStart = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = Math.round(windowWidth * panelRatio);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = startX - moveEvent.clientX;
      const nextWidth = startWidth + deltaX;
      const minW = Math.max(260, windowWidth * 0.22);
      const maxW = Math.min(windowWidth - 320, windowWidth * 0.62);
      const clampedW = Math.max(minW, Math.min(maxW, nextWidth));
      setPanelRatio(clampedW / Math.max(1, windowWidth));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleNudgePanelWidth = (deltaPx: number) => {
    const curW = windowWidth * panelRatio;
    const minW = Math.max(260, windowWidth * 0.22);
    const maxW = Math.min(windowWidth - 320, windowWidth * 0.62);
    const nextW = Math.max(minW, Math.min(maxW, curW + deltaPx));
    setPanelRatio(nextW / Math.max(1, windowWidth));
  };

  const canShowSplitPanel = splitPreviewOpen && windowWidth >= 680;
  const splitPanelWidthPx = canShowSplitPanel
    ? Math.max(260, Math.min(windowWidth - 320, Math.round(windowWidth * panelRatio)))
    : 0;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-[#17181b] dark:text-[#e4e4e7]">
      {/* Hidden local EPUB file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,application/epub+zip"
        onChange={handleFileChange}
        aria-label="选择本地 EPUB 文件"
        className="sr-only"
      />

      <ReaderToolbar
        bookTitle={book?.title ?? 'InkLeaf EPUB 阅读器'}
        chapterIndex={chapterIndex}
        chapterCount={book?.chapters.length ?? 0}
        fontScale={fontScale}
        fontFamily={fontFamily}
        themeMode={themeMode}
        systemScheme={systemScheme}
        tocOpen={tocOpen}
        splitPreviewOpen={canShowSplitPanel}
        compact={metrics.compactToolbar}
        onToggleToc={() => setTocOpen((v) => !v)}
        onPrevChapter={() => goToChapter(chapterIndex - 1)}
        onNextChapter={() => goToChapter(chapterIndex + 1)}
        onZoomOut={() => setFontScale((s) => clampFontScale(s - FONT_SCALE_STEP))}
        onZoomIn={() => setFontScale((s) => clampFontScale(s + FONT_SCALE_STEP))}
        onResetZoom={() => setFontScale(100)}
        onToggleFontFamily={() =>
          setFontFamily((f) => (f === 'sans' ? 'serif' : 'sans'))
        }
        onCycleTheme={cycleThemeMode}
        onToggleSplitPreview={() => setSplitPreviewOpen((v) => !v)}
        onTriggerOpenFile={() => fileInputRef.current?.click()}
        onOpenExtensionModal={() => setExtensionModalOpen(true)}
      />

      {/* Non-intrusive inline error notice */}
      {errorMessage && (
        <div
          role="alert"
          className="shrink-0 px-4 py-2 bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-200 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="关闭错误提示"
            className="p-1 rounded hover:bg-red-200/50 dark:hover:bg-red-900/50 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Workspace: Left EPUB Reader (TOC + Native DOM Canvas) + Optional Right Squeeze Simulator */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div className="flex-1 min-w-0 h-full flex relative overflow-hidden">
          {book && (
            <TocSidebar
              open={tocOpen}
              docked={metrics.canDockToc}
              bookTitle={book.title}
              author={book.author}
              toc={book.toc}
              activeChapterIndex={chapterIndex}
              onSelectItem={handleSelectTocItem}
              onClose={() => setTocOpen(false)}
            />
          )}

          {loading ? (
            <main className="flex-1 flex items-center justify-center bg-zinc-100 dark:bg-[#17181b] p-6">
              <div className="text-center space-y-2">
                <BookOpen className="w-6 h-6 mx-auto text-zinc-400 animate-pulse" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">正在解析 EPUB 章节…</p>
              </div>
            </main>
          ) : book && currentChapter ? (
            <EpubCanvas
              onViewportMount={setViewportEl}
              contentRef={contentRef}
              bookTitle={book.title}
              chapter={currentChapter}
              chapterIndex={chapterIndex}
              chapterCount={book.chapters.length}
              metrics={metrics}
              fontFamily={fontFamily}
              scrollProgress={scrollProgress}
              onPrevChapter={() => goToChapter(chapterIndex - 1)}
              onNextChapter={() => goToChapter(chapterIndex + 1)}
              onInternalLinkClick={handleInternalLinkClick}
            />
          ) : (
            <main className="flex-1 flex items-center justify-center bg-zinc-100 dark:bg-[#17181b] p-6">
              <div className="max-w-md w-full text-center p-8 rounded-lg bg-white dark:bg-[#0b0b0d] border border-zinc-200 dark:border-white/[0.08] space-y-4">
                <BookOpen className="w-8 h-8 mx-auto text-zinc-400 dark:text-zinc-500" />
                <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                  打开本地 EPUB 文件
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  将 .epub 文件直接拖入窗口，或点击下方按钮选择文件开始深色模式阅读。
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-md text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white transition-colors"
                >
                  选择 .epub 文件
                </button>
              </div>
            </main>
          )}
        </div>

        {canShowSplitPanel && (
          <SplitSqueezePanel
            panelWidthPx={splitPanelWidthPx}
            totalWidthPx={windowWidth}
            metrics={metrics}
            systemScheme={systemScheme}
            selectedText={selectedText}
            onPresetRatio={(ratio) => setPanelRatio(ratio)}
            onResizeStart={handleResizeStart}
            onNudgeWidth={handleNudgePanelWidth}
            onClose={() => setSplitPreviewOpen(false)}
          />
        )}
      </div>

      {/* Drag-and-drop overlay */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6 pointer-events-none">
          <div className="px-8 py-7 rounded-lg bg-[#202124] border border-dashed border-sky-400/70 text-center space-y-2">
            <Upload className="w-7 h-7 mx-auto text-sky-400" />
            <p className="text-sm font-medium text-zinc-100">松开鼠标以本地打开 EPUB</p>
            <p className="text-xs text-zinc-400">纯浏览器本地解压，不上传至任何服务器</p>
          </div>
        </div>
      )}

      <ExtensionModal
        open={extensionModalOpen}
        onClose={() => setExtensionModalOpen(false)}
      />
    </div>
  );
}
