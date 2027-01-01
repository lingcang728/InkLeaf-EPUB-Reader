// Single-origin local bridge: syncs lightweight bookshelf summary (titles, progress, recent spots)
// from InkLeaf Reader's own page to chrome.storage.local for the toolbar Mini-Bookshelf popup.
// Never reads EPUB file contents and never runs on any other website.
(function () {
  const EXPECTED_ORIGIN = 'https://lingcang728.github.io';

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== EXPECTED_ORIGIN) return;
    const data = event.data;
    if (!data || data.source !== 'inkleaf-reader' || data.type !== 'SHELF_SNAPSHOT') return;
    if (!data.payload || typeof data.payload !== 'object') return;
    try {
      chrome.storage.local.set({ inkleafSnapshot: data.payload });
    } catch {}
  });

  try {
    window.postMessage({ source: 'inkleaf-ext', type: 'REQUEST_SNAPSHOT' }, EXPECTED_ORIGIN);
  } catch {}
})();
