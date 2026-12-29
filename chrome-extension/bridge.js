// Content script bridge between InkLeaf Reader extension and hosted HTTPS reader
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
