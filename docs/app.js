// InkLeaf Reader (墨叶阅读) — Local-First Bilingual (ZH / EN) EPUB Bookshelf & Dark Reader
// Low-memory streaming Blob architecture + native top-level DOM for Chrome Ask Gemini.
import {
  FILES_STORE,
  META_STORE,
  TOC_STORE,
  getBookPercent,
  getLastReadTimestamp,
  idbDeleteBook,
  idbGet,
  idbGetAllMeta,
  idbPutMeta,
  idbSaveBook,
  pickNewerProgress,
  pickRecentBook,
  readLocalProgress,
  removeLocalProgress,
  sortBooksForShelf,
  stripLegacyHeavyMeta,
} from './lib/db.js';
import { cleanText, parseEpubStructure } from './lib/epub.js';
import { LANG_KEY, detectInitialLang, translate } from './lib/i18n.js';
import { createReaderController } from './lib/reader.js';
import { computeBlobKey } from './lib/zip.js';

const THEME_KEY = 'inkleaf-theme';
const FONT_KEY = 'inkleaf-font';
const SHELF_BATCH_SIZE = 36;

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

// ==================== 1. UTILITIES ====================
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

function yieldToBrowser() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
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

function makeFallbackCover(title) {
  const wrap = document.createElement('div');
  wrap.className = 'fallback-cover';
  const mark = document.createElement('div');
  mark.className = 'fallback-cover-mark';
  mark.textContent = (title || 'B').trim().slice(0, 1).toUpperCase();
  const label = document.createElement('div');
  label.className = 'fallback-cover-title';
  label.textContent = title || t('fallbackUntitled');
  wrap.appendChild(mark);
  wrap.appendChild(label);
  return wrap;
}

function renderCoverInto(container, coverDataUrl, title) {
  container.innerHTML = '';
  if (coverDataUrl) {
    const img = document.createElement('img');
    img.src = coverDataUrl;
    img.alt = title || 'Cover';
    img.loading = 'lazy';
    img.decoding = 'async';
    container.appendChild(img);
  } else {
    container.appendChild(makeFallbackCover(title));
  }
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

// ==================== 2. THEME & LANGUAGE ====================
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

function cycleTheme() {
  const order = ['dark', 'system', 'light'];
  state.themeMode = order[(order.indexOf(state.themeMode) + 1) % order.length];
  try {
    localStorage.setItem(THEME_KEY, state.themeMode);
  } catch {}
  applyTheme();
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
    renderShelf();
  } else if (state.activeBook) {
    document.title = t('docTitleReader', { title: state.activeBook.title });
    reader.renderReaderBookmarks();
  }
  if (!els.batchModal.hidden && !state.batchRunning) {
    updateBatchModalHeader();
    renderBatchList();
  }
  if (!els.jumpModal.hidden && state.jumpBookKey) {
    const meta = state.books.find((b) => b.key === state.jumpBookKey);
    if (meta) {
      els.jumpModalSub.textContent = t('jumpProgressSub', {
        spot: getBookSpotLabel(meta),
        pct: getBookPercent(meta),
      });
      els.btnJumpResume.textContent = meta.progress ? t('jumpResume') : t('jumpFromStart');
      renderJumpBookmarks(meta);
    }
  }
}

function toggleLanguage() {
  state.lang = state.lang === 'zh' ? 'en' : 'zh';
  try {
    localStorage.setItem(LANG_KEY, state.lang);
  } catch {}
  applyLanguage();
}

darkMedia.addEventListener('change', applyTheme);
els.btnThemeShelf.addEventListener('click', cycleTheme);
els.btnThemeReader.addEventListener('click', cycleTheme);
els.btnLangShelf.addEventListener('click', toggleLanguage);
els.btnLangReader.addEventListener('click', toggleLanguage);
els.btnFontReader.addEventListener('click', toggleFontFamily);

// ==================== 3. BOOKSHELF ====================
async function loadLibraryMeta() {
  try {
    const rawAll = await idbGetAllMeta();
    const lean = rawAll.map((rec) => {
      const clean = stripLegacyHeavyMeta(rec);
      const localProg = readLocalProgress(clean.key);
      const merged = pickNewerProgress(clean.progress, localProg);
      if (merged) {
        clean.progress = merged;
        if ((merged.updatedAt || 0) > (clean.lastReadAt || 0)) {
          clean.lastReadAt = merged.updatedAt;
        }
        if ((merged.updatedAt || 0) > (clean.updatedAt || 0)) {
          clean.updatedAt = merged.updatedAt;
        }
      }
      if (!Array.isArray(clean.bookmarks)) clean.bookmarks = [];
      return clean;
    });
    state.books = sortBooksForShelf(lean);
  } catch {
    state.books = [];
  }
  renderShelf();
}

function getBookSpotLabel(meta) {
  if (!meta || !meta.progress) {
    return t('spotNotStarted', { total: meta.chapterCount || 0 });
  }
  const chIdx = meta.progress.chapterIndex || 0;
  const total = meta.chapterCount || 1;
  const chTitle = meta.progress.chapterTitle || t('fallbackChapter', { n: chIdx + 1 });
  return t('spotChapter', { ch: chIdx + 1, total, title: chTitle });
}

function getFilteredBooks() {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return state.books;
  return state.books.filter(
    (b) =>
      (b.title || '').toLowerCase().includes(q) ||
      (b.author || '').toLowerCase().includes(q) ||
      (b.fileName || '').toLowerCase().includes(q),
  );
}

function buildBookCard(meta) {
  const card = document.createElement('article');
  card.className = 'book-card';
  card.setAttribute('role', 'listitem');

  const top = document.createElement('div');
  top.className = 'book-card-top';
  top.addEventListener('click', () => openBookByKey(meta.key));

  const cover = document.createElement('div');
  cover.className = 'book-cover';
  renderCoverInto(cover, meta.coverDataUrl, meta.title);

  const info = document.createElement('div');
  info.className = 'book-meta';

  const h3 = document.createElement('h3');
  h3.className = 'book-card-title';
  h3.textContent = meta.title;

  const author = document.createElement('div');
  author.className = 'book-card-author';
  author.textContent = meta.author || meta.fileName || t('cardLocalEpub');

  const spot = document.createElement('div');
  spot.className = 'book-card-spot';
  spot.textContent = getBookSpotLabel(meta);

  const progRow = document.createElement('div');
  progRow.className = 'book-card-progress';
  const track = document.createElement('div');
  track.className = 'progress-track';
  const fill = document.createElement('div');
  fill.className = 'progress-fill';
  const cardPct = getBookPercent(meta);
  fill.style.width = cardPct + '%';
  track.appendChild(fill);
  const pctText = document.createElement('span');
  pctText.className = 'progress-text';
  pctText.textContent = cardPct + '%';
  progRow.appendChild(track);
  progRow.appendChild(pctText);

  info.appendChild(h3);
  info.appendChild(author);
  info.appendChild(spot);
  info.appendChild(progRow);
  top.appendChild(cover);
  top.appendChild(info);

  const foot = document.createElement('div');
  foot.className = 'book-card-foot';

  const badges = document.createElement('div');
  badges.className = 'book-card-badges';
  const timeSpan = document.createElement('span');
  timeSpan.textContent = formatRelativeTime(getLastReadTimestamp(meta));
  badges.appendChild(timeSpan);
  const bms = (meta.bookmarks || []).length;
  if (bms > 0) {
    const bmSpan = document.createElement('span');
    bmSpan.className = 'bm-pill';
    bmSpan.textContent = '★ ' + bms;
    badges.appendChild(bmSpan);
  }

  const btns = document.createElement('div');
  btns.className = 'book-card-btns';

  const btnRead = document.createElement('button');
  btnRead.type = 'button';
  btnRead.className = 'card-action-btn primary';
  btnRead.textContent = meta.progress ? t('cardContinue') : t('cardStart');
  btnRead.addEventListener('click', () => openBookByKey(meta.key));

  const btnJump = document.createElement('button');
  btnJump.type = 'button';
  btnJump.className = 'card-action-btn';
  btnJump.textContent = t('cardJump');
  btnJump.addEventListener('click', () => openJumpModal(meta.key));

  const btnDel = document.createElement('button');
  btnDel.type = 'button';
  btnDel.className = 'danger-btn';
  btnDel.title = t('cardDeleteTitle');
  btnDel.textContent = t('cardDelete');
  btnDel.addEventListener('click', () => confirmDeleteBook(meta));

  btns.appendChild(btnRead);
  btns.appendChild(btnJump);
  btns.appendChild(btnDel);

  foot.appendChild(badges);
  foot.appendChild(btns);
  card.appendChild(top);
  card.appendChild(foot);
  return card;
}

function renderShelf() {
  const count = state.books.length;
  els.shelfCountPill.textContent =
    count === 1 ? t('countBookSingle') : t('countBooks', { count });
  els.shelfSearchWrap.hidden = count < 2;

  if (count === 0) {
    els.recentBanner.hidden = true;
    els.shelfGridSection.hidden = true;
    els.shelfEmpty.hidden = false;
    document.title = t('docTitleEmpty');
    return;
  }

  els.shelfEmpty.hidden = true;
  els.shelfGridSection.hidden = false;
  document.title = t('docTitleShelf', { count });

  const recent = pickRecentBook(state.books);
  els.recentBanner.hidden = false;
  renderCoverInto(els.recentCover, recent.coverDataUrl, recent.title);
  els.recentTitle.textContent = recent.title;
  const pct = getBookPercent(recent);
  const bmCount = (recent.bookmarks || []).length;
  const bmLabel =
    bmCount === 1 ? t('recentBookmarksMetaSingle') : t('recentBookmarksMeta', { n: bmCount });
  els.recentMeta.textContent =
    getBookSpotLabel(recent) +
    (bmCount ? ' · ' + bmLabel : '') +
    ' · ' +
    formatRelativeTime(getLastReadTimestamp(recent));
  els.recentProgressFill.style.width = pct + '%';
  els.recentProgressText.textContent = pct + '%';
  els.btnRecentContinue.textContent = recent.progress ? t('btnContinue') : t('btnStart');
  els.btnRecentContinue.onclick = () => openBookByKey(recent.key);
  els.btnRecentJump.onclick = () => openJumpModal(recent.key);

  const q = state.searchQuery.trim();
  const filtered = getFilteredBooks();
  els.shelfSectionTitle.textContent = q
    ? t('sectionSearchResult', { shown: filtered.length, total: count })
    : t('sectionAllBooks', { count });

  const limit = Math.min(filtered.length, state.shelfVisibleCount);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < limit; i++) {
    frag.appendChild(buildBookCard(filtered[i]));
  }
  els.bookGrid.innerHTML = '';
  els.bookGrid.appendChild(frag);
  els.shelfNoMatch.hidden = filtered.length > 0;

  const remaining = filtered.length - limit;
  els.shelfLoadMoreWrap.hidden = remaining <= 0;
  if (remaining > 0) {
    els.btnLoadMore.textContent = t('btnLoadMore', { n: remaining });
  }
}

function appendNextShelfBatch() {
  const filtered = getFilteredBooks();
  if (state.shelfVisibleCount >= filtered.length) return;
  const start = state.shelfVisibleCount;
  const nextLimit = Math.min(filtered.length, start + SHELF_BATCH_SIZE);
  state.shelfVisibleCount = nextLimit;
  const frag = document.createDocumentFragment();
  for (let i = start; i < nextLimit; i++) {
    frag.appendChild(buildBookCard(filtered[i]));
  }
  els.bookGrid.appendChild(frag);
  const remaining = filtered.length - nextLimit;
  els.shelfLoadMoreWrap.hidden = remaining <= 0;
  if (remaining > 0) {
    els.btnLoadMore.textContent = t('btnLoadMore', { n: remaining });
  }
}

async function confirmDeleteBook(meta) {
  if (!window.confirm(t('toastConfirmDelete', { title: meta.title }))) {
    return;
  }
  try {
    await idbDeleteBook(meta.key);
    removeLocalProgress(meta.key);
    if (state.activeMeta && state.activeMeta.key === meta.key) {
      closeReaderToShelf(false);
    }
    await loadLibraryMeta();
    showToast(t('toastDeleted', { title: meta.title }));
  } catch {
    showToast(t('toastDeleteFailed'));
  }
}

// ==================== 4. SINGLE & FOLDER BATCH IMPORT ====================
async function importSingleBlob(blob, fileName) {
  const key = await computeBlobKey(blob);
  const existing = await idbGet(META_STORE, key).catch(() => null);
  const parsed = await parseEpubStructure(blob, fileName, {
    extractCover: !existing || !existing.coverDataUrl,
    t,
  });

  const now = Date.now();
  const savedProgress = pickNewerProgress(existing && existing.progress, readLocalProgress(key));
  const meta = {
    key,
    title: parsed.title,
    author: parsed.author,
    fileName,
    size: blob.size || 0,
    chapterCount: parsed.chapters.length,
    coverDataUrl: (existing && existing.coverDataUrl) || parsed.coverDataUrl || null,
    progress: savedProgress,
    bookmarks: (existing && Array.isArray(existing.bookmarks) && existing.bookmarks) || [],
    addedAt: (existing && existing.addedAt) || now,
    lastReadAt:
      (existing && existing.lastReadAt) ||
      (savedProgress && savedProgress.updatedAt) ||
      0,
    updatedAt: (existing && existing.updatedAt) || now,
  };
  const tocRecord = {
    key,
    chapters: parsed.chapters,
    toc: parsed.toc,
  };

  const storeBlob =
    blob.type === 'application/epub+zip'
      ? blob
      : blob.slice(0, blob.size, 'application/epub+zip');
  await idbSaveBook(meta, tocRecord, storeBlob);
  return { key, title: parsed.title, existed: Boolean(existing) };
}

async function handleIncomingFiles(files, { forcePicker = false, sourceLabel = '' } = {}) {
  const epubs = Array.from(files || []).filter(
    (f) => f && (/\.epub$/i.test(f.name) || f.type === 'application/epub+zip'),
  );
  if (!epubs.length) {
    showToast(t('toastNoEpub'));
    return;
  }

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  if (epubs.length === 1 && !forcePicker) {
    const f = epubs[0];
    try {
      showToast(t('toastParsing', { name: f.name }), 8000);
      const res = await importSingleBlob(f, f.name);
      await loadLibraryMeta();
      await openBookByKey(res.key);
      showToast(t('toastImported', { title: res.title }));
    } catch (err) {
      showToast(
        (f.name || 'EPUB') + ': ' + (err && err.message ? err.message : t('toastParseFailed')),
        5500,
      );
    }
    return;
  }

  openBatchModal(epubs, sourceLabel || t('sourceSelectedFiles'));
}

function updateBatchModalHeader() {
  const totalSize = state.batchItems.reduce((acc, it) => acc + it.size, 0);
  const existingCount = state.batchItems.filter((it) => it.exists).length;
  els.batchModalTitle.textContent = t('batchTitle', { source: state.batchSourceLabel });
  els.batchModalSub.textContent = existingCount
    ? t('batchSubWithDup', {
        total: state.batchItems.length,
        size: formatBytes(totalSize),
        dup: existingCount,
      })
    : t('batchSub', { total: state.batchItems.length, size: formatBytes(totalSize) });
}

function openBatchModal(epubs, sourceLabel) {
  const existingSigs = new Set(
    state.books.map((b) => (b.fileName || '').toLowerCase() + '::' + (b.size || 0)),
  );

  const sorted = epubs.slice().sort((a, b) => {
    const pa = (a.webkitRelativePath || a._relPath || a.name).toLowerCase();
    const pb = (b.webkitRelativePath || b._relPath || b.name).toLowerCase();
    return pa.localeCompare(pb, state.lang === 'zh' ? 'zh-CN' : 'en');
  });

  state.batchSourceLabel = sourceLabel;
  state.batchItems = sorted.map((file, idx) => {
    const relPath = file.webkitRelativePath || file._relPath || file.name;
    const exists = existingSigs.has(file.name.toLowerCase() + '::' + (file.size || 0));
    return {
      id: idx,
      file,
      name: file.name,
      relPath,
      size: file.size || 0,
      exists,
      selected: !exists,
    };
  });

  state.batchFilter = '';
  state.batchRunning = false;
  state.batchAborted = false;
  els.batchFilter.value = '';
  updateBatchModalHeader();

  els.batchPickerView.hidden = false;
  els.batchProgressView.hidden = true;
  els.btnBatchClose.hidden = false;
  renderBatchList();
  els.batchModal.hidden = false;
}

function closeBatchModal() {
  if (state.batchRunning) return;
  els.batchModal.hidden = true;
  state.batchItems = [];
  els.batchList.innerHTML = '';
}

function updateBatchSummary() {
  let selectedCount = 0;
  let selectedSize = 0;
  for (const it of state.batchItems) {
    if (it.selected) {
      selectedCount += 1;
      selectedSize += it.size;
    }
  }
  els.batchSelectedSummary.textContent = t('batchSummary', {
    sel: selectedCount,
    total: state.batchItems.length,
    size: formatBytes(selectedSize),
  });
  els.btnBatchStart.disabled = selectedCount === 0;
  els.btnBatchStart.textContent =
    selectedCount > 0 ? t('batchStartBtn', { n: selectedCount }) : t('batchStartEmpty');
}

function renderBatchList() {
  const q = state.batchFilter.trim().toLowerCase();
  const frag = document.createDocumentFragment();
  let shown = 0;
  for (const item of state.batchItems) {
    if (q && !item.name.toLowerCase().includes(q) && !item.relPath.toLowerCase().includes(q)) {
      continue;
    }
    shown += 1;
    const row = document.createElement('label');
    row.className = 'batch-row';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = item.selected;
    cb.addEventListener('change', () => {
      item.selected = cb.checked;
      updateBatchSummary();
    });

    const info = document.createElement('div');
    info.className = 'batch-row-info';
    const nameEl = document.createElement('div');
    nameEl.className = 'batch-row-name';
    nameEl.textContent = item.name.replace(/\.epub$/i, '');
    info.appendChild(nameEl);

    if (item.relPath !== item.name) {
      const sub = document.createElement('div');
      sub.className = 'batch-row-sub';
      sub.textContent = item.relPath;
      info.appendChild(sub);
    }

    row.appendChild(cb);
    row.appendChild(info);

    if (item.exists) {
      const tag = document.createElement('span');
      tag.className = 'batch-row-tag';
      tag.textContent = t('batchTagExists');
      row.appendChild(tag);
    }

    const sizeEl = document.createElement('span');
    sizeEl.className = 'batch-row-size';
    sizeEl.textContent = formatBytes(item.size);
    row.appendChild(sizeEl);

    frag.appendChild(row);
  }

  els.batchList.innerHTML = '';
  if (shown === 0) {
    const empty = document.createElement('div');
    empty.className = 'bm-empty';
    empty.textContent = t('batchNoMatch');
    els.batchList.appendChild(empty);
  } else {
    els.batchList.appendChild(frag);
  }
  updateBatchSummary();
}

async function runBatchStreamingImport() {
  const queue = state.batchItems.filter((it) => it.selected);
  if (!queue.length || state.batchRunning) return;

  state.batchRunning = true;
  state.batchAborted = false;
  els.batchPickerView.hidden = true;
  els.batchProgressView.hidden = false;
  els.btnBatchClose.hidden = true;
  els.btnBatchAbort.disabled = false;
  els.btnBatchAbort.textContent = t('batchAbortBtn');

  const total = queue.length;
  let added = 0;
  let updated = 0;
  let failed = 0;

  for (let i = 0; i < total; i++) {
    if (state.batchAborted) break;
    const item = queue[i];
    const pct = Math.round((i / total) * 100);
    els.batchProgressTitle.textContent = t('batchProgressTitle', {
      cur: i + 1,
      total,
      name: item.name.replace(/\.epub$/i, ''),
    });
    els.batchProgressFill.style.width = pct + '%';
    els.batchProgressPct.textContent = pct + '%';
    els.batchProgressDetail.textContent =
      t('batchProgressDetail', { added, updated }) +
      (failed ? t('batchProgressFailed', { failed }) : '');

    try {
      const res = await importSingleBlob(item.file, item.name);
      if (res.existed) updated += 1;
      else added += 1;
    } catch {
      failed += 1;
    }

    item.file = null;
    await yieldToBrowser();
  }

  els.batchProgressFill.style.width = '100%';
  els.batchProgressPct.textContent = '100%';

  state.batchRunning = false;
  closeBatchModal();
  state.shelfVisibleCount = SHELF_BATCH_SIZE;
  await loadLibraryMeta();

  const parts = [];
  if (added) parts.push(t('batchDoneAdded', { n: added }));
  if (updated) parts.push(t('batchDoneUpdated', { n: updated }));
  if (failed) parts.push(t('batchDoneFailed', { n: failed }));
  const summary =
    (parts.join(t('batchDoneJoiner')) || t('batchDoneNone')) +
    (state.batchAborted ? t('batchDoneAborted') : '');
  showToast(t('batchDonePrefix') + summary, 5000);
}

async function collectDroppedFiles(dataTransfer) {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((it) => (typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null))
    .filter(Boolean);

  if (!entries.length) {
    return {
      files: Array.from(dataTransfer.files || []),
      hasDirectory: false,
      folderName: t('sourceDroppedFiles'),
    };
  }

  const collected = [];
  let hasDirectory = false;
  let firstDirName = '';

  async function readEntryNode(entry, prefix) {
    if (entry.isFile) {
      if (!/\.epub$/i.test(entry.name)) return;
      const file = await new Promise((resolve) => entry.file(resolve, () => resolve(null)));
      if (file) {
        file._relPath = prefix ? prefix + '/' + file.name : file.name;
        collected.push(file);
      }
    } else if (entry.isDirectory) {
      hasDirectory = true;
      if (!firstDirName) firstDirName = entry.name;
      const dirReader = entry.createReader();
      const nextPrefix = prefix ? prefix + '/' + entry.name : entry.name;
      while (true) {
        const batch = await new Promise((resolve) =>
          dirReader.readEntries(resolve, () => resolve([])),
        );
        if (!batch || !batch.length) break;
        for (const child of batch) {
          await readEntryNode(child, nextPrefix);
        }
      }
    }
  }

  for (const entry of entries) {
    await readEntryNode(entry, '');
  }

  return {
    files: collected,
    hasDirectory,
    folderName: firstDirName || t('sourceDroppedFolder'),
  };
}

// ==================== 5. JUMP & BOOKMARK MODALS ====================
async function openJumpModal(bookKey, defaultTab = 'chapters') {
  const meta = state.books.find((b) => b.key === bookKey);
  if (!meta) return;
  state.jumpBookKey = bookKey;
  state.jumpTab = defaultTab;
  els.jumpModalTitle.textContent = meta.title;
  els.jumpModalSub.textContent = t('jumpProgressSub', {
    spot: getBookSpotLabel(meta),
    pct: getBookPercent(meta),
  });
  els.jumpBmCount.textContent = String((meta.bookmarks || []).length);
  els.btnJumpResume.textContent = meta.progress ? t('jumpResume') : t('jumpFromStart');

  els.jumpChaptersList.innerHTML = '<div class="bm-empty">' + t('jumpLoadingToc') + '</div>';
  renderJumpBookmarks(meta);
  switchJumpTab(defaultTab);
  els.jumpModal.hidden = false;

  let tocRec = await idbGet(TOC_STORE, bookKey).catch(() => null);
  if (!tocRec) {
    const fullMeta = await idbGet(META_STORE, bookKey).catch(() => null);
    if (fullMeta && (fullMeta.toc || fullMeta.chapters)) {
      tocRec = { key: bookKey, chapters: fullMeta.chapters || [], toc: fullMeta.toc || [] };
    } else {
      const fileRec = await idbGet(FILES_STORE, bookKey).catch(() => null);
      const blob =
        fileRec && (fileRec.blob || (fileRec.bytes ? new Blob([fileRec.bytes]) : null));
      if (blob) {
        try {
          const parsed = await parseEpubStructure(blob, meta.fileName || meta.title, {
            extractCover: false,
            t,
          });
          tocRec = { key: bookKey, chapters: parsed.chapters, toc: parsed.toc };
        } catch {}
      }
    }
  }

  if (state.jumpBookKey !== bookKey) return;
  renderJumpChapters(meta, tocRec);
}

function closeJumpModal() {
  els.jumpModal.hidden = true;
  state.jumpBookKey = null;
}

function switchJumpTab(tab) {
  state.jumpTab = tab;
  const isCh = tab === 'chapters';
  els.jumpTabChapters.classList.toggle('active', isCh);
  els.jumpTabBookmarks.classList.toggle('active', !isCh);
  els.jumpChaptersList.hidden = !isCh;
  els.jumpBookmarksList.hidden = isCh;
}

function renderJumpChapters(meta, tocRec) {
  const currentChIdx = meta.progress ? meta.progress.chapterIndex : -1;
  els.jumpChaptersList.innerHTML = '';
  const tocList =
    tocRec && Array.isArray(tocRec.toc) && tocRec.toc.length
      ? tocRec.toc
      : ((tocRec && tocRec.chapters) || []).map((c, idx) => ({
          label: c.title,
          chapterIndex: idx,
          fragment: '',
          depth: 0,
        }));
  const frag = document.createDocumentFragment();
  for (const item of tocList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toc-item' + (item.chapterIndex === currentChIdx ? ' active' : '');
    btn.style.paddingLeft = 10 + (item.depth || 0) * 14 + 'px';
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      const key = meta.key;
      closeJumpModal();
      openBookByKey(key, {
        chapterIndex: item.chapterIndex,
        fragment: item.fragment || '',
        anchor: null,
        scrollTop: 0,
      });
    });
    frag.appendChild(btn);
  }
  els.jumpChaptersList.appendChild(frag);
}

function renderJumpBookmarks(meta) {
  els.jumpBookmarksList.innerHTML = '';
  const bms = Array.isArray(meta.bookmarks) ? meta.bookmarks : [];
  if (!bms.length) {
    const empty = document.createElement('div');
    empty.className = 'bm-empty';
    empty.textContent = t('bmEmptyModal');
    els.jumpBookmarksList.appendChild(empty);
    return;
  }
  for (const bm of bms) {
    els.jumpBookmarksList.appendChild(
      createBookmarkElement(bm, {
        onOpen: () => {
          const key = meta.key;
          closeJumpModal();
          openBookByKey(key, {
            chapterIndex: bm.chapterIndex,
            anchor: bm.anchor || null,
            scrollTop: bm.scrollTop || 0,
          });
        },
        onDelete: async () => {
          meta.bookmarks = meta.bookmarks.filter((x) => x.id !== bm.id);
          await idbPutMeta(meta);
          els.jumpBmCount.textContent = String(meta.bookmarks.length);
          renderJumpBookmarks(meta);
          renderShelf();
          showToast(t('toastBmRemoved'));
        },
      }),
    );
  }
}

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

// ==================== 6. VIEW SWITCHING & BOOK LIFECYCLE ====================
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
  await loadLibraryMeta();
}

// ==================== 7. UI EVENT WIRING ====================
els.btnFolderTrigger.addEventListener('click', () => els.folderInput.click());
els.btnEmptyFolder.addEventListener('click', () => els.folderInput.click());

els.fileInput.addEventListener('change', (e) => {
  handleIncomingFiles(e.target.files, {
    forcePicker: false,
    sourceLabel: t('sourceSelectedFiles'),
  });
  e.target.value = '';
});

els.folderInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []);
  const firstRel = files[0] && files[0].webkitRelativePath;
  const folderName = firstRel ? firstRel.split('/')[0] : t('sourceSelectedFolder');
  handleIncomingFiles(files, { forcePicker: true, sourceLabel: folderName });
  e.target.value = '';
});

els.btnLoadMore.addEventListener('click', appendNextShelfBatch);
els.shelfSearch.addEventListener('input', (e) => {
  state.searchQuery = e.target.value || '';
  state.shelfVisibleCount = SHELF_BATCH_SIZE;
  renderShelf();
});

els.shelfMain.addEventListener(
  'scroll',
  () => {
    if (state.view !== 'shelf') return;
    const el = els.shelfMain;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 280) {
      appendNextShelfBatch();
    }
  },
  { passive: true },
);

els.btnBatchClose.addEventListener('click', closeBatchModal);
els.btnBatchCancel.addEventListener('click', closeBatchModal);
els.batchModal.addEventListener('click', (e) => {
  if (e.target === els.batchModal && !state.batchRunning) closeBatchModal();
});
els.batchFilter.addEventListener('input', (e) => {
  state.batchFilter = e.target.value || '';
  renderBatchList();
});
els.btnBatchAll.addEventListener('click', () => {
  const q = state.batchFilter.trim().toLowerCase();
  for (const it of state.batchItems) {
    if (q && !it.name.toLowerCase().includes(q) && !it.relPath.toLowerCase().includes(q)) continue;
    if (!it.exists) it.selected = true;
  }
  renderBatchList();
});
els.btnBatchNone.addEventListener('click', () => {
  const q = state.batchFilter.trim().toLowerCase();
  for (const it of state.batchItems) {
    if (q && !it.name.toLowerCase().includes(q) && !it.relPath.toLowerCase().includes(q)) continue;
    it.selected = false;
  }
  renderBatchList();
});
els.btnBatchStart.addEventListener('click', runBatchStreamingImport);
els.btnBatchAbort.addEventListener('click', () => {
  state.batchAborted = true;
  els.btnBatchAbort.disabled = true;
  els.btnBatchAbort.textContent = t('batchAborting');
});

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

els.btnJumpClose.addEventListener('click', closeJumpModal);
els.jumpModal.addEventListener('click', (e) => {
  if (e.target === els.jumpModal) closeJumpModal();
});
els.jumpTabChapters.addEventListener('click', () => switchJumpTab('chapters'));
els.jumpTabBookmarks.addEventListener('click', () => switchJumpTab('bookmarks'));
els.btnJumpResume.addEventListener('click', () => {
  const key = state.jumpBookKey;
  closeJumpModal();
  if (key) openBookByKey(key);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!els.bmModal.hidden) return closeBookmarkModal();
    if (!els.jumpModal.hidden) return closeJumpModal();
    if (!els.batchModal.hidden && !state.batchRunning) return closeBatchModal();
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

// Global Drag & Drop
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
  e.preventDefault();
  dragDepth += 1;
  els.dropOverlay.hidden = false;
});
window.addEventListener('dragover', (e) => {
  if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
  e.preventDefault();
});
window.addEventListener('dragleave', (e) => {
  if (!dragDepth) return;
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) els.dropOverlay.hidden = true;
});
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  els.dropOverlay.hidden = true;
  if (!e.dataTransfer) return;
  const { files, hasDirectory, folderName } = await collectDroppedFiles(e.dataTransfer);
  if (files.length) {
    handleIncomingFiles(files, {
      forcePicker: hasDirectory || files.length > 1,
      sourceLabel: folderName,
    });
  }
});

// ==================== 8. BOOT & SERVICE WORKER ====================
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1')
) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

applyLanguage();
loadLibraryMeta();
