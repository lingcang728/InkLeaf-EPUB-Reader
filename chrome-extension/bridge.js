// Content script bridge between InkLeaf extension background worker and hosted HTTPS reader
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
