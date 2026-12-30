// InkLeaf Reader (墨叶阅读) — App Shell, View Lifecycle, Theme/Font/Language & Event Wiring.
import {
  FILES_STORE,
  META_STORE,
  idbGet,
  idbPutMeta,
  pickNewerProgress,
  readLocalProgress,
  stripLegacyHeavyMeta,
} from './lib/db.js';
import { cleanText, parseEpubStructure } from './lib/epub.js';
import { LANG_KEY, detectInitialLang, translate } from './lib/i18n.js';
import { createImportController } from './lib/importer.js';
import { createReaderController } from './lib/reader.js';
import { SHELF_BATCH_SIZE, createShelfController } from './lib/shelf.js';

const THEME_KEY = 'inkleaf-theme';
const FONT_KEY = 'inkleaf-font';

const state = {
  lang: detectInitialLang(),
  view: 'shelf',
  books: [],
  searchQuery: '',
  shelfVisibleCount: SHELF_BATCH_SIZE,
  themeMode: localStorage.getItem(THEME_KEY) || 'dark',
  fontFamily: localStorage.getItem(FONT_KEY) === 'serif' ? 'serif' : 'sans',
  activeBook: null,
  activeMeta: null,
  chapterIndex: 0,
  chapterRenderSeq: 0,
  fontScale: 100,
  tocOpen: false,
  drawerTab: 'toc',
  chapterObjectUrls: [],
  anchor: null,
  pendingScrollTop: 0,
  pendingFragment: null,
  jumpBookKey: null,
  jumpTab: 'chapters',
  pendingBookmarkDraft: null,
  batchItems: [],
  batchFilter: '',
  batchRunning: false,
  batchAborted: false,
  batchSourceLabel: '',
};

const t = (key, vars) => translate(state.lang, key, vars);

const els = {
  fileInput: document.getElementById('file-input'),
  folderInput: document.getElementById('folder-input'),
  shelfView: document.getElementById('shelf-view'),
  readerView: document.getElementById('reader-view'),
  // Shelf
  shelfMain: document.getElementById('shelf-main'),
  brandName: document.getElementById('brand-name'),
  shelfCountPill: document.getElementById('shelf-count-pill'),
  btnLangShelf: document.getElementById('btn-lang-shelf'),
  btnFolderTrigger: document.getElementById('btn-folder-trigger'),
  btnEmptyFolder: document.getElementById('btn-empty-folder'),
  shelfSearchWrap: document.getElementById('shelf-search-wrap'),
  shelfSearch: document.getElementById('shelf-search'),
  btnThemeShelf: document.getElementById('btn-theme-shelf'),
  recentBanner: document.getElementById('recent-banner'),
  recentCover: document.getElementById('recent-cover'),
  recentTitle: document.getElementById('recent-title'),
  recentMeta: document.getElementById('recent-meta'),
  recentProgressFill: document.getElementById('recent-progress-fill'),
  recentProgressText: document.getElementById('recent-progress-text'),
  btnRecentContinue: document.getElementById('btn-recent-continue'),
  btnRecentJump: document.getElementById('btn-recent-jump'),
  shelfEmpty: document.getElementById('shelf-empty'),
  shelfGridSection: document.getElementById('shelf-grid-section'),
  shelfSectionTitle: document.getElementById('shelf-section-title'),
  bookGrid: document.getElementById('book-grid'),
  shelfLoadMoreWrap: document.getElementById('shelf-load-more-wrap'),
  btnLoadMore: document.getElementById('btn-load-more'),
  shelfNoMatch: document.getElementById('shelf-no-match'),
  // Batch / Folder Import Modal
  batchModal: document.getElementById('batch-modal'),
  batchModalTitle: document.getElementById('batch-modal-title'),
  batchModalSub: document.getElementById('batch-modal-sub'),
  btnBatchClose: document.getElementById('btn-batch-close'),
  batchPickerView: document.getElementById('batch-picker-view'),
  batchFilter: document.getElementById('batch-filter'),
  btnBatchAll: document.getElementById('btn-batch-all'),
  btnBatchNone: document.getElementById('btn-batch-none'),
  batchList: document.getElementById('batch-list'),
  batchSelectedSummary: document.getElementById('batch-selected-summary'),
  btnBatchCancel: document.getElementById('btn-batch-cancel'),
  btnBatchStart: document.getElementById('btn-batch-start'),
  batchProgressView: document.getElementById('batch-progress-view'),
  batchProgressTitle: document.getElementById('batch-progress-title'),
  batchProgressFill: document.getElementById('batch-progress-fill'),
  batchProgressPct: document.getElementById('batch-progress-pct'),
  batchProgressDetail: document.getElementById('batch-progress-detail'),
  btnBatchAbort: document.getElementById('btn-batch-abort'),
  // Reader
  btnBackShelf: document.getElementById('btn-back-shelf'),
  btnToc: document.getElementById('btn-toc'),
  btnTocClose: document.getElementById('btn-toc-close'),
  bookTitle: document.getElementById('book-title'),
  btnPrev: document.getElementById('btn-prev'),
  btnNext: document.getElementById('btn-next'),
  btnFooterPrev: document.getElementById('btn-footer-prev'),
  btnFooterNext: document.getElementById('btn-footer-next'),
  chapterCounter: document.getElementById('chapter-counter'),
  chapterFooterMeta: document.getElementById('chapter-footer-meta'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  zoomLabel: document.getElementById('zoom-label'),
  btnAddBookmark: document.getElementById('btn-add-bookmark'),
  btnFontReader: document.getElementById('btn-font-reader'),
  btnLangReader: document.getElementById('btn-lang-reader'),
  btnThemeReader: document.getElementById('btn-theme-reader'),
  progressFill: document.getElementById('read-progress-fill'),
  workspace: document.getElementById('workspace'),
  tocDrawer: document.getElementById('toc-drawer'),
  tocBackdrop: document.getElementById('toc-backdrop'),
  tabToc: document.getElementById('tab-toc'),
  tabBookmarks: document.getElementById('tab-bookmarks'),
  drawerBmCount: document.getElementById('drawer-bm-count'),
  tocList: document.getElementById('toc-list'),
  bookmarkPanel: document.getElementById('bookmark-panel'),
  btnDrawerAddBm: document.getElementById('btn-drawer-add-bm'),
  bookmarkList: document.getElementById('bookmark-list'),
  viewport: document.getElementById('reader-viewport'),
  content: document.getElementById('epub-content'),
  // Jump modal
  jumpModal: document.getElementById('jump-modal'),
  jumpModalTitle: document.getElementById('jump-modal-title'),
  jumpModalSub: document.getElementById('jump-modal-sub'),
  btnJumpClose: document.getElementById('btn-jump-close'),
  jumpTabChapters: document.getElementById('jump-tab-chapters'),
  jumpTabBookmarks: document.getElementById('jump-tab-bookmarks'),
  jumpBmCount: document.getElementById('jump-bm-count'),
  btnJumpResume: document.getElementById('btn-jump-resume'),
  jumpChaptersList: document.getElementById('jump-chapters-list'),
  jumpBookmarksList: document.getElementById('jump-bookmarks-list'),
  // Bookmark modal
  bmModal: document.getElementById('bm-modal'),
  btnBmClose: document.getElementById('btn-bm-close'),
  btnBmCancel: document.getElementById('btn-bm-cancel'),
  bmForm: document.getElementById('bm-form'),
  bmQuotePreview: document.getElementById('bm-quote-preview'),
  bmNoteInput: document.getElementById('bm-note-input'),
  // Overlays
  dropOverlay: document.getElementById('drop-overlay'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
function showToast(message, durationMs = 3400) {
  if (!message) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, durationMs);
}

function formatRelativeTime(ts) {
  if (!ts) return t('timeUnread');
  const diff = Date.now() - ts;
  if (diff < 60 * 1000) return t('timeJustNow');
  if (diff < 60 * 60 * 1000) return t('timeMinAgo', { n: Math.floor(diff / 60000) });
  if (diff < 24 * 60 * 60 * 1000) return t('timeHourAgo', { n: Math.floor(diff / 3600000) });
  const d = new Date(ts);
  if (state.lang === 'zh') return d.getMonth() + 1 + '月' + d.getDate() + '日';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function createBookmarkElement(bm, { onOpen, onDelete }) {
  const item = document.createElement('div');
  item.className = 'bm-item';
  item.addEventListener('click', onOpen);

  const top = document.createElement('div');
  top.className = 'bm-item-top';

  const note = document.createElement('div');
  note.className = 'bm-item-note';
  note.textContent = bm.note
    ? '★ ' + bm.note
    : '★ ' + (bm.chapterTitle || t('fallbackChapter', { n: bm.chapterIndex + 1 }));

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'danger-btn';
  del.textContent = t('cardDelete');
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    onDelete();
  });

  top.appendChild(note);
  top.appendChild(del);

  const quote = document.createElement('p');
  quote.className = 'bm-item-quote';
  quote.textContent = bm.quote || bm.chapterTitle || t('fallbackMarkedSpot');

  const metaRow = document.createElement('div');
  metaRow.className = 'bm-item-meta';
  const chSpan = document.createElement('span');
  chSpan.textContent = bm.chapterTitle || t('fallbackChapter', { n: bm.chapterIndex + 1 });
  const timeSpan = document.createElement('span');
  timeSpan.textContent = formatRelativeTime(bm.createdAt);
  metaRow.appendChild(chSpan);
  metaRow.appendChild(timeSpan);

  item.appendChild(top);
  item.appendChild(quote);
  item.appendChild(metaRow);
  return item;
}

const reader = createReaderController({
  state,
  els,
  t,
  showToast,
  createBookmarkElement,
});

function switchView(view) {
  state.view = view;
  document.body.dataset.view = view;
  els.shelfView.hidden = view !== 'shelf';
  els.readerView.hidden = view !== 'reader';
  if (view === 'shelf') {
    document.body.classList.remove('toolbar-auto-hidden');
  }
}

async function openBookByKey(bookKey, jumpTarget) {
  try {
    const [rawMeta, fileRec] = await Promise.all([
      idbGet(META_STORE, bookKey),
      idbGet(FILES_STORE, bookKey),
    ]);
    const blob =
      fileRec &&
      (fileRec.blob ||
        (fileRec.bytes ? new Blob([fileRec.bytes], { type: 'application/epub+zip' }) : null));
    if (!rawMeta || !blob) {
      showToast(t('toastNotFound'));
      return;
    }

    const meta = stripLegacyHeavyMeta(rawMeta);
    let showedOpeningToast = false;
    const openToastTimer = setTimeout(() => {
      showedOpeningToast = true;
      showToast(t('toastOpening', { title: meta.title }), 4000);
    }, 220);

    let parsed;
    try {
      parsed = await parseEpubStructure(blob, meta.fileName || meta.title, {
        extractCover: false,
        t,
      });
    } finally {
      clearTimeout(openToastTimer);
    }

    reader.revokeChapterUrls();
    reader.resetLayoutWidth();

    const mergedProgress = pickNewerProgress(meta.progress, readLocalProgress(bookKey));
    meta.progress = mergedProgress;
    meta.lastReadAt = Date.now();
    meta.updatedAt = meta.lastReadAt;
    if (!Array.isArray(meta.bookmarks)) meta.bookmarks = [];

    state.activeBook = {
      key: bookKey,
      title: parsed.title,
      author: parsed.author,
      chapters: parsed.chapters,
      toc: parsed.toc,
      imageMap: parsed.imageMap,
      zip: parsed.zip,
    };
    state.activeMeta = meta;

    if (mergedProgress && typeof mergedProgress.fontScale === 'number') {
      state.fontScale = Math.max(75, Math.min(150, Math.round(mergedProgress.fontScale)));
    } else {
      state.fontScale = 100;
    }
    els.zoomLabel.textContent = state.fontScale + '%';
    els.bookTitle.textContent = parsed.title;
    document.title = t('docTitleReader', { title: parsed.title });

    switchView('reader');
    reader.setTocOpen(false);
    reader.renderReaderToc();
    reader.renderReaderBookmarks();
    reader.updateLayout(els.workspace.clientWidth || window.innerWidth);

    let startChapter = 0;
    let restore = null;
    if (jumpTarget && typeof jumpTarget.chapterIndex === 'number') {
      startChapter = jumpTarget.chapterIndex;
      restore = {
        anchor: jumpTarget.anchor || null,
        scrollTop: jumpTarget.scrollTop || 0,
        fragment: jumpTarget.fragment || '',
      };
    } else if (mergedProgress && typeof mergedProgress.chapterIndex === 'number') {
      startChapter = mergedProgress.chapterIndex;
      restore = {
        anchor: mergedProgress.anchor || null,
        scrollTop: mergedProgress.scrollTop || 0,
        fragment: '',
      };
    }

    await reader.renderChapter(startChapter, restore);
    if (showedOpeningToast) els.toast.hidden = true;
  } catch (err) {
    showToast(t('toastOpenFailed', { err: err && err.message ? err.message : '' }), 5000);
  }
}

async function closeReaderToShelf(save = true) {
  if (save && state.activeBook && state.activeMeta) {
    reader.captureAnchor();
    reader.saveProgressNow();
  }
  state.chapterRenderSeq += 1;
  reader.resetLayoutWidth();
  reader.setTocOpen(false);
  reader.revokeChapterUrls();
  els.content.innerHTML = '';
  state.activeBook = null;
  state.activeMeta = null;
  switchView('shelf');
  await shelf.loadLibraryMeta();
}

const shelf = createShelfController({
  state,
  els,
  t,
  showToast,
  formatRelativeTime,
  createBookmarkElement,
  openBookByKey,
  closeReaderToShelf,
});

const importer = createImportController({
  state,
  els,
  t,
  showToast,
  loadLibraryMeta: shelf.loadLibraryMeta,
  openBookByKey,
});

// ==================== THEME, FONT & LANGUAGE ====================
const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const isDark =
    state.themeMode === 'dark'
      ? true
      : state.themeMode === 'light'
        ? false
        : darkMedia.matches;
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  const labelMap = {
    dark: t('themeDark'),
    system: darkMedia.matches ? t('themeSysDark') : t('themeSysLight'),
    light: t('themeLight'),
  };
  const label = labelMap[state.themeMode] || t('themeDark');
  els.btnThemeShelf.textContent = label;
  els.btnThemeReader.textContent = label;
}

function cycleTheme() {
  const order = ['dark', 'system', 'light'];
  state.themeMode = order[(order.indexOf(state.themeMode) + 1) % order.length];
  try {
    localStorage.setItem(THEME_KEY, state.themeMode);
  } catch {}
  applyTheme();
}

function applyFontFamily() {
  els.content.dataset.font = state.fontFamily;
  els.btnFontReader.textContent = state.fontFamily === 'serif' ? t('fontSerif') : t('fontSans');
}

function toggleFontFamily() {
  state.fontFamily = state.fontFamily === 'serif' ? 'sans' : 'serif';
  try {
    localStorage.setItem(FONT_KEY, state.fontFamily);
  } catch {}
  applyFontFamily();
}

function applyLanguage() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  const nextBtnLabel = state.lang === 'zh' ? 'EN' : '中';
  els.btnLangShelf.textContent = nextBtnLabel;
  els.btnLangReader.textContent = nextBtnLabel;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });

  applyTheme();
  applyFontFamily();
  if (state.view === 'shelf') {
    shelf.renderShelf();
  } else if (state.activeBook) {
    document.title = t('docTitleReader', { title: state.activeBook.title });
    reader.renderReaderBookmarks();
  }
  importer.refreshBatchModalLocale();
  shelf.refreshJumpModalLocale();
}

function toggleLanguage() {
  state.lang = state.lang === 'zh' ? 'en' : 'zh';
  try {
    localStorage.setItem(LANG_KEY, state.lang);
  } catch {}
  applyLanguage();
}

// ==================== BOOKMARK MODAL & TOP-LEVEL EVENTS ====================
function openBookmarkModal() {
  const draft = reader.buildCurrentSpotDraft();
  if (!draft) return;
  state.pendingBookmarkDraft = draft;
  els.bmQuotePreview.textContent = draft.quote;
  els.bmNoteInput.value = '';
  els.bmModal.hidden = false;
  requestAnimationFrame(() => els.bmNoteInput.focus());
}

function closeBookmarkModal() {
  els.bmModal.hidden = true;
  state.pendingBookmarkDraft = null;
}

els.bmForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.pendingBookmarkDraft || !state.activeMeta) return;
  const draft = state.pendingBookmarkDraft;
  const bm = {
    id: 'bm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    chapterIndex: draft.chapterIndex,
    chapterTitle: draft.chapterTitle,
    anchor: draft.anchor,
    scrollTop: draft.scrollTop,
    quote: draft.quote,
    note: cleanText(els.bmNoteInput.value, 80),
    createdAt: Date.now(),
  };
  if (!Array.isArray(state.activeMeta.bookmarks)) state.activeMeta.bookmarks = [];
  state.activeMeta.bookmarks.unshift(bm);
  state.activeMeta.updatedAt = Date.now();
  await idbPutMeta(state.activeMeta);
  closeBookmarkModal();
  reader.renderReaderBookmarks();
  showToast(t('toastBmSaved'));
});

darkMedia.addEventListener('change', applyTheme);
els.btnThemeShelf.addEventListener('click', cycleTheme);
els.btnThemeReader.addEventListener('click', cycleTheme);
els.btnLangShelf.addEventListener('click', toggleLanguage);
els.btnLangReader.addEventListener('click', toggleLanguage);
els.btnFontReader.addEventListener('click', toggleFontFamily);

els.btnBackShelf.addEventListener('click', () => closeReaderToShelf(true));
els.btnToc.addEventListener('click', () => reader.setTocOpen(!state.tocOpen));
els.btnTocClose.addEventListener('click', () => reader.setTocOpen(false));
els.tocBackdrop.addEventListener('click', () => reader.setTocOpen(false));
els.tabToc.addEventListener('click', () => reader.switchDrawerTab('toc'));
els.tabBookmarks.addEventListener('click', () => reader.switchDrawerTab('bookmarks'));

els.btnPrev.addEventListener('click', () => reader.renderChapter(state.chapterIndex - 1));
els.btnNext.addEventListener('click', () => reader.renderChapter(state.chapterIndex + 1));
els.btnFooterPrev.addEventListener('click', () => reader.renderChapter(state.chapterIndex - 1));
els.btnFooterNext.addEventListener('click', () => reader.renderChapter(state.chapterIndex + 1));

els.btnZoomIn.addEventListener('click', () => {
  state.fontScale = Math.min(150, state.fontScale + 10);
  els.zoomLabel.textContent = state.fontScale + '%';
  reader.updateLayout(els.workspace.clientWidth);
  reader.scheduleSaveProgress();
});
els.btnZoomOut.addEventListener('click', () => {
  state.fontScale = Math.max(75, state.fontScale - 10);
  els.zoomLabel.textContent = state.fontScale + '%';
  reader.updateLayout(els.workspace.clientWidth);
  reader.scheduleSaveProgress();
});

els.btnAddBookmark.addEventListener('click', openBookmarkModal);
els.btnDrawerAddBm.addEventListener('click', openBookmarkModal);
els.btnBmClose.addEventListener('click', closeBookmarkModal);
els.btnBmCancel.addEventListener('click', closeBookmarkModal);
els.bmModal.addEventListener('click', (e) => {
  if (e.target === els.bmModal) closeBookmarkModal();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!els.bmModal.hidden) return closeBookmarkModal();
    if (!els.jumpModal.hidden) return shelf.closeJumpModal();
    if (!els.batchModal.hidden && !state.batchRunning) return importer.closeBatchModal();
    if (state.tocOpen) return reader.setTocOpen(false);
    return;
  }
  if (
    state.view !== 'reader' ||
    !els.bmModal.hidden ||
    !els.jumpModal.hidden ||
    !els.batchModal.hidden
  ) {
    return;
  }
  const tEl = e.target;
  if (
    tEl &&
    (tEl.isContentEditable ||
      tEl.tagName === 'TEXTAREA' ||
      tEl.tagName === 'SELECT' ||
      (tEl.tagName === 'INPUT' && tEl.type !== 'file'))
  ) {
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    reader.renderChapter(state.chapterIndex - 1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    reader.renderChapter(state.chapterIndex + 1);
  }
});

// ==================== BOOT & SERVICE WORKER ====================
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1')
) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

applyLanguage();
shelf.loadLibraryMeta();
