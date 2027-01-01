// InkLeaf Reader Chrome Extension (MV3) — Background Tab Router
const READER_URL = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/';
const READER_MATCH = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*';

async function openOrFocusReaderTab(hash = '') {
  const cleanHash =
    hash && String(hash).startsWith('#') ? String(hash) : hash ? '#' + String(hash) : '';
  const targetUrl = READER_URL + cleanHash;
  const existing = await chrome.tabs.query({ url: READER_MATCH });
  if (existing && existing.length > 0) {
    const target = existing[0];
    const updateOpts = cleanHash ? { active: true, url: targetUrl } : { active: true };
    await chrome.tabs.update(target.id, updateOpts);
    if (typeof target.windowId === 'number') {
      await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
    }
    return target;
  }
  return chrome.tabs.create({ url: targetUrl });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'OPEN_READER') return false;
  openOrFocusReaderTab(msg.hash || '')
    .then(() => sendResponse({ ok: true }))
    .catch(() => {
      chrome.tabs.create({ url: READER_URL });
      sendResponse({ ok: false });
    });
  return true;
});
