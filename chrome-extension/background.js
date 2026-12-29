// InkLeaf Chrome Extension (MV3) — Zero-Local-Server Launcher & Local EPUB Bridge
const READER_URL = "https://lingcang728.github.io/InkLeaf-EPUB-Reader/";
const READER_MATCH = "https://lingcang728.github.io/InkLeaf-EPUB-Reader/*";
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

  const isEpub = /^(file|https?):\/\/.*\.epub(?:[?#].*)?$/i.test(targetUrl);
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
