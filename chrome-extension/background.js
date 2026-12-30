// InkLeaf Reader Chrome Extension (MV3) — Minimal Launcher
const READER_URL = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/';
const READER_MATCH = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*';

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
