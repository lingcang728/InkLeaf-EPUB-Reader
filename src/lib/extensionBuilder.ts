import JSZip from 'jszip';

export const DEFAULT_READER_URL = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/';
export const DEFAULT_READER_MATCH = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*';

const ICON_PNG_BASE64: Record<'16' | '48' | '128', string> = {
  '16': 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAACiUlEQVR4nHxTTU8TURQ9780rLdRSQoiELhojIiiJMSQkGoQNbjQu8Af4G1y67cZfYWJiDIku3LhhQ4g7v01IjIkGTAH5EEoLpUOn8+a9573TjgFDnMzHnTf3njn3nPsUOkepVJILC0vDYdgsenDC0JrnAS1joCiOIkAIOCm71ufm7qxSvuU6wbeJaxM3AmOeGxNdstbCOReD8jO5knc+pMCPXK7vwfLypw9iamoqV6vVv4daD51MYqD/vQsht7ozakzVjo4mjTWnis9i0F8cQP58HtXNCqq/qpAShSCKJpXTeozBOWlm+iYelx7hZ3kN5fI6njydRy30cev+NLK5LLEweLf4PgagdiFVekxZ4QXO6hhg4vo4sj3dGB8dwdXLwxgaHMCLL2+QyWZIUA9+00cQtCjXxvJZYwNltY4JM4AkmY/9YzQpUVA8ONCPVE8KkSYLyJbNyh4CvwkuYBDPWicTgRjAkmU6ahFAkyEREc2g1SJgiY3dLYQUh/Wgo5GjNshi849YjsAk+RRpHcdcVDcW9UYDOoxQ36mxA3GupzxIoiYS1RmxK6XQey6L7kyahidEWqXxu1Kh4hCVlR2egjYDOk0YCsXN8TQZ+tvW9jZ830e6S1GBji8XGfgNH429Bva/bZ+wmDRQKWrBQSRDMv/yNZ7Nv0I+n8eVkQuYuzeLtZUyNr+WUdtg77249w4GtDFCFIsXZ4nCItM/PXkmFtWyO1ImU9+xMA5oXd2mb/YzJR+enry2z5K8Z//bxe11xif3WIK61s2P3sHBQZDt7as4a+6S9/KscW4zcrwbE/CQ8h9Wq/tvRbKdC4XCqHFyhjgXKV3ERDts7d+AGhJu3Wi5dHi4u8pLfwAAAP//nYkbLgAAAAZJREFUAwAZIsT3LPWUAAAAAABJRU5ErkJggg==',
  '48': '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',
  '128': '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',
};

export interface ExtensionBundleFiles {
  'manifest.json': string;
  'background.js': string;
  'bridge.js': string;
  'README.txt': string;
  '_locales/en/messages.json': string;
  '_locales/zh_CN/messages.json': string;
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
 * Generates the production bilingual (EN + ZH) Chrome Manifest V3 extension bundle for InkLeaf Reader:
 * - Native Chrome _locales (default_locale: "en" + "zh_CN").
 * - Opens/focuses the hosted HTTPS offline-capable bookshelf & reader (Ask Gemini compatible).
 * - Bridges local/web .epub files via chunked content-script messaging.
 * - Verifies optional Gumroad one-time Pro license keys directly via api.gumroad.com.
 */
export function generateChromeExtensionFiles(
  readerUrl: string = DEFAULT_READER_URL,
): ExtensionBundleFiles {
  const normalizedUrl = readerUrl.endsWith('/') ? readerUrl : readerUrl + '/';
  const readerMatch = normalizedUrl + '*';

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      default_locale: 'en',
      name: '__MSG_extName__',
      short_name: '__MSG_extShortName__',
      version: '1.0.0',
      description: '__MSG_extDescription__',
      permissions: ['tabs', 'storage'],
      host_permissions: [
        'file:///*.epub',
        'file:///*.EPUB',
        'http://*/*.epub',
        'https://*/*.epub',
        readerMatch,
        'https://api.gumroad.com/*',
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
        default_title: '__MSG_actionTitle__',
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

  const localeEn = JSON.stringify(
    {
      extName: {
        message: 'InkLeaf Reader',
        description: 'Extension name in English',
      },
      extShortName: {
        message: 'InkLeaf',
        description: 'Short extension name',
      },
      extDescription: {
        message:
          "Local dark EPUB reader. Native DOM works with Chrome's Ask Gemini sidebar for text & screenshot Q&A, plus full-folder import.",
        description: 'Extension description in English (<=132 chars)',
      },
      actionTitle: {
        message: 'Open InkLeaf Reader',
        description: 'Toolbar button tooltip',
      },
      errInvalidKey: {
        message: 'Please enter a valid Gumroad license key.',
      },
      errRefunded: {
        message: 'This order has been refunded or is no longer valid.',
      },
      errInvalidCode: {
        message: 'Invalid license key. Please check the License Key in your Gumroad email.',
      },
      errNetwork: {
        message: "Couldn't reach Gumroad verification. Check your connection and try again.",
      },
      errVerifyFailed: {
        message: 'Verification failed. Please try again.',
      },
      errBridgeFailed: {
        message: 'Extension connection failed. Refresh the page and try again.',
      },
      errFileBlocked: {
        message:
          'Browser blocked direct access to file:// URLs. Drag and drop the .epub file onto this shelf to import, or enable "Allow access to file URLs" for InkLeaf Reader in chrome://extensions/.',
      },
      errDownloadFailed: {
        message:
          "Couldn't download the EPUB directly from this link. Save it locally, then drag it onto this shelf.",
      },
      errTransferFailed: {
        message:
          'Failed to transfer the local EPUB. Drag and drop the file directly onto this shelf.',
      },
    },
    null,
    2,
  );

  const localeZh = JSON.stringify(
    {
      extName: {
        message: '墨叶阅读 · InkLeaf Reader',
        description: '中文扩展名（带英文品牌名便于检索）',
      },
      extShortName: {
        message: '墨叶阅读',
        description: '中文短名',
      },
      extDescription: {
        message:
          '纯本地深色 EPUB 书架与阅读器，原生 DOM 渲染完美兼容 Chrome 右侧 Ask Gemini 划词与截图问答，支持整文件夹导入。',
        description: '中文简介',
      },
      actionTitle: {
        message: '打开墨叶阅读 (InkLeaf Reader)',
        description: '工具栏按钮提示',
      },
      errInvalidKey: {
        message: '请输入有效的 Gumroad 激活码',
      },
      errRefunded: {
        message: '该订单已退款或失效',
      },
      errInvalidCode: {
        message: '激活码无效，请核对 Gumroad 邮件中的 License Key',
      },
      errNetwork: {
        message: '无法连接 Gumroad 验证服务，请检查网络后重试',
      },
      errVerifyFailed: {
        message: '激活验证失败，请重试',
      },
      errBridgeFailed: {
        message: '插件通信失败，请刷新页面后重试',
      },
      errFileBlocked: {
        message:
          '浏览器拦截了直接读取 file:// 文件：请直接将 .epub 拖入当前书架页导入（或在 chrome://extensions/ 为墨叶阅读开启「允许访问文件网址」）。',
      },
      errDownloadFailed: {
        message: '无法直接下载该链接的 EPUB 文件，请先保存到本地后拖入当前书架页。',
      },
      errTransferFailed: {
        message: '传输本地 EPUB 失败，请直接把文件拖进当前书架页面。',
      },
    },
    null,
    2,
  );

  const backgroundJs = `// InkLeaf Reader Chrome Extension (MV3) — Launcher, Local EPUB Bridge & Gumroad License Verifier
const READER_URL = ${JSON.stringify(normalizedUrl)};
const READER_MATCH = ${JSON.stringify(readerMatch)};
const GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";
const LICENSE_STORAGE_KEY = "inkleaf_pro_license_v1";
const REVERIFY_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const CHUNK_BYTES = 1536 * 1024; // 1.5 MiB raw per chunk

function msgText(key, fallback) {
  try {
    return chrome.i18n.getMessage(key) || fallback;
  } catch {
    return fallback;
  }
}

// tabId -> { sourceUrl, fileName, promise, delivered }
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

// ==================== Gumroad License Verification ====================
async function verifyGumroadLicense(productId, licenseKey, incrementUses) {
  const cleanKey = String(licenseKey || '').trim();
  if (!productId || !cleanKey) {
    return { valid: false, message: msgText('errInvalidKey', 'Please enter a valid Gumroad license key.') };
  }
  try {
    const res = await fetch(GUMROAD_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        product_id: String(productId).trim(),
        license_key: cleanKey,
        increment_uses_count: incrementUses ? 'true' : 'false',
      }),
    });
    const data = await res.json().catch(() => ({}));
    const purchase = data && data.purchase ? data.purchase : {};
    if (res.ok && data && data.success && !purchase.refunded && !purchase.disputed && !purchase.chargebacked) {
      const record = {
        unlocked: true,
        productId: String(productId).trim(),
        licenseKey: cleanKey,
        email: purchase.email || '',
        verifiedAt: Date.now(),
      };
      await chrome.storage.local.set({ [LICENSE_STORAGE_KEY]: record });
      return { valid: true, record };
    }
    if (purchase.refunded || purchase.disputed || purchase.chargebacked) {
      await chrome.storage.local.remove(LICENSE_STORAGE_KEY);
      return { valid: false, message: msgText('errRefunded', 'This order has been refunded or is no longer valid.') };
    }
    return {
      valid: false,
      message: data.message || msgText('errInvalidCode', 'Invalid license key. Please check your Gumroad email.'),
    };
  } catch {
    return {
      valid: false,
      networkError: true,
      message: msgText('errNetwork', "Couldn't reach Gumroad verification. Check your connection and try again."),
    };
  }
}

async function getStoredLicense(productId) {
  const stored = await chrome.storage.local.get(LICENSE_STORAGE_KEY);
  const rec = stored && stored[LICENSE_STORAGE_KEY];
  if (!rec || !rec.unlocked) return { unlocked: false };
  if (productId && rec.productId && rec.productId !== productId) {
    return { unlocked: false };
  }
  if (productId && Date.now() - (rec.verifiedAt || 0) > REVERIFY_INTERVAL_MS) {
    verifyGumroadLicense(productId, rec.licenseKey, false).catch(() => {});
  }
  return rec;
}

// ==================== Chunked Local EPUB Delivery ====================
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
  } catch {
    pendingTransfers.delete(tabId);
    try {
      port.postMessage({
        type: 'EXT_IMPORT_ERROR',
        message: msgText('errTransferFailed', 'Failed to transfer the local EPUB. Drag and drop the file directly onto this shelf.'),
      });
      port.disconnect();
    } catch {}
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  if (msg.type === 'INKLEAF_PAGE_READY') {
    const tabId = sender && sender.tab ? sender.tab.id : null;
    if (typeof tabId === 'number' && pendingTransfers.has(tabId)) {
      deliverPendingToTab(tabId);
    }
    sendResponse({ ok: true });
    return;
  }
  if (msg.type === 'INKLEAF_GET_LICENSE') {
    getStoredLicense(msg.productId || '')
      .then((license) => sendResponse({ ok: true, license }))
      .catch(() => sendResponse({ ok: true, license: { unlocked: false } }));
    return true;
  }
  if (msg.type === 'INKLEAF_VERIFY_LICENSE') {
    verifyGumroadLicense(msg.productId, msg.licenseKey, true)
      .then((result) => sendResponse(result))
      .catch(() =>
        sendResponse({ valid: false, message: msgText('errVerifyFailed', 'Verification failed. Please try again.') }),
      );
    return true;
  }
  if (msg.type === 'INKLEAF_CLEAR_LICENSE') {
    chrome.storage.local
      .remove(LICENSE_STORAGE_KEY)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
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
        ? msgText(
            'errFileBlocked',
            'Browser blocked direct access to file:// URLs. Drag and drop the .epub file onto this shelf to import.',
          )
        : msgText(
            'errDownloadFailed',
            "Couldn't download the EPUB directly from this link. Save it locally, then drag it onto this shelf.",
          ),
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

  const bridgeJs = `// Content script bridge between InkLeaf Reader extension and hosted HTTPS reader
(() => {
  'use strict';
  const EXT_CHANNEL = 'inkleaf-ext';
  let pageReady = false;
  const queue = [];

  function msgText(key, fallback) {
    try {
      return chrome.i18n.getMessage(key) || fallback;
    } catch {
      return fallback;
    }
  }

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
      forwardToPage({ type: 'EXT_READY' });
      while (queue.length) {
        window.postMessage(queue.shift(), '*');
      }
      chrome.runtime.sendMessage({ type: 'INKLEAF_PAGE_READY' }).catch(() => {});
    } else if (msg.type === 'LICENSE_GET') {
      chrome.runtime
        .sendMessage({ type: 'INKLEAF_GET_LICENSE', productId: msg.productId || '' })
        .then((res) => {
          forwardToPage({
            type: 'LICENSE_GET_RESULT',
            requestId: msg.requestId,
            license: (res && res.license) || { unlocked: false },
          });
        })
        .catch(() => {
          forwardToPage({
            type: 'LICENSE_GET_RESULT',
            requestId: msg.requestId,
            license: { unlocked: false },
          });
        });
    } else if (msg.type === 'LICENSE_VERIFY') {
      chrome.runtime
        .sendMessage({
          type: 'INKLEAF_VERIFY_LICENSE',
          productId: msg.productId || '',
          licenseKey: msg.licenseKey || '',
        })
        .then((res) => {
          forwardToPage({
            type: 'LICENSE_VERIFY_RESULT',
            requestId: msg.requestId,
            result: res || { valid: false, message: msgText('errVerifyFailed', 'Verification failed.') },
          });
        })
        .catch(() => {
          forwardToPage({
            type: 'LICENSE_VERIFY_RESULT',
            requestId: msg.requestId,
            result: { valid: false, message: msgText('errBridgeFailed', 'Extension connection failed. Refresh the page and try again.') },
          });
        });
    } else if (msg.type === 'LICENSE_CLEAR') {
      chrome.runtime
        .sendMessage({ type: 'INKLEAF_CLEAR_LICENSE' })
        .then(() => {
          forwardToPage({ type: 'LICENSE_CLEAR_RESULT', requestId: msg.requestId, ok: true });
        })
        .catch(() => {
          forwardToPage({ type: 'LICENSE_CLEAR_RESULT', requestId: msg.requestId, ok: false });
        });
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

  const readmeTxt = `InkLeaf Reader (Chrome Extension v1.0.0)
================================================

Local-first dark EPUB bookshelf & reader built for Chrome Ask Gemini.
- Zero local server required — opens InkLeaf Reader's offline-capable HTTPS shell so Chrome Ask Gemini can natively read the tab, select text, and capture screenshots without "This tab can't be read".
- 100% local IndexedDB storage — your EPUB books, covers, progress, and bookmarks never leave your browser.
- Low-memory streaming Blob engine — batch-import entire folders of 100+ EPUBs while keeping RAM minimal.

Install unpacked (for local testing):
1. Unzip to a permanent folder.
2. Open chrome://extensions/ and enable Developer mode.
3. Click "Load unpacked" and select the folder.
4. Click the InkLeaf Reader icon in Chrome's toolbar to open your bookshelf.
`;

  return {
    'manifest.json': manifestJson + '\n',
    'background.js': backgroundJs,
    'bridge.js': bridgeJs,
    'README.txt': readmeTxt,
    '_locales/en/messages.json': localeEn + '\n',
    '_locales/zh_CN/messages.json': localeZh + '\n',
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
