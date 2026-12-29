// InkLeaf Reader Chrome Extension (MV3) — Launcher, Local EPUB Bridge & Gumroad License Verifier
const READER_URL = "https://lingcang728.github.io/InkLeaf-EPUB-Reader/";
const READER_MATCH = "https://lingcang728.github.io/InkLeaf-EPUB-Reader/*";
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
