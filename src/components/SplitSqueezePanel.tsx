import { GripVertical, X } from 'lucide-react';
import type { KeyboardEvent, MouseEvent } from 'react';
import type { LayoutMetrics, ResolvedTheme } from '../lib/epubTypes';

interface SplitSqueezePanelProps {
  panelWidthPx: number;
  totalWidthPx: number;
  metrics: LayoutMetrics;
  systemScheme: ResolvedTheme;
  selectedText: string;
  onPresetRatio: (panelRatio: number) => void;
  onResizeStart: (event: MouseEvent<HTMLDivElement>) => void;
  onNudgeWidth: (deltaPx: number) => void;
  onClose: () => void;
}

const PRESETS = [
  { label: '常规侧栏 (32%)', ratio: 0.32 },
  { label: '宽侧栏 (45%)', ratio: 0.45 },
  { label: '极限挤压 (58%)', ratio: 0.58 },
];

export function SplitSqueezePanel({
  panelWidthPx,
  totalWidthPx,
  metrics,
  systemScheme,
  selectedText,
  onPresetRatio,
  onResizeStart,
  onNudgeWidth,
  onClose,
}: SplitSqueezePanelProps) {
  const readerRatioPct =
    totalWidthPx > 0
      ? Math.max(1, Math.round(((totalWidthPx - panelWidthPx) / totalWidthPx) * 100))
      : 68;
  const panelRatioPct = 100 - readerRatioPct;

  const tierName =
    metrics.tier === 'wide'
      ? '宽屏独享'
      : metrics.tier === 'split'
        ? '分屏协作'
        : '紧凑窄栏';

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onNudgeWidth(32);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onNudgeWidth(-32);
    }
  };

  return (
    <>
      {/* Draggable splitter matching Chrome side panel resize edge */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="拖动调整右侧模拟侧栏宽度"
        aria-valuenow={panelRatioPct}
        aria-valuemin={22}
        aria-valuemax={62}
        onMouseDown={onResizeStart}
        onKeyDown={handleKeyDown}
        className="w-2 shrink-0 cursor-col-resize bg-zinc-200/80 dark:bg-[#242529] hover:bg-sky-500/40 dark:hover:bg-sky-400/40 transition-colors flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
      >
        <GripVertical className="w-3 h-3 text-zinc-400 dark:text-zinc-500 group-hover:text-sky-600 dark:group-hover:text-sky-300" />
      </div>

      {/* Simulated right-side Chrome Ask Gemini squeeze panel */}
      <aside
        style={{ width: `${panelWidthPx}px` }}
        aria-label="右侧 Ask Gemini 挤压模拟面板"
        className="shrink-0 h-full bg-zinc-50 dark:bg-[#1b1c1f] border-l border-zinc-200 dark:border-white/[0.08] flex flex-col overflow-hidden select-none"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Ask Gemini 侧栏挤压测试
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
              左 {readerRatioPct}% / 右 {panelRatioPct}%
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭分屏模拟并恢复全屏"
            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto reader-scroll p-4 space-y-5">
          {/* Quick squeeze presets */}
          <div>
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              拖拽左侧分隔条，或一键模拟侧栏占比
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onPresetRatio(preset.ratio)}
                  className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-zinc-300 dark:border-white/12 bg-white dark:bg-[#23252a] text-zinc-700 dark:text-zinc-200 hover:border-sky-500/60 dark:hover:border-sky-400/50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-zinc-300 dark:border-white/12 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                恢复全屏 (100%)
              </button>
            </div>
          </div>

          {/* Live native DOM selection verification */}
          <div className="pt-4 border-t border-zinc-200 dark:border-white/[0.08]">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              原生划词上下文验证
            </p>
            <div
              data-testid="selection-preview"
              className="p-3 rounded-md bg-white dark:bg-[#121316] border border-zinc-200 dark:border-white/[0.08] text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 min-h-[84px]"
            >
              {selectedText ? (
                <p className="whitespace-pre-wrap break-words">{selectedText}</p>
              ) : (
                <p className="text-zinc-400 dark:text-zinc-500">
                  在左侧正文中用鼠标划选任意段落，此处会实时回显浏览器原生{' '}
                  <code className="font-mono">window.getSelection()</code>{' '}
                  捕获的文本——证明 Chrome 的 Ask Gemini 可直接读取选中上下文。
                </p>
              )}
            </div>
          </div>

          {/* Current adaptive layout readout */}
          <div className="pt-4 border-t border-zinc-200 dark:border-white/[0.08] space-y-2 text-xs">
            <p className="font-medium text-zinc-700 dark:text-zinc-300">
              当前自适应排版参数
            </p>
            <dl className="grid grid-cols-2 gap-y-2 gap-x-3 text-[12px]">
              <dt className="text-zinc-500 dark:text-zinc-400">布局档位</dt>
              <dd className="text-right text-zinc-800 dark:text-zinc-200 font-medium">
                {tierName}
              </dd>
              <dt className="text-zinc-500 dark:text-zinc-400">左侧阅读宽度</dt>
              <dd className="text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                {metrics.containerWidth}px
              </dd>
              <dt className="text-zinc-500 dark:text-zinc-400">自适应字号 / 行高</dt>
              <dd className="text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                {metrics.baseFontSize}px / {metrics.lineHeight}
              </dd>
              <dt className="text-zinc-500 dark:text-zinc-400">目录模式</dt>
              <dd className="text-right text-zinc-800 dark:text-zinc-200">
                {metrics.canDockToc ? '侧栏停靠' : '自动悬浮抽屉'}
              </dd>
              <dt className="text-zinc-500 dark:text-zinc-400">系统深色检测</dt>
              <dd className="text-right text-zinc-800 dark:text-zinc-200">
                {systemScheme === 'dark' ? 'prefers-color-scheme: dark' : 'prefers-color-scheme: light'}
              </dd>
            </dl>
          </div>
        </div>
      </aside>
    </>
  );
}
