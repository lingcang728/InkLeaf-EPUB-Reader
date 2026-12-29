import JSZip from 'jszip';

export const DEFAULT_READER_URL = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/';
export const DEFAULT_READER_MATCH = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*';

const ICON_PNG_BASE64: Record<'16' | '48' | '128', string> = {
  '16': 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAB7UlEQVR4nJRTPW/TUBQ97/m5buI2bYlJUhNQsyAmBAsSYmEpCysTfwCJkQkxsXXgHzAwMBSxgBiYEEJICMGEmBiQABFKv+SmSRs5rt9H73Obtm7TryM92b7vnXPvuz5XAGBB7fwDxxH3wDDlgLs4Ago6hTF/pVTPosXmDCtX6w9d4c4oJWG0xknAOAclhFTpY1YNp35prRp9sjc2AXe4mL2bPmH7mcZdJJ3VHRHOnf+CcRYauUX2g0lcnL6DjfXV7EDpXAOd+SbSXpfUDLzRcfx8/xrxylJWLROiLEjH65cWXrmO5pcPiKNFNG7exveXT9HrtHZKL5arqF+9kYlYWC7fezfuuPB9H5P1C6icrSDtriG/74DR3XMxDAKVK2wf2FYXStN3Edx/MvCoOBjicD2fsnehpMoinXezAK2RSjjg9D6kcgPt1jJSxmyXcRwOCLDcl8FxyF1BqxRJkiBuRVQBh95nLK0UDBnuUIF/3z7j0i3ywVobw+NnULt8DSNBDYWxMuJ2RD6YoF/4Ki+gzW6WOFrAj7ezEIUCPBIQQ0NI1tsYrdUx9/ETZByTL1Z2KyKutfIcWTk86Rz0sW3l31wb+dwOhg2chmw5Sqk3jl/wvmrDi44QATmtRJPJ7eZhi9JKmp8/1NAXTPcebQIAAP//MlJgHgAAAAZJREFUAwDARbhtqWHzFgAAAABJRU5ErkJggg==',
  '48': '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',
  '128': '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',
};

export interface ExtensionBundleFiles {
  'manifest.json': string;
  'background.js': string;
  'bridge.js': string;
  'README.txt': string;
  'icons/icon16.png': Uint8Array;
  'icons/icon48.png': Uint8Array;
  'icons/icon128.png': Uint8Array;
}

function decodeBase64(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

/**
 * Generates the zero-local-server Chrome Manifest V3 extension bundle:
 * - Opens/focuses the hosted HTTPS InkLeaf bookshelf & reader (PWA offline-capable)
 *   so Chrome's built-in Gemini never rejects the tab ("This tab can't be read").
 * - Bridges dragged/opened local file:///*.epub and http(s)://*.epub into the HTTPS page
 *   via chunked content-script messaging; all books & progress remain 100% local in IndexedDB.
 */
export function generateChromeExtensionFiles(
  readerUrl: string = DEFAULT_READER_URL,
): ExtensionBundleFiles {
  const normalizedUrl = readerUrl.endsWith('/') ? readerUrl : readerUrl + '/';
  const readerMatch = normalizedUrl + '*';

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'InkLeaf EPUB 阅读器',
      version: '0.2.0',
      description:
        '零本地服务，一键打开 InkLeaf EPUB 书架与深色阅读器，原生网页渲染完美配合 Chrome 右侧 Ask Gemini 划词与截图问答。',
      permissions: ['tabs', 'storage'],
      host_permissions: [
        'file:///*.epub',
        'file:///*.EPUB',
        'http://*/*.epub',
        'https://*/*.epub',
        readerMatch,
      ],
      background: {
        service_worker: 'background.js',
      },
      content_scripts: [
        {
          matches: [readerMatch],
          js: ['bridge.js'],
          run_at: 'document_start',
        },
      ],
      icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
      action: {
        default_title: '打开 InkLeaf EPUB 书架',
        default_icon: {
          '16': 'icons/icon16.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
    },
    null,
    2,
  );

  const backgroundJs = `// InkLeaf Chrome Extension (MV3) — Zero-Local-Server Launcher & Local EPUB Bridge
const READER_URL = ${JSON.stringify(normalizedUrl)};
const READER_MATCH = ${JSON.stringify(readerMatch)};
const CHUNK_BYTES = 1536 * 1024; // 1.5 MiB raw per chunk (~2 MiB base64)

// tabId -> { fileName, promise, delivered }
const pendingTransfers = new Map();

function extractFileName(url) {
  try {
    const clean = url.split(/[?#]/)[0];
    const last = clean.split('/').pop() || 'Book.epub';
    return decodeURIComponent(last);
  } catch {
    return 'Book.epub';
  }
}

function uint8ToBase64(bytes) {
  const step = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += step) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
  }
  return btoa(parts.join(''));
}

async function openOrFocusReaderTab() {
  const existing = await chrome.tabs.query({ url: READER_MATCH });
  if (existing && existing.length > 0) {
    const target = existing[0];
    await chrome.tabs.update(target.id, { active: true });
    if (typeof target.windowId === 'number') {
      await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
    }
    return target;
  }
  return chrome.tabs.create({ url: READER_URL });
}

chrome.action.onClicked.addListener(() => {
  openOrFocusReaderTab().catch(() => {
    chrome.tabs.create({ url: READER_URL });
  });
});

async function deliverPendingToTab(tabId) {
  const job = pendingTransfers.get(tabId);
  if (!job || job.delivered) return;
  job.delivered = true;

  let port;
  try {
    port = chrome.tabs.connect(tabId, { name: 'inkleaf-bridge' });
  } catch {
    job.delivered = false;
    return;
  }

  try {
    const result = await job.promise;
    pendingTransfers.delete(tabId);

    if (!result.ok) {
      port.postMessage({ type: 'EXT_IMPORT_ERROR', message: result.error });
      port.disconnect();
      return;
    }

    const bytes = new Uint8Array(result.buffer);
    const totalChunks = Math.max(1, Math.ceil(bytes.byteLength / CHUNK_BYTES));
    const transferId = 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

    port.postMessage({
      type: 'EXT_IMPORT_START',
      transferId,
      fileName: job.fileName,
      size: bytes.byteLength,
      totalChunks,
    });

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_BYTES;
      const slice = bytes.subarray(start, Math.min(bytes.byteLength, start + CHUNK_BYTES));
      port.postMessage({
        type: 'EXT_IMPORT_CHUNK',
        transferId,
        index: i,
        dataBase64: uint8ToBase64(slice),
      });
    }

    port.postMessage({ type: 'EXT_IMPORT_END', transferId });
    setTimeout(() => {
      try {
        port.disconnect();
      } catch {}
    }, 500);
  } catch (err) {
    pendingTransfers.delete(tabId);
    try {
      port.postMessage({
        type: 'EXT_IMPORT_ERROR',
        message: '传输本地 EPUB 失败，请直接把文件拖进当前书架页面。',
      });
      port.disconnect();
    } catch {}
  }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'INKLEAF_PAGE_READY') return;
  const tabId = sender && sender.tab ? sender.tab.id : null;
  if (typeof tabId === 'number' && pendingTransfers.has(tabId)) {
    deliverPendingToTab(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  pendingTransfers.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const targetUrl = changeInfo.url || (tab && tab.url) || '';
  if (!targetUrl) return;
  if (targetUrl.startsWith(READER_URL)) {
    if (changeInfo.status === 'complete' && pendingTransfers.has(tabId)) {
      setTimeout(() => deliverPendingToTab(tabId), 250);
    }
    return;
  }

  const isEpub = /^(file|https?):\\/\\/.*\\.epub(?:[?#].*)?$/i.test(targetUrl);
  if (!isEpub) return;

  const existingJob = pendingTransfers.get(tabId);
  if (existingJob && existingJob.sourceUrl === targetUrl) return;

  const fileName = extractFileName(targetUrl);
  const fetchPromise = fetch(targetUrl)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.arrayBuffer();
    })
    .then((buffer) => ({ ok: true, buffer }))
    .catch(() => ({
      ok: false,
      error: targetUrl.startsWith('file://')
        ? '浏览器拦截了直接读取 file:// 文件：请直接将 .epub 拖入当前书架页导入（或在 chrome://extensions/ 为 InkLeaf 开启「允许访问文件网址」）。'
        : '无法直接下载该链接的 EPUB 文件，请先保存到本地后拖入当前书架页。',
    }));

  pendingTransfers.set(tabId, {
    sourceUrl: targetUrl,
    fileName,
    promise: fetchPromise,
    delivered: false,
  });

  chrome.tabs.update(tabId, { url: READER_URL + '#ext-importing' }).catch(() => {
    pendingTransfers.delete(tabId);
  });
});
`;

  const bridgeJs = `// Content script bridge between InkLeaf extension background worker and hosted HTTPS reader
(() => {
  'use strict';
  const EXT_CHANNEL = 'inkleaf-ext';
  let pageReady = false;
  const queue = [];

  function forwardToPage(payload) {
    const wrapped = Object.assign({ channel: EXT_CHANNEL, from: 'ext' }, payload);
    if (pageReady) {
      window.postMessage(wrapped, '*');
    } else {
      queue.push(wrapped);
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.channel !== EXT_CHANNEL || msg.from !== 'page') return;
    if (msg.type === 'PAGE_READY') {
      pageReady = true;
      while (queue.length) {
        window.postMessage(queue.shift(), '*');
      }
      chrome.runtime.sendMessage({ type: 'INKLEAF_PAGE_READY' }).catch(() => {});
    }
  });

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'inkleaf-bridge') return;
    port.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      forwardToPage(msg);
    });
  });
})();
`;

  const readmeTxt = `InkLeaf EPUB 阅读器（Chrome 零本地服务插件 v0.2.0）
================================================

为什么能直接配合 Chrome 右侧 Ask Gemini？
- Chrome 内置 Gemini 拒绝读取 chrome-extension:// 与 file:// 页面（会报 "This tab can't be read"）。
- 本插件一键打开托管在 HTTPS 上的 InkLeaf 纯静态书架与阅读页（支持 PWA 离线缓存），彻底无需启动任何本地服务。
- 你的所有 EPUB 电子书、书架、阅读进度与重要位置（书签）100% 存储在浏览器本地 IndexedDB 中，绝不上传至任何服务器。
- 正文以原生主文档 DOM 渲染，打开 Chrome 右侧 Gemini 即可直接读取当前页、Select text 划词提问与 Select from screen 截图框选。

核心特性：
1. 本地书架：不限本数，自动提取封面、展示书架总数、每本书的阅读进度百分比与上次阅读章节。
2. 精准续读与自由定位：点开书架即可选择「继续阅读」，或通过「章节/位置」直接选任意目录章节或你标记的「重要位置」开始读。
3. 重要位置（书签）：阅读时一键「★ 标记位置」（划选句子时自动摘录所选文本），随时快速回跳。
4. 深色阅读 + 侧栏自适应：自动净化 EPUB 白底黑字内联样式，ResizeObserver 实时适配右侧 Ask Gemini 挤压并锁定当前阅读段落不跳行。
5. 离线可用：首次打开后 Service Worker 自动缓存页面壳子，断网也能正常打开书架读已导入的 EPUB。

安装步骤（30 秒）：
1. 解压本压缩包到任意固定目录（例如 D:\\ChromeExtensions\\inkleaf-epub）。
2. 在 Chrome 地址栏打开：chrome://extensions/
3. 打开右上角「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择刚才解压出来的文件夹。
5. （可选）进入插件「详情」开启「允许访问文件网址」，之后直接把本地 .epub 拖到 Chrome 地址栏也能自动导入书架。
6. 点击 Chrome 右上角 InkLeaf 图标即可打开书架并配合右侧 Ask Gemini 使用！
`;

  return {
    'manifest.json': manifestJson + '\n',
    'background.js': backgroundJs,
    'bridge.js': bridgeJs,
    'README.txt': readmeTxt,
    'icons/icon16.png': decodeBase64(ICON_PNG_BASE64['16']),
    'icons/icon48.png': decodeBase64(ICON_PNG_BASE64['48']),
    'icons/icon128.png': decodeBase64(ICON_PNG_BASE64['128']),
  };
}

export async function buildChromeExtensionZipBlob(
  readerUrl: string = DEFAULT_READER_URL,
): Promise<Blob> {
  const zip = new JSZip();
  const files = generateChromeExtensionFiles(readerUrl);
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
