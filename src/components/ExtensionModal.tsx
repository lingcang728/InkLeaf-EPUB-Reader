import { Check, Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildChromeExtensionZipBlob } from '../lib/extensionBuilder';

interface ExtensionModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExtensionModal({ open, onClose }: ExtensionModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = async () => {
    setDownloading(true);
    setErrorMsg('');
    try {
      const blob = await buildChromeExtensionZipBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'inkleaf-chrome-epub-extension.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setDownloaded(true);
    } catch {
      setErrorMsg('打包插件失败，请重试。');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ext-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-lg bg-white dark:bg-[#1e1f23] border border-zinc-200 dark:border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-white/[0.08] flex items-center justify-between gap-4">
          <h2
            id="ext-modal-title"
            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
          >
            导出 Chrome 最小 EPUB 深色插件 (Manifest V3)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300">
          <p>
            该压缩包包含零本地服务的 Chrome 扩展（<code>manifest.json</code>、
            <code>background.js</code>、<code>bridge.js</code> 与图标）。点击插件图标直接打开 HTTPS 静态托管的本地书架与阅读器，彻底解决 Chrome 右侧 Gemini 报 <code>This tab can't be read</code> 的问题，所有 EPUB 与进度 100% 保留在你的浏览器本地。
          </p>

          <ol className="space-y-2 list-decimal list-inside text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-[#141518] border border-zinc-200 dark:border-white/[0.08] rounded-md p-3.5">
            <li>点击下方按钮下载并解压 <code>inkleaf-chrome-epub-extension.zip</code>。</li>
            <li>
              在 Chrome 地址栏输入 <code>chrome://extensions/</code>，打开右上角「开发者模式」。
            </li>
            <li>点击「加载已解压的扩展程序」，选中解压后的文件夹。</li>
            <li>
              点击 Chrome 工具栏上的 InkLeaf 图标即可打开书架并导入本地 <code>.epub</code>，直接配合右侧 Ask Gemini 划词与截图问答（可选开启「允许访问文件网址」以支持直接拖到地址栏）。
            </li>
          </ol>

          {errorMsg && (
            <p role="alert" className="text-xs text-red-500 dark:text-red-400">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-white/[0.08] flex items-center justify-end gap-2.5 bg-zinc-50/70 dark:bg-[#18191d]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-md text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="px-4 py-2 rounded-md text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            {downloaded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>已下载，可再次导出</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>{downloading ? '正在打包…' : '下载 Chrome 插件 (.zip)'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
