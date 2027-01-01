// InkLeaf Reader (墨叶阅读) — App Shell, View Lifecycle, Theme/Typography/Language & Event Wiring.
import { buildBookNotesMarkdown } from './lib/annotations.js';
import {
  buildAllNotesMarkdown,
  buildLibraryBackupPayload,
  computeBackupMerge,
} from './lib/backup.js';
import {
  FILES_STORE,
  META_STORE,
  idbGet,
  idbPutMeta,
  pickNewerProgress,
  readLocalProgress,
  writeLocalProgress,
} from './lib/db.js';
import { cleanText, parseEpubStructure } from './lib/epub.js';
import { LANG_KEY, detectInitialLang, translate } from './lib/i18n.js';
import { createImportController } from './lib/importer.js';
import { createReaderController } from './lib/reader.js';
import { SHELF_BATCH_SIZE, createShelfController } from './lib/shelf.js';

const THEME_KEY = 'inkleaf-theme';
const FONT_KEY = 'inkleaf-font';
const FONT_SCALE_KEY = 'inkleaf-font-scale';
const LINE_HEIGHT_KEY = 'inkleaf-line-height';
const PAGE_WIDTH_KEY = 'inkleaf-page-width';
const IMG_MODE_KEY = 'inkleaf-img-mode';

function readStoredScale() {
  const raw = Number(localStorage.getItem(FONT_SCALE_KEY));
  if (Number.isFinite(raw) && raw >= 75 && raw <= 150) return Math.round(raw);
  return 100;
}

function readStoredChoice(key, allowed, fallback) {
  const v = localStorage.getItem(key);
  return allowed.includes(v) ? v : fallback;
}

const state = {
  lang: detectInitialLang(),
  view: 'shelf',
  books: [],
  searchQuery: '',
  shelfStatusFilter: 'all',
  shelfFolderFilter: '',
  shelfSort: 'recent',
  shelfManageMode: false,
  selectedBookKeys: new Set(),
  shelfVisibleCount: SHELF_BATCH_SIZE,
  themeMode: readStoredChoice(THEME_KEY, ['dark', 'sepia', 'light', 'system'], 'dark'),
  fontFamily: readStoredChoice(FONT_KEY, ['sans', 'serif'], 'sans'),
  fontScale: readStoredScale(),
  lineHeightMode: readStoredChoice(LINE_HEIGHT_KEY, ['compact', 'normal', 'relaxed'], 'normal'),
  pageWidthMode: readStoredChoice(PAGE_WIDTH_KEY, ['narrow', 'medium', 'wide'], 'medium'),
  imgMode: readStoredChoice(IMG_MODE_KEY, ['original', 'dim', 'invert'], 'original'),
  activeBook: null,
  activeMeta: null,
  chapterIndex: 0,
  chapterRenderSeq: 0,
  tocOpen: false,
  drawerTab: 'toc',
  chapterObjectUrls: [],
  anchor: null,
  pendingScrollTop: 0,
  pendingFragment: null,
  jumpBookKey: null,
  jumpTab: 'chapters',
  pendingBookmarkDraft: null,
  editingBookmarkId: null,
  selectedBmColor: '',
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
  backupFileInput: document.getElementById('backup-file-input'),
  shelfView: document.getElementById('shelf-view'),
  readerView: document.getElementById('reader-view'),
  // Shelf
  shelfMain: document.getElementById('shelf-main'),
  brandName: document.getElementById('brand-name'),
  shelfCountPill: document.getElementById('shelf-count-pill'),
  btnDataShelf: document.getElementById('btn-data-shelf'),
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
  shelfStatusPills: document.getElementById('shelf-status-pills'),
  shelfFolderFilter: document.getElementById('shelf-folder-filter'),
  shelfSortSelect: document.getElementById('shelf-sort-select'),
  btnShelfManage: document.getElementById('btn-shelf-manage'),
  shelfManageBar: document.getElementById('shelf-manage-bar'),
  shelfManageSummary: document.getElementById('shelf-manage-summary'),
  btnManageSelectAll: document.getElementById('btn-manage-select-all'),
  btnManageDelete: document.getElementById('btn-manage-delete'),
  bookGrid: document.getElementById('book-grid'),
  shelfLoadMoreWrap: document.getElementById('shelf-load-more-wrap'),
  btnLoadMore: document.getElementById('btn-load-more'),
  shelfNoMatch: document.getElementById('shelf-no-match'),
  // Data / Backup Modal
  dataModal: document.getElementById('data-modal'),
  btnDataClose: document.getElementById('btn-data-close'),
  dataStorageText: document.getElementById('data-storage-text'),
  dataPersistText: document.getElementById('data-persist-text'),
  btnEnablePersist: document.getElementById('btn-enable-persist'),
  btnExportBackup: document.getElementById('btn-export-backup'),
  btnExportAllNotes: document.getElementById('btn-export-all-notes'),
  btnImportBackup: document.getElementById('btn-import-backup'),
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
  btnSearchBook: document.getElementById('btn-search-book'),
  btnAddBookmark: document.getElementById('btn-add-bookmark'),
  btnReaderSettings: document.getElementById('btn-reader-settings'),
  settingsPopover: document.getElementById('settings-popover'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  zoomLabel: document.getElementById('zoom-label'),
  btnLangReader: document.getElementById('btn-lang-reader'),
  progressFill: document.getElementById('read-progress-fill'),
  workspace: document.getElementById('workspace'),
  tocDrawer: document.getElementById('toc-drawer'),
  tocBackdrop: document.getElementById('toc-backdrop'),
  tabToc: document.getElementById('tab-toc'),
  tabBookmarks: document.getElementById('tab-bookmarks'),
  tabSearch: document.getElementById('tab-search'),
  drawerBmCount: document.getElementById('drawer-bm-count'),
  tocList: document.getElementById('toc-list'),
  bookmarkPanel: document.getElementById('bookmark-panel'),
  btnDrawerAddBm: document.getElementById('btn-drawer-add-bm'),
  btnExportMd: document.getElementById('btn-export-md'),
  bookmarkList: document.getElementById('bookmark-list'),
  searchPanel: document.getElementById('search-panel'),
  bookSearchInput: document.getElementById('book-search-input'),
  bookSearchStatus: document.getElementById('book-search-status'),
  bookSearchResults: document.getElementById('book-search-results'),
  viewport: document.getElementById('reader-viewport'),
  content: document.getElementById('epub-content'),
  returnSpotBtn: document.getElementById('return-spot-btn'),
  selectionBar: document.getElementById('selection-bar'),
  // Lightbox
  imageLightbox: document.getElementById('image-lightbox'),
  lightboxImgWrap: document.getElementById('lightbox-img-wrap'),
  btnLightboxBg: document.getElementById('btn-lightbox-bg'),
  btnLightboxClose: document.getElementById('btn-lightbox-close'),
  // Jump modal
  jumpModal: document.getElementById('jump-modal'),
  jumpModalTitle: document.getElementById('jump-modal-title'),
  jumpModalSub: document.getElementById('jump-modal-sub'),
  btnJumpClose: document.getElementById('btn-jump-close'),
  jumpTabChapters: document.getElementById('jump-tab-chapters'),
  jumpTabBookmarks: document.getElementById('jump-tab-bookmarks'),
  jumpBmCount: document.getElementById('jump-bm-count'),
  btnJumpExportMd: document.getElementById('btn-jump-export-md'),
  btnJumpResume: document.getElementById('btn-jump-resume'),
  jumpChaptersList: document.getElementById('jump-chapters-list'),
  jumpBookmarksList: document.getElementById('jump-bookmarks-list'),
  // Bookmark modal
  bmModal: document.getElementById('bm-modal'),
  bmModalTitle: document.getElementById('bm-modal-title'),
  btnBmClose: document.getElementById('btn-bm-close'),
  btnBmCancel: document.getElementById('btn-bm-cancel'),
  bmForm: document.getElementById('bm-form'),
  bmQuotePreview: document.getElementById('bm-quote-preview'),
  bmColorChoices: document.getElementById('bm-color-choices'),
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

function createBookmarkElement(bm, { onOpen, onEdit, onDelete }) {
  const item = document.createElement('div');
  item.className = 'bm-item';
  item.addEventListener('click', onOpen);

  const top = document.createElement('div');
  top.className = 'bm-item-top';

  const noteTitle = document.createElement('div');
  noteTitle.className = 'bm-item-note';
  if (bm.color) {
    const dot = document.createElement('span');
    dot.className = 'bm-color-dot hl-dot-' + bm.color;
    noteTitle.appendChild(dot);
  }
  const headingText = bm.note
    ? cleanText(bm.note.split(/\r?\n/)[0], 56)
    : bm.chapterTitle || t('fallbackChapter', { n: bm.chapterIndex + 1 });
  noteTitle.appendChild(document.createTextNode((bm.color ? '' : '★ ') + headingText));

  const actions = document.createElement('div');
  actions.className = 'bm-item-actions';
  if (onEdit) {
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'bm-edit-btn';
    editBtn.textContent = t('bmEditBtn');
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onEdit();
    });
    actions.appendChild(editBtn);
  }

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'danger-btn';
  del.textContent = t('cardDelete');
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    onDelete();
  });
  actions.appendChild(del);

  top.appendChild(noteTitle);
  top.appendChild(actions);

  const quote = document.createElement('p');
  quote.className = 'bm-item-quote';
  quote.textContent = bm.quote || bm.exactText || bm.chapterTitle || t('fallbackMarkedSpot');

  item.appendChild(top);
  item.appendChild(quote);

  if (bm.note && bm.note.includes('\n')) {
    const body = document.createElement('div');
    body.className = 'bm-note-body';
    body.textContent = bm.note;
    item.appendChild(body);
  }

  const metaRow = document.createElement('div');
  metaRow.className = 'bm-item-meta';
  const chSpan = document.createElement('span');
  chSpan.textContent = bm.chapterTitle || t('fallbackChapter', { n: bm.chapterIndex + 1 });
  const timeSpan = document.createElement('span');
  timeSpan.textContent = formatRelativeTime(bm.createdAt);
  metaRow.appendChild(chSpan);
  metaRow.appendChild(timeSpan);

  item.appendChild(metaRow);
  return item;
}

function downloadTextFile(filename, content, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportBookMarkdown(meta) {
  if (!meta || !Array.isArray(meta.bookmarks) || !meta.bookmarks.length) {
    showToast(t('toastNoNotesToExport'));
    return;
  }
  const md = buildBookNotesMarkdown(meta, state.lang);
  const safeName = (meta.title || 'book')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .trim()
    .slice(0, 60);
  downloadTextFile(`${safeName || 'inkleaf'}-notes.md`, md);
  showToast(t('toastExportedMd', { title: meta.title }));
}

// ==================== IMAGE / DIAGRAM LIGHTBOX ====================
let lightboxPaperMode = false;

function openImageLightbox(mediaEl) {
  els.lightboxImgWrap.innerHTML = '';
  const clone = mediaEl.cloneNode(true);
  clone.classList.remove('epub-dark-adapt');
  clone.removeAttribute('style');
  els.lightboxImgWrap.appendChild(clone);
  lightboxPaperMode = mediaEl.tagName.toLowerCase() === 'svg';
  els.lightboxImgWrap.classList.toggle('paper-backdrop', lightboxPaperMode);
  els.btnLightboxBg.textContent = lightboxPaperMode
    ? t('lightboxDarkToggle')
    : t('lightboxPaperToggle');
  els.imageLightbox.hidden = false;
}

function closeImageLightbox() {
  els.imageLightbox.hidden = true;
  els.lightboxImgWrap.innerHTML = '';
}

els.btnLightboxBg.addEventListener('click', () => {
  lightboxPaperMode = !lightboxPaperMode;
  els.lightboxImgWrap.classList.toggle('paper-backdrop', lightboxPaperMode);
  els.btnLightboxBg.textContent = lightboxPaperMode
    ? t('lightboxDarkToggle')
    : t('lightboxPaperToggle');
});
els.btnLightboxClose.addEventListener('click', closeImageLightbox);
els.imageLightbox.addEventListener('click', (e) => {
  if (e.target === els.imageLightbox) closeImageLightbox();
});

const reader = createReaderController({
  state,
  els,
  t,
  showToast,
  createBookmarkElement,
  onInspectMedia: openImageLightbox,
  onEditBookmark: (bm) => openBookmarkModalForEdit(bm),
  onQuickHighlight: async (draft, color) => {
    if (!state.activeMeta) return;
    const bm = {
      id: 'bm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      chapterIndex: draft.chapterIndex,
      chapterTitle: draft.chapterTitle,
      anchor: draft.anchor,
      scrollTop: draft.scrollTop,
      quote: draft.quote,
      exactText: draft.exactText,
      blockOffset: draft.blockOffset || 0,
      color,
      note: '',
      createdAt: Date.now(),
    };
    if (!Array.isArray(state.activeMeta.bookmarks)) state.activeMeta.bookmarks = [];
    state.activeMeta.bookmarks.unshift(bm);
    state.activeMeta.updatedAt = Date.now();
    await idbPutMeta(state.activeMeta);
    reader.renderReaderBookmarks();
    reader.refreshChapterHighlights();
    showToast(t('toastHlSaved'));
  },
  onOpenNoteForSelection: (draft) => {
    openBookmarkModal({ draft, defaultColor: 'sage' });
  },
});

function setSettingsOpen(open) {
  els.settingsPopover.hidden = !open;
  els.btnReaderSettings.setAttribute('aria-expanded', String(open));
}

function switchView(view) {
  state.view = view;
  document.body.dataset.view = view;
  els.shelfView.hidden = view !== 'shelf';
  els.readerView.hidden = view !== 'reader';
  if (view === 'shelf') {
    document.body.classList.remove('toolbar-auto-hidden');
    setSettingsOpen(false);
    closeImageLightbox();
  }
}

let pushedHistoryEntry = false;

async function openBookByKey(bookKey, jumpTarget) {
  try {
    const [rawMeta, fileRec] = await Promise.all([
      idbGet(META_STORE, bookKey),
      idbGet(FILES_STORE, bookKey),
    ]);
    const blob = fileRec && fileRec.blob;
    if (!rawMeta || !blob) {
      showToast(t('toastNotFound'));
      return;
    }

    const meta = { ...rawMeta };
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
    reader.clearNavHistory();
    reader.clearSearchPanel();
    reader.hideSelectionBar();

    const mergedProgress = pickNewerProgress(meta.progress, readLocalProgress(bookKey));
    meta.progress = mergedProgress;
    meta.chapterSizes = parsed.chapters.map((c) => c.size || 1024);
    meta.lastReadAt = Date.now();
    meta.updatedAt = meta.lastReadAt;
    if (!Array.isArray(meta.bookmarks)) meta.bookmarks = [];

    state.activeBook = {
      key: bookKey,
      title: parsed.title,
      author: parsed.author,
      chapters: parsed.chapters,
      auxDocs: parsed.auxDocs,
      toc: parsed.toc,
      imageMap: parsed.imageMap,
      zip: parsed.zip,
    };
    state.activeMeta = meta;

    els.zoomLabel.textContent = state.fontScale + '%';
    els.bookTitle.textContent = parsed.title;
    document.title = t('docTitleReader', { title: parsed.title });

    if (state.view === 'shelf') {
      try {
        history.pushState({ inkleafView: 'reader', bookKey }, '');
        pushedHistoryEntry = true;
      } catch {}
    }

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

async function closeReaderToShelf(save = true, { fromPopstate = false } = {}) {
  if (save && state.activeBook && state.activeMeta) {
    reader.captureAnchor();
    reader.saveProgressNow();
  }
  state.chapterRenderSeq += 1;
  reader.resetLayoutWidth();
  reader.clearNavHistory();
  reader.clearSearchPanel();
  reader.hideSelectionBar();
  reader.setTocOpen(false);
  reader.revokeChapterUrls();
  els.content.innerHTML = '';
  state.activeBook = null;
  state.activeMeta = null;
  switchView('shelf');
  if (!fromPopstate && pushedHistoryEntry) {
    pushedHistoryEntry = false;
    try {
      if (history.state && history.state.inkleafView === 'reader') {
        history.replaceState(null, '');
      }
    } catch {}
  } else if (fromPopstate) {
    pushedHistoryEntry = false;
  }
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
  exportBookMarkdown,
});

const importer = createImportController({
  state,
  els,
  t,
  showToast,
  loadLibraryMeta: shelf.loadLibraryMeta,
  openBookByKey,
});

// ==================== THEME, TYPOGRAPHY & LANGUAGE ====================
const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

function syncSettingsActiveStates() {
  els.settingsPopover.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeChoice === state.themeMode);
  });
  els.settingsPopover.querySelectorAll('[data-font-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fontChoice === state.fontFamily);
  });
  els.settingsPopover.querySelectorAll('[data-lh-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lhChoice === state.lineHeightMode);
  });
  els.settingsPopover.querySelectorAll('[data-width-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.widthChoice === state.pageWidthMode);
  });
  els.settingsPopover.querySelectorAll('[data-img-choice]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.imgChoice === state.imgMode);
  });
  els.zoomLabel.textContent = state.fontScale + '%';
}

function applyTheme() {
  const resolved =
    state.themeMode === 'system' ? (darkMedia.matches ? 'dark' : 'light') : state.themeMode;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.style.colorScheme = resolved === 'dark' ? 'dark' : 'light';

  const labelMap = {
    dark: t('themeDark'),
    sepia: t('themeSepia'),
    light: t('themeLight'),
    system: darkMedia.matches ? t('themeSysDark') : t('themeSysLight'),
  };
  els.btnThemeShelf.textContent = labelMap[state.themeMode] || t('themeDark');
  syncSettingsActiveStates();
}

function setThemeMode(mode) {
  state.themeMode = mode;
  try {
    localStorage.setItem(THEME_KEY, state.themeMode);
  } catch {}
  applyTheme();
}

function cycleTheme() {
  const order = ['dark', 'sepia', 'light', 'system'];
  setThemeMode(order[(order.indexOf(state.themeMode) + 1) % order.length]);
}

function applyTypography() {
  els.content.dataset.font = state.fontFamily;
  els.content.dataset.imgMode = state.imgMode;
  syncSettingsActiveStates();
  if (state.view === 'reader') {
    reader.updateLayout(els.workspace.clientWidth || window.innerWidth);
  }
}

function setFontFamily(family) {
  state.fontFamily = family === 'serif' ? 'serif' : 'sans';
  try {
    localStorage.setItem(FONT_KEY, state.fontFamily);
  } catch {}
  applyTypography();
}

function setFontScale(nextScale) {
  state.fontScale = Math.max(75, Math.min(150, Math.round(nextScale)));
  try {
    localStorage.setItem(FONT_SCALE_KEY, String(state.fontScale));
  } catch {}
  applyTypography();
  reader.scheduleSaveProgress();
}

function setLineHeightMode(mode) {
  state.lineHeightMode = mode;
  try {
    localStorage.setItem(LINE_HEIGHT_KEY, mode);
  } catch {}
  applyTypography();
}

function setPageWidthMode(mode) {
  state.pageWidthMode = mode;
  try {
    localStorage.setItem(PAGE_WIDTH_KEY, mode);
  } catch {}
  applyTypography();
}

function setImgMode(mode) {
  state.imgMode = mode;
  try {
    localStorage.setItem(IMG_MODE_KEY, mode);
  } catch {}
  applyTypography();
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
  applyTypography();
  if (state.view === 'shelf') {
    shelf.renderShelf();
  } else if (state.activeBook) {
    document.title = t('docTitleReader', { title: state.activeBook.title });
    reader.renderReaderBookmarks();
    reader.updateReturnButton();
    reader.updateFooterMeta();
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

// ==================== BOOKMARK / HIGHLIGHT MODAL & TOP-LEVEL EVENTS ====================
function syncBmColorChips() {
  if (!els.bmColorChoices) return;
  els.bmColorChoices.querySelectorAll('[data-bm-color]').forEach((btn) => {
    btn.classList.toggle('active', (btn.dataset.bmColor || '') === (state.selectedBmColor || ''));
  });
}

function openBookmarkModal({ draft = null, defaultColor = '' } = {}) {
  const resolved = draft || reader.buildCurrentSpotDraft();
  if (!resolved) return;
  state.editingBookmarkId = null;
  state.pendingBookmarkDraft = resolved;
  state.selectedBmColor = defaultColor || '';
  els.bmModalTitle.textContent = t('bmModalTitle');
  els.bmQuotePreview.textContent = resolved.quote || resolved.exactText || '';
  els.bmNoteInput.value = '';
  syncBmColorChips();
  els.bmModal.hidden = false;
  requestAnimationFrame(() => els.bmNoteInput.focus());
}

function openBookmarkModalForEdit(bm) {
  if (!bm) return;
  state.editingBookmarkId = bm.id;
  state.pendingBookmarkDraft = bm;
  state.selectedBmColor = bm.color || '';
  els.bmModalTitle.textContent = t('bmModalEditTitle');
  els.bmQuotePreview.textContent = bm.exactText || bm.quote || '';
  els.bmNoteInput.value = bm.note || '';
  syncBmColorChips();
  els.bmModal.hidden = false;
  requestAnimationFrame(() => els.bmNoteInput.focus());
}

function closeBookmarkModal() {
  els.bmModal.hidden = true;
  state.pendingBookmarkDraft = null;
  state.editingBookmarkId = null;
}

if (els.bmColorChoices) {
  els.bmColorChoices.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-bm-color]');
    if (!btn) return;
    state.selectedBmColor = btn.dataset.bmColor || '';
    syncBmColorChips();
  });
}

els.bmForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.pendingBookmarkDraft || !state.activeMeta) return;
  const noteVal = String(els.bmNoteInput.value || '').trim().slice(0, 2000);

  if (state.editingBookmarkId) {
    const existing = (state.activeMeta.bookmarks || []).find((x) => x.id === state.editingBookmarkId);
    if (existing) {
      existing.note = noteVal;
      existing.color = state.selectedBmColor || null;
      existing.updatedAt = Date.now();
      state.activeMeta.updatedAt = Date.now();
      await idbPutMeta(state.activeMeta);
      closeBookmarkModal();
      reader.renderReaderBookmarks();
      reader.refreshChapterHighlights();
      showToast(t('toastBmUpdated'));
    }
    return;
  }

  const draft = state.pendingBookmarkDraft;
  const bm = {
    id: 'bm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    chapterIndex: draft.chapterIndex,
    chapterTitle: draft.chapterTitle,
    anchor: draft.anchor,
    scrollTop: draft.scrollTop,
    quote: draft.quote,
    exactText: draft.exactText || '',
    blockOffset: draft.blockOffset || 0,
    color: state.selectedBmColor || null,
    note: noteVal,
    createdAt: Date.now(),
  };
  if (!Array.isArray(state.activeMeta.bookmarks)) state.activeMeta.bookmarks = [];
  state.activeMeta.bookmarks.unshift(bm);
  state.activeMeta.updatedAt = Date.now();
  await idbPutMeta(state.activeMeta);
  closeBookmarkModal();
  reader.renderReaderBookmarks();
  reader.refreshChapterHighlights();
  showToast(bm.color ? t('toastHlSaved') : t('toastBmSaved'));
});

darkMedia.addEventListener('change', applyTheme);
els.btnThemeShelf.addEventListener('click', cycleTheme);
els.btnLangShelf.addEventListener('click', toggleLanguage);
els.btnLangReader.addEventListener('click', toggleLanguage);

// Settings popover wiring
els.btnReaderSettings.addEventListener('click', (e) => {
  e.stopPropagation();
  setSettingsOpen(els.settingsPopover.hidden);
});
els.settingsPopover.addEventListener('click', (e) => {
  e.stopPropagation();
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.themeChoice) setThemeMode(btn.dataset.themeChoice);
  else if (btn.dataset.fontChoice) setFontFamily(btn.dataset.fontChoice);
  else if (btn.dataset.lhChoice) setLineHeightMode(btn.dataset.lhChoice);
  else if (btn.dataset.widthChoice) setPageWidthMode(btn.dataset.widthChoice);
  else if (btn.dataset.imgChoice) setImgMode(btn.dataset.imgChoice);
});
document.addEventListener('click', (e) => {
  if (
    !els.settingsPopover.hidden &&
    !els.settingsPopover.contains(e.target) &&
    e.target !== els.btnReaderSettings
  ) {
    setSettingsOpen(false);
  }
});

els.btnBackShelf.addEventListener('click', () => closeReaderToShelf(true));
els.btnToc.addEventListener('click', () => reader.setTocOpen(!state.tocOpen));
els.btnTocClose.addEventListener('click', () => reader.setTocOpen(false));
els.tocBackdrop.addEventListener('click', () => reader.setTocOpen(false));
els.tabToc.addEventListener('click', () => reader.switchDrawerTab('toc'));
els.tabBookmarks.addEventListener('click', () => reader.switchDrawerTab('bookmarks'));
if (els.tabSearch) {
  els.tabSearch.addEventListener('click', () => {
    reader.switchDrawerTab('search');
    requestAnimationFrame(() => els.bookSearchInput?.focus());
  });
}
if (els.btnSearchBook) {
  els.btnSearchBook.addEventListener('click', () => {
    reader.setTocOpen(true);
    reader.switchDrawerTab('search');
    requestAnimationFrame(() => els.bookSearchInput?.focus());
  });
}
if (els.btnExportMd) {
  els.btnExportMd.addEventListener('click', () => exportBookMarkdown(state.activeMeta));
}

els.btnPrev.addEventListener('click', () =>
  reader.renderChapter(state.chapterIndex - 1, null, { recordHistory: true }),
);
els.btnNext.addEventListener('click', () =>
  reader.renderChapter(state.chapterIndex + 1, null, { recordHistory: true }),
);
els.btnFooterPrev.addEventListener('click', () =>
  reader.renderChapter(state.chapterIndex - 1, null, { recordHistory: true }),
);
els.btnFooterNext.addEventListener('click', () =>
  reader.renderChapter(state.chapterIndex + 1, null, { recordHistory: true }),
);

els.btnZoomIn.addEventListener('click', () => setFontScale(state.fontScale + 10));
els.btnZoomOut.addEventListener('click', () => setFontScale(state.fontScale - 10));

els.btnAddBookmark.addEventListener('click', () => openBookmarkModal());
els.btnDrawerAddBm.addEventListener('click', () => openBookmarkModal());
els.btnBmClose.addEventListener('click', closeBookmarkModal);
els.btnBmCancel.addEventListener('click', closeBookmarkModal);
els.bmModal.addEventListener('click', (e) => {
  if (e.target === els.bmModal) closeBookmarkModal();
});

window.addEventListener('popstate', () => {
  if (state.view === 'reader') {
    closeReaderToShelf(true, { fromPopstate: true });
  }
});

function formatStorageBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

async function refreshDataModalStorageInfo() {
  if (!els.dataStorageText) return;
  els.dataStorageText.textContent = t('dataStorageReading');
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      els.dataStorageText.textContent = t('dataStorageUsage', {
        used: formatStorageBytes(est.usage || 0),
        quota: formatStorageBytes(est.quota || 0),
      });
    } catch {
      els.dataStorageText.textContent = t('dataStorageUnavailable');
    }
  } else {
    els.dataStorageText.textContent = t('dataStorageUnavailable');
  }

  if (navigator.storage && navigator.storage.persisted) {
    try {
      const persisted = await navigator.storage.persisted();
      els.dataPersistText.textContent = persisted
        ? t('dataPersistGranted')
        : t('dataPersistDefault');
      els.btnEnablePersist.hidden = persisted || !navigator.storage.persist;
    } catch {
      els.dataPersistText.textContent = '';
      els.btnEnablePersist.hidden = true;
    }
  } else {
    els.dataPersistText.textContent = '';
    els.btnEnablePersist.hidden = true;
  }
}

function openDataModal() {
  els.dataModal.hidden = false;
  refreshDataModalStorageInfo();
}

function closeDataModal() {
  els.dataModal.hidden = true;
}

if (els.btnDataShelf) els.btnDataShelf.addEventListener('click', openDataModal);
if (els.btnDataClose) els.btnDataClose.addEventListener('click', closeDataModal);
if (els.dataModal) {
  els.dataModal.addEventListener('click', (e) => {
    if (e.target === els.dataModal) closeDataModal();
  });
}
if (els.btnEnablePersist) {
  els.btnEnablePersist.addEventListener('click', async () => {
    if (!navigator.storage || !navigator.storage.persist) return;
    const ok = await navigator.storage.persist().catch(() => false);
    showToast(ok ? t('toastPersistGranted') : t('toastPersistDenied'), 4200);
    refreshDataModalStorageInfo();
  });
}
if (els.btnExportBackup) {
  els.btnExportBackup.addEventListener('click', () => {
    const payload = buildLibraryBackupPayload(state.books, {
      themeMode: state.themeMode,
      fontFamily: state.fontFamily,
      fontScale: state.fontScale,
      lineHeightMode: state.lineHeightMode,
      pageWidthMode: state.pageWidthMode,
      imgMode: state.imgMode,
    });
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `inkleaf-backup-${dateStr}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    showToast(t('toastBackupExported', { n: state.books.length }));
  });
}
if (els.btnExportAllNotes) {
  els.btnExportAllNotes.addEventListener('click', () => {
    const md = buildAllNotesMarkdown(state.books, state.lang);
    if (!md) {
      showToast(t('toastNoLibraryNotes'));
      return;
    }
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(`inkleaf-all-notes-${dateStr}.md`, md);
    showToast(t('toastAllNotesExported'));
  });
}
if (els.btnImportBackup) {
  els.btnImportBackup.addEventListener('click', () => els.backupFileInput?.click());
}
if (els.backupFileInput) {
  els.backupFileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = computeBackupMerge(parsed, state.books);
      for (const rec of res.updatedBooks) {
        await idbPutMeta(rec);
        if (rec.progress) writeLocalProgress(rec.key, rec.progress);
      }
      for (const pending of res.pendingProgressEntries) {
        writeLocalProgress(pending.key, pending.progress);
      }
      if (res.preferences) {
        const p = res.preferences;
        if (['dark', 'sepia', 'light', 'system'].includes(p.themeMode)) setThemeMode(p.themeMode);
        if (['sans', 'serif'].includes(p.fontFamily)) setFontFamily(p.fontFamily);
        if (typeof p.fontScale === 'number') setFontScale(p.fontScale);
        if (['compact', 'normal', 'relaxed'].includes(p.lineHeightMode)) setLineHeightMode(p.lineHeightMode);
        if (['narrow', 'medium', 'wide'].includes(p.pageWidthMode)) setPageWidthMode(p.pageWidthMode);
        if (['original', 'dim', 'invert'].includes(p.imgMode)) setImgMode(p.imgMode);
      }
      await shelf.loadLibraryMeta();
      closeDataModal();
      showToast(
        res.unmatchedBooks > 0
          ? t('toastBackupRestoredUnmatched', {
              matched: res.matchedBooks,
              notes: res.addedNotes,
              unmatched: res.unmatchedBooks,
            })
          : t('toastBackupRestored', {
              matched: res.matchedBooks,
              notes: res.addedNotes,
            }),
        5500,
      );
    } catch (err) {
      const msg = err && err.message === 'errInvalidBackup' ? t('errInvalidBackup') : t('errInvalidBackup');
      showToast(msg, 4500);
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!els.imageLightbox.hidden) return closeImageLightbox();
    if (!els.settingsPopover.hidden) return setSettingsOpen(false);
    if (!els.dataModal.hidden) return closeDataModal();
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
    !els.batchModal.hidden ||
    !els.dataModal.hidden ||
    !els.imageLightbox.hidden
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
    reader.renderChapter(state.chapterIndex - 1, null, { recordHistory: true });
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    reader.renderChapter(state.chapterIndex + 1, null, { recordHistory: true });
  } else if (e.key === '/') {
    e.preventDefault();
    reader.setTocOpen(true);
    reader.switchDrawerTab('search');
    requestAnimationFrame(() => els.bookSearchInput?.focus());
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
