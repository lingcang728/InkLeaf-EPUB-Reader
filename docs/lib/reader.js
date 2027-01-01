// Reader view controller: chapter rendering, responsive reflow, anchor lock,
// byte-weighted progress, return stack, aux linear="no" docs, bookmarks & TOC.
import {
  applyHighlightsToContainer,
  extractSelectionHighlight,
  formatGeminiCitation,
  highlightSearchMatchInContainer,
  searchBookChapters,
} from './annotations.js';
import { computeWeightedProgress, idbPutMeta, writeLocalProgress } from './db.js';
import {
  cleanText,
  loadAndSanitizeChapter,
  loadAndSanitizeEntry,
  resolvePath,
} from './epub.js';

const INLINE_TEXT_PARENTS = new Set([
  'P', 'SPAN', 'A', 'LI', 'TD', 'TH', 'EM', 'STRONG', 'BLOCKQUOTE',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
]);

function findBlockById(root, blockId) {
  if (!blockId) return null;
  return root.querySelector('[data-block-id="' + CSS.escape(String(blockId)) + '"]');
}

export function createReaderController({
  state,
  els,
  t,
  showToast,
  createBookmarkElement,
  onInspectMedia,
  onEditBookmark,
  onQuickHighlight,
  onOpenNoteForSelection,
}) {
  let lastScrollTop = 0;
  let lastWorkspaceWidth = 0;
  let autoHideLockedUntil = 0;
  let saveTimer = null;
  let scrollTimer = null;
  let selBarTimer = null;
  let searchSeq = 0;
  let searchDebounce = null;
  let pendingSelectionDraft = null;
  let userScrolledSinceRender = false;
  let activeFragment = '';
  let activeAuxDoc = null;
  let navHistory = [];

  function revokeChapterUrls() {
    state.chapterObjectUrls.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
    state.chapterObjectUrls = [];
  }

  function resetLayoutWidth() {
    lastWorkspaceWidth = 0;
  }

  function updateReturnButton() {
    if (!els.returnSpotBtn) return;
    if (state.view !== 'reader' || !navHistory.length) {
      els.returnSpotBtn.hidden = true;
      return;
    }
    const top = navHistory[navHistory.length - 1];
    els.returnSpotBtn.textContent = top.label
      ? t('returnPrevSpotLabel', { label: cleanText(top.label, 22) })
      : t('returnPrevSpot');
    els.returnSpotBtn.hidden = false;
  }

  function clearNavHistory() {
    navHistory = [];
    activeAuxDoc = null;
    activeFragment = '';
    updateReturnButton();
  }

  function pushNavSnapshot() {
    if (!state.activeBook || state.view !== 'reader') return;
    captureAnchor();
    const label = activeAuxDoc
      ? activeAuxDoc.title || t('auxDocLabel')
      : (state.activeBook.chapters[state.chapterIndex] &&
          state.activeBook.chapters[state.chapterIndex].title) ||
        t('fallbackChapter', { n: state.chapterIndex + 1 });
    navHistory.push({
      chapterIndex: state.chapterIndex,
      auxDoc: activeAuxDoc,
      anchor: state.anchor ? { ...state.anchor } : null,
      scrollTop: Math.round(els.viewport.scrollTop || 0),
      label,
    });
    if (navHistory.length > 20) navHistory.shift();
    updateReturnButton();
  }

  async function returnToPreviousSpot() {
    if (!navHistory.length || !state.activeBook) return false;
    const prev = navHistory.pop();
    updateReturnButton();
    if (prev.auxDoc) {
      await renderAuxDoc(prev.auxDoc, '', {
        recordHistory: false,
        anchor: prev.anchor,
        scrollTop: prev.scrollTop,
      });
    } else {
      await renderChapter(
        prev.chapterIndex,
        { anchor: prev.anchor, scrollTop: prev.scrollTop },
        { recordHistory: false },
      );
    }
    return true;
  }

  function setToolbarAutoHidden(hidden) {
    if (state.view !== 'reader') return;
    const isHidden = document.body.classList.contains('toolbar-auto-hidden');
    if (isHidden === hidden) return;
    document.body.classList.toggle('toolbar-auto-hidden', hidden);
    autoHideLockedUntil = Date.now() + 280;
    requestAnimationFrame(() => {
      lastScrollTop = els.viewport.scrollTop;
    });
  }

  function captureAnchor() {
    if (state.view !== 'reader') return;
    if ((els.viewport.scrollTop || 0) <= 4) {
      state.anchor = null;
      return;
    }
    const blocks = els.content.querySelectorAll('[data-block-id]');
    const vpRect = els.viewport.getBoundingClientRect();
    const readLine = vpRect.top + 36;
    for (const block of blocks) {
      const r = block.getBoundingClientRect();
      if (r.bottom >= readLine) {
        const ratio = r.height > 0 ? Math.max(0, Math.min(1, (readLine - r.top) / r.height)) : 0;
        state.anchor = { id: block.getAttribute('data-block-id'), ratio };
        return;
      }
    }
  }

  function restoreAnchor() {
    if (state.view !== 'reader' || !state.anchor) return;
    const target = findBlockById(els.content, state.anchor.id);
    if (!target) return;
    const vpRect = els.viewport.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const blockTop = r.top - vpRect.top + els.viewport.scrollTop;
    const targetScroll = blockTop + r.height * state.anchor.ratio - 36;
    els.viewport.scrollTop = Math.max(0, Math.round(targetScroll));
  }

  function computeOverallProgress() {
    if (!state.activeBook) return { within: 0, overall: 0, remainingBytes: 0 };
    const chapters = state.activeBook.chapters;
    const total = chapters.length || 1;
    const rawRange = els.viewport.scrollHeight - els.viewport.clientHeight;
    let within = 0;
    if (rawRange <= 8) {
      within = state.chapterIndex >= total - 1 ? 1 : 0;
    } else {
      within = Math.max(0, Math.min(1, (els.viewport.scrollTop || 0) / rawRange));
    }
    const sizes = chapters.map((c) => c.size || 1024);
    const { overall, remainingBytes } = computeWeightedProgress(sizes, state.chapterIndex, within);
    return { within, overall, remainingBytes };
  }

  function formatRemainingTime(remainingBytes) {
    if (!state.activeBook) return '';
    if (remainingBytes <= 800) return t('remainingTimeDone');
    const mins = Math.max(1, Math.round(remainingBytes / 1800));
    if (mins < 60) return t('remainingTimeMin', { n: mins });
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return t('remainingTimeHour', { h, m });
  }

  function updateFooterMeta(heading) {
    if (!els.chapterFooterMeta || !state.activeBook) return;
    const base = heading || (activeAuxDoc ? activeAuxDoc.title : state.activeBook.chapters[state.chapterIndex]?.title) || '';
    if (activeAuxDoc) {
      els.chapterFooterMeta.textContent = base;
      return;
    }
    const { remainingBytes } = computeOverallProgress();
    const rem = formatRemainingTime(remainingBytes);
    els.chapterFooterMeta.textContent = rem ? `${base} · ${rem}` : base;
  }

  function updateProgressBar() {
    if (!els.progressFill || !state.activeBook) return;
    const { overall } = computeOverallProgress();
    els.progressFill.style.transform = 'scaleX(' + overall.toFixed(4) + ')';
    els.progressFill.style.opacity = overall > 0.005 ? '0.8' : '0';
  }

  function commitProgress() {
    if (!state.activeBook || !state.activeMeta || activeAuxDoc) return;
    const { within, overall } = computeOverallProgress();
    const ch = state.activeBook.chapters[state.chapterIndex];
    const now = Date.now();
    const progress = {
      chapterIndex: state.chapterIndex,
      chapterTitle: ch ? ch.title : '',
      anchor: state.anchor ? { id: state.anchor.id, ratio: state.anchor.ratio } : null,
      scrollTop: Math.round(els.viewport.scrollTop || 0),
      scrollRatio: Number(within.toFixed(4)),
      percent: Math.round(overall * 100),
      fontScale: state.fontScale,
      updatedAt: now,
    };
    state.activeMeta.progress = progress;
    state.activeMeta.chapterSizes = state.activeBook.chapters.map((c) => c.size || 1024);
    state.activeMeta.lastReadAt = now;
    state.activeMeta.updatedAt = now;
    writeLocalProgress(state.activeMeta.key, progress);
    idbPutMeta(state.activeMeta).catch(() => {});
  }

  function saveProgressNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    commitProgress();
  }

  function scheduleSaveProgress() {
    if (!state.activeMeta || activeAuxDoc) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      commitProgress();
    }, 350);
  }

  function updateLayout(width) {
    if (state.view !== 'reader' || !width) return;
    const w = Math.max(280, Math.round(width));
    lastWorkspaceWidth = w;
    const scale = state.fontScale / 100;
    const isWide = w >= 1020;
    const isCompact = w < 620;
    const baseFont = (isWide ? 17.5 : isCompact ? 15.5 : 16.5) * scale;
    const padX = isWide
      ? Math.min(64, Math.round(w * 0.055))
      : isCompact
        ? 18
        : Math.max(24, Math.round(w * 0.048));

    const widthCapMap = { narrow: 680, medium: 840, wide: 1020 };
    const preferredMax = widthCapMap[state.pageWidthMode] || 840;
    const maxW = isCompact ? w : Math.min(preferredMax, w - 24);

    const lhBase = isWide ? 1.84 : isCompact ? 1.7 : 1.78;
    const lhOffset =
      state.lineHeightMode === 'compact' ? -0.2 : state.lineHeightMode === 'relaxed' ? 0.22 : 0;
    const lineHeight = Math.max(1.45, lhBase + lhOffset);

    document.documentElement.style.setProperty('--reader-font-size', baseFont.toFixed(2) + 'px');
    document.documentElement.style.setProperty('--reader-line-height', lineHeight.toFixed(2));
    document.documentElement.style.setProperty(
      '--reader-h1-scale',
      isWide ? '1.88' : isCompact ? '1.42' : '1.65',
    );
    document.documentElement.style.setProperty('--sheet-max-width', maxW + 'px');
    document.documentElement.style.setProperty('--sheet-pad-x', padX + 'px');

    const overlayToc = w < 1080;
    els.workspace.classList.toggle('overlay-toc', overlayToc);
    els.workspace.classList.toggle('compact', isCompact);
    els.tocBackdrop.hidden = !(state.tocOpen && overlayToc);
    restoreAnchor();
    updateProgressBar();
  }

  function setTocOpen(open) {
    state.tocOpen = open;
    els.tocDrawer.classList.toggle('open', open);
    els.tocBackdrop.hidden = !(open && els.workspace.classList.contains('overlay-toc'));
  }

  function switchDrawerTab(tab) {
    state.drawerTab = tab;
    const isToc = tab === 'toc';
    const isBm = tab === 'bookmarks';
    const isSearch = tab === 'search';
    els.tabToc.classList.toggle('active', isToc);
    els.tabToc.setAttribute('aria-selected', String(isToc));
    els.tabBookmarks.classList.toggle('active', isBm);
    els.tabBookmarks.setAttribute('aria-selected', String(isBm));
    if (els.tabSearch) {
      els.tabSearch.classList.toggle('active', isSearch);
      els.tabSearch.setAttribute('aria-selected', String(isSearch));
    }
    els.tocList.hidden = !isToc;
    els.bookmarkPanel.hidden = !isBm;
    if (els.searchPanel) els.searchPanel.hidden = !isSearch;
  }

  function hideSelectionBar() {
    pendingSelectionDraft = null;
    if (els.selectionBar) els.selectionBar.hidden = true;
  }

  function showSelectionBarIfNeeded() {
    if (!els.selectionBar || state.view !== 'reader' || !state.activeBook || activeAuxDoc) {
      hideSelectionBar();
      return;
    }
    const ch = state.activeBook.chapters[state.chapterIndex];
    const draft = extractSelectionHighlight(
      els.content,
      state.chapterIndex,
      ch ? ch.title : '',
      els.viewport.scrollTop,
    );
    if (!draft || !draft.rect || (draft.rect.width === 0 && draft.rect.height === 0)) {
      hideSelectionBar();
      return;
    }
    pendingSelectionDraft = draft;
    els.selectionBar.hidden = false;
    const wsRect = els.workspace.getBoundingClientRect();
    const barW = els.selectionBar.offsetWidth || 260;
    const barH = els.selectionBar.offsetHeight || 38;
    const centerX = draft.rect.left + draft.rect.width / 2 - wsRect.left;
    const left = Math.max(8, Math.min(wsRect.width - barW - 8, centerX - barW / 2));
    let top = draft.rect.top - wsRect.top - barH - 10;
    if (top < 8) {
      top = Math.min(wsRect.height - barH - 8, draft.rect.bottom - wsRect.top + 10);
    }
    els.selectionBar.style.left = Math.round(left) + 'px';
    els.selectionBar.style.top = Math.round(Math.max(8, top)) + 'px';
  }

  function clearSearchPanel() {
    searchSeq += 1;
    clearTimeout(searchDebounce);
    if (els.bookSearchInput) els.bookSearchInput.value = '';
    if (els.bookSearchResults) els.bookSearchResults.innerHTML = '';
    if (els.bookSearchStatus) els.bookSearchStatus.textContent = t('bookSearchEmptyHint');
  }

  async function runBookSearch(rawQuery) {
    if (!state.activeBook || !els.bookSearchResults || !els.bookSearchStatus) return;
    const q = String(rawQuery || '').trim();
    const seq = ++searchSeq;
    els.bookSearchResults.innerHTML = '';
    if (!q) {
      els.bookSearchStatus.textContent = t('bookSearchEmptyHint');
      return;
    }
    const book = state.activeBook;
    els.bookSearchStatus.textContent = t('bookSearchProgress', {
      cur: 0,
      total: book.chapters.length,
      hits: 0,
    });

    const result = await searchBookChapters(book, q, {
      maxResults: 80,
      maxPerChapter: 6,
      isCancelled: () => seq !== searchSeq || state.activeBook !== book,
      onProgress: (cur, total, hits) => {
        if (seq !== searchSeq) return;
        els.bookSearchStatus.textContent = t('bookSearchProgress', { cur, total, hits });
      },
    });
    if (result.cancelled || seq !== searchSeq || state.activeBook !== book) return;

    if (!result.hits.length) {
      els.bookSearchStatus.textContent = t('bookSearchNoMatch');
      return;
    }

    els.bookSearchStatus.textContent = result.truncated
      ? t('bookSearchFoundTruncated', { hits: result.hits.length })
      : t('bookSearchFound', { hits: result.hits.length });

    const frag = document.createDocumentFragment();
    for (const hit of result.hits) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-hit-item';

      const chLine = document.createElement('div');
      chLine.className = 'search-hit-ch';
      chLine.textContent = hit.chapterTitle || t('fallbackChapter', { n: hit.chapterIndex + 1 });

      const snip = document.createElement('div');
      snip.className = 'search-hit-snippet';
      snip.appendChild(document.createTextNode(hit.snippetBefore));
      const mark = document.createElement('mark');
      mark.textContent = hit.matchText;
      snip.appendChild(mark);
      snip.appendChild(document.createTextNode(hit.snippetAfter));

      btn.appendChild(chLine);
      btn.appendChild(snip);
      btn.addEventListener('click', () => {
        renderChapter(
          hit.chapterIndex,
          { searchQuery: hit.query, matchOrdinal: hit.matchIndex },
          { recordHistory: true },
        );
        if (els.workspace.classList.contains('overlay-toc')) setTocOpen(false);
      });
      frag.appendChild(btn);
    }
    els.bookSearchResults.appendChild(frag);
  }

  function refreshChapterHighlights() {
    if (!state.activeBook || !state.activeMeta || activeAuxDoc) return;
    // Unwrap existing hl-mark spans before re-applying so edits/deletions reflect immediately
    const existing = Array.from(els.content.querySelectorAll('mark.hl-mark'));
    for (const m of existing) {
      const parent = m.parentNode;
      if (!parent) continue;
      while (m.firstChild) parent.insertBefore(m.firstChild, m);
      parent.removeChild(m);
      parent.normalize();
    }
    applyHighlightsToContainer(els.content, state.activeMeta.bookmarks, state.chapterIndex);
  }

  function updateActiveToc(chapterIdx, fragment = '') {
    const items = Array.from(els.tocList.children);
    let chosen = null;
    if (fragment) {
      chosen = items.find(
        (el) => Number(el.dataset.chapterIndex) === chapterIdx && el.dataset.fragment === fragment,
      );
    }
    if (!chosen) {
      chosen = items.find(
        (el) => Number(el.dataset.chapterIndex) === chapterIdx && !el.dataset.fragment,
      );
    }
    if (!chosen) {
      chosen = items.find((el) => Number(el.dataset.chapterIndex) === chapterIdx);
    }
    for (const el of items) {
      el.classList.toggle('active', el === chosen);
    }
  }

  function renderReaderToc() {
    els.tocList.innerHTML = '';
    if (!state.activeBook) return;
    const frag = document.createDocumentFragment();
    for (const item of state.activeBook.toc) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toc-item';
      btn.dataset.chapterIndex = String(item.chapterIndex);
      btn.dataset.fragment = item.fragment || '';
      btn.style.paddingLeft = 10 + (item.depth || 0) * 14 + 'px';
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        renderChapter(
          item.chapterIndex,
          item.fragment ? { fragment: item.fragment } : null,
          { recordHistory: true },
        );
        if (els.workspace.classList.contains('overlay-toc')) setTocOpen(false);
      });
      frag.appendChild(btn);
    }
    els.tocList.appendChild(frag);
    updateActiveToc(state.chapterIndex, activeFragment);
  }

  function renderReaderBookmarks() {
    const bms = (state.activeMeta && state.activeMeta.bookmarks) || [];
    els.drawerBmCount.textContent = String(bms.length);
    els.bookmarkList.innerHTML = '';
    if (!bms.length) {
      const empty = document.createElement('div');
      empty.className = 'bm-empty';
      empty.textContent = t('bmEmptyDrawer');
      els.bookmarkList.appendChild(empty);
      return;
    }
    for (const bm of bms) {
      els.bookmarkList.appendChild(
        createBookmarkElement(bm, {
          onOpen: () => {
            renderChapter(
              bm.chapterIndex,
              {
                anchor: bm.anchor || null,
                scrollTop: bm.scrollTop || 0,
              },
              { recordHistory: true },
            );
            if (els.workspace.classList.contains('overlay-toc')) setTocOpen(false);
          },
          onEdit: onEditBookmark ? () => onEditBookmark(bm) : null,
          onDelete: async () => {
            state.activeMeta.bookmarks = state.activeMeta.bookmarks.filter((x) => x.id !== bm.id);
            await idbPutMeta(state.activeMeta);
            renderReaderBookmarks();
            refreshChapterHighlights();
            showToast(t('toastBmRemoved'));
          },
        }),
      );
    }
  }

  function applyRestorePosition() {
    if (state.pendingFragment) {
      const id = state.pendingFragment;
      state.pendingFragment = null;
      const fragEl =
        els.content.querySelector('#' + CSS.escape(id)) ||
        els.content.querySelector('[name="' + CSS.escape(id) + '"]');
      if (fragEl) {
        fragEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        captureAnchor();
        updateProgressBar();
        return;
      }
    }
    if (state.anchor) {
      const target = findBlockById(els.content, state.anchor.id);
      if (target) restoreAnchor();
      else if (state.pendingScrollTop) els.viewport.scrollTop = Math.max(0, state.pendingScrollTop);
    } else if (state.pendingScrollTop) {
      els.viewport.scrollTop = Math.max(0, state.pendingScrollTop);
    }
    state.pendingScrollTop = 0;
    updateProgressBar();
  }

  function watchChapterMediaForReflow() {
    const imgs = els.content.querySelectorAll('img');
    for (const img of imgs) {
      const onLoaded = () => {
        if (
          !img.classList.contains('epub-inline-media') &&
          img.naturalHeight > 0 &&
          img.naturalHeight <= 44 &&
          img.naturalWidth <= 120 &&
          img.parentElement &&
          INLINE_TEXT_PARENTS.has(img.parentElement.tagName)
        ) {
          img.classList.add('epub-inline-media');
        }
        if (!userScrolledSinceRender && state.anchor) {
          restoreAnchor();
        }
        updateProgressBar();
      };
      if (img.complete) onLoaded();
      else img.addEventListener('load', onLoaded, { once: true });
    }
  }

  async function renderAuxDoc(auxDoc, fragment = '', opts = {}) {
    if (!state.activeBook || !auxDoc) return;
    if (opts.recordHistory !== false) pushNavSnapshot();

    const book = state.activeBook;
    const seq = ++state.chapterRenderSeq;
    const { html, heading, objectUrls } = await loadAndSanitizeEntry(
      book,
      auxDoc.href,
      'aux',
      auxDoc.title || t('auxDocLabel'),
      t,
    );
    if (seq !== state.chapterRenderSeq || state.activeBook !== book) {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      return;
    }

    revokeChapterUrls();
    state.chapterObjectUrls = objectUrls;
    activeAuxDoc = auxDoc;
    activeFragment = fragment || '';
    userScrolledSinceRender = false;

    els.content.innerHTML = html;
    els.viewport.scrollTop = 0;
    els.chapterCounter.textContent = t('auxDocLabel');
    els.btnPrev.disabled = true;
    els.btnFooterPrev.disabled = true;
    els.btnNext.disabled = true;
    els.btnFooterNext.disabled = true;
    updateFooterMeta(heading || auxDoc.title);
    watchChapterMediaForReflow();

    if (fragment || opts.anchor || opts.scrollTop) {
      state.pendingFragment = fragment || null;
      state.anchor = opts.anchor || null;
      state.pendingScrollTop = opts.scrollTop || 0;
      requestAnimationFrame(applyRestorePosition);
    } else {
      state.pendingFragment = null;
      state.pendingScrollTop = 0;
      state.anchor = null;
    }
    setToolbarAutoHidden(false);
    lastScrollTop = els.viewport.scrollTop;
    updateReturnButton();
  }

  async function renderChapter(index, restore, opts = {}) {
    if (!state.activeBook) return;
    const book = state.activeBook;
    const chapters = book.chapters;
    const clampedIdx = Math.max(0, Math.min(chapters.length - 1, index));

    if (opts.recordHistory && (activeAuxDoc || clampedIdx !== state.chapterIndex || (restore && restore.fragment))) {
      pushNavSnapshot();
    }

    const seq = ++state.chapterRenderSeq;
    const { html, heading, upgradedTitle, objectUrls } = await loadAndSanitizeChapter(
      book,
      clampedIdx,
      t,
    );
    if (seq !== state.chapterRenderSeq || state.activeBook !== book) {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      return;
    }

    revokeChapterUrls();
    state.chapterObjectUrls = objectUrls;
    state.chapterIndex = clampedIdx;
    activeAuxDoc = null;
    activeFragment = (restore && restore.fragment) || '';
    userScrolledSinceRender = false;

    if (upgradedTitle) {
      for (const item of book.toc) {
        if (item.chapterIndex === clampedIdx && /^(第 \d+ 节|Section \d+)$/.test(item.label)) {
          item.label = heading;
        }
      }
      renderReaderToc();
    }

    els.content.innerHTML = html;
    els.viewport.scrollTop = 0;
    hideSelectionBar();

    if (state.activeMeta && Array.isArray(state.activeMeta.bookmarks)) {
      applyHighlightsToContainer(els.content, state.activeMeta.bookmarks, clampedIdx);
    }

    els.chapterCounter.textContent = clampedIdx + 1 + ' / ' + chapters.length;
    els.btnPrev.disabled = clampedIdx <= 0;
    els.btnFooterPrev.disabled = clampedIdx <= 0;
    els.btnNext.disabled = clampedIdx >= chapters.length - 1;
    els.btnFooterNext.disabled = clampedIdx >= chapters.length - 1;

    updateActiveToc(clampedIdx, activeFragment);
    watchChapterMediaForReflow();

    if (restore && restore.searchQuery) {
      const hitEl = highlightSearchMatchInContainer(
        els.content,
        restore.searchQuery,
        restore.matchOrdinal || 0,
      );
      state.pendingFragment = null;
      state.pendingScrollTop = 0;
      state.anchor = null;
      requestAnimationFrame(() => {
        if (hitEl) {
          hitEl.scrollIntoView({ behavior: 'auto', block: 'center' });
          captureAnchor();
        }
        updateProgressBar();
        updateFooterMeta(heading || chapters[clampedIdx].title);
      });
    } else if (restore && (restore.fragment || restore.anchor || restore.scrollTop)) {
      state.pendingFragment = restore.fragment || null;
      state.anchor = restore.anchor || null;
      state.pendingScrollTop = restore.scrollTop || 0;
      requestAnimationFrame(() => {
        applyRestorePosition();
        updateFooterMeta(heading || chapters[clampedIdx].title);
      });
    } else {
      state.pendingFragment = null;
      state.pendingScrollTop = 0;
      state.anchor = null;
      captureAnchor();
      updateFooterMeta(heading || chapters[clampedIdx].title);
    }

    setToolbarAutoHidden(false);
    lastScrollTop = els.viewport.scrollTop;
    updateProgressBar();
    updateReturnButton();
    scheduleSaveProgress();
  }

  function buildCurrentSpotDraft() {
    if (!state.activeBook) return null;
    const ch = state.activeBook.chapters[state.chapterIndex];

    const sel = window.getSelection();
    const selectedStr = sel ? cleanText(sel.toString(), 110) : '';
    let anchor = state.anchor ? { ...state.anchor } : null;
    let quote = selectedStr;

    if (selectedStr && sel.rangeCount > 0) {
      const node = sel.getRangeAt(0).startContainer;
      const el = node.nodeType === 1 ? node : node.parentElement;
      const block = el && el.closest ? el.closest('[data-block-id]') : null;
      if (block) {
        anchor = { id: block.getAttribute('data-block-id'), ratio: 0 };
      }
    }

    if (!quote) {
      captureAnchor();
      anchor = state.anchor ? { ...state.anchor } : null;
      const targetBlock =
        (anchor && findBlockById(els.content, anchor.id)) ||
        els.content.querySelector('[data-block-id]');
      quote = cleanText(targetBlock ? targetBlock.textContent : ch.title, 100);
    }

    return {
      chapterIndex: state.chapterIndex,
      chapterTitle: ch.title,
      anchor,
      scrollTop: Math.round(els.viewport.scrollTop || 0),
      quote: quote || ch.title,
    };
  }

  // Internal chapter links, footnote links (including linear="no"), and image inspection
  els.content.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (link && state.activeBook) {
      const href = (link.getAttribute('href') || '').trim();
      if (!href) return;
      if (/^https?:\/\//i.test(href)) {
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        return;
      }
      e.preventDefault();
      if (href.startsWith('#')) {
        const id = href.slice(1);
        const target =
          els.content.querySelector('#' + CSS.escape(id)) ||
          els.content.querySelector('[name="' + CSS.escape(id) + '"]');
        if (target) {
          pushNavSnapshot();
          activeFragment = id;
          updateActiveToc(state.chapterIndex, id);
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }
      const [rawPath, fragment] = href.split('#');
      const currentHref = activeAuxDoc
        ? activeAuxDoc.href
        : state.activeBook.chapters[state.chapterIndex].href;
      const resolved = resolvePath(currentHref, rawPath).toLowerCase();
      const targetIdx = state.activeBook.chapters.findIndex(
        (c) => c.href.toLowerCase() === resolved,
      );
      if (targetIdx !== -1) {
        renderChapter(targetIdx, fragment ? { fragment } : null, { recordHistory: true });
        return;
      }
      if (state.activeBook.auxDocs && state.activeBook.auxDocs.has(resolved)) {
        renderAuxDoc(state.activeBook.auxDocs.get(resolved), fragment || '', {
          recordHistory: true,
        });
      }
      return;
    }

    // Click on existing highlight mark to inspect/edit its note
    const hlMark = e.target.closest('mark.hl-mark[data-bm-id]');
    if (hlMark && onEditBookmark && state.activeMeta) {
      const sel = window.getSelection();
      if (!sel || !sel.toString().trim()) {
        const bm = (state.activeMeta.bookmarks || []).find((x) => x.id === hlMark.dataset.bmId);
        if (bm) {
          onEditBookmark(bm);
          return;
        }
      }
    }

    // Click on non-inline image or SVG diagram to inspect in lightbox
    if (onInspectMedia) {
      const sel = window.getSelection();
      if (sel && sel.toString().trim()) return;
      const media = e.target.closest('img:not(.epub-inline-media), svg:not(.epub-inline-media)');
      if (media && els.content.contains(media)) {
        onInspectMedia(media);
      }
    }
  });

  // Scroll listener (progress bar, auto-hide toolbar, debounced anchor save)
  els.viewport.addEventListener(
    'scroll',
    () => {
      if (state.view !== 'reader') return;
      userScrolledSinceRender = true;
      updateProgressBar();
      const top = els.viewport.scrollTop;
      if (Date.now() < autoHideLockedUntil) {
        lastScrollTop = top;
      } else if (top <= 4) {
        setToolbarAutoHidden(false);
        lastScrollTop = top;
      } else {
        const diff = top - lastScrollTop;
        if (diff > 20) {
          setToolbarAutoHidden(true);
          lastScrollTop = top;
        } else if (diff < -8) {
          setToolbarAutoHidden(false);
          lastScrollTop = top;
        }
      }
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        captureAnchor();
        updateFooterMeta();
        scheduleSaveProgress();
      }, 80);
    },
    { passive: true },
  );

  if (els.returnSpotBtn) {
    els.returnSpotBtn.addEventListener('click', () => {
      returnToPreviousSpot();
    });
  }

  // Selection floating bar wiring
  document.addEventListener('selectionchange', () => {
    clearTimeout(selBarTimer);
    selBarTimer = setTimeout(showSelectionBarIfNeeded, 140);
  });
  els.viewport.addEventListener(
    'scroll',
    () => {
      if (els.selectionBar && !els.selectionBar.hidden) hideSelectionBar();
    },
    { passive: true },
  );

  if (els.selectionBar) {
    els.selectionBar.addEventListener('mousedown', (e) => {
      // Keep active text selection alive while clicking toolbar buttons
      e.preventDefault();
    });
    els.selectionBar.addEventListener('click', async (e) => {
      const draft = pendingSelectionDraft;
      if (!draft || !state.activeBook) return;
      const colorBtn = e.target.closest('[data-hl-color]');
      if (colorBtn && onQuickHighlight) {
        const color = colorBtn.dataset.hlColor;
        hideSelectionBar();
        window.getSelection()?.removeAllRanges();
        await onQuickHighlight(draft, color);
        return;
      }
      if (e.target.closest('#btn-sel-note') && onOpenNoteForSelection) {
        hideSelectionBar();
        window.getSelection()?.removeAllRanges();
        onOpenNoteForSelection(draft);
        return;
      }
      if (e.target.closest('#btn-sel-gemini')) {
        const text = formatGeminiCitation(
          draft.exactText,
          state.activeBook.title,
          draft.chapterTitle,
          state.lang,
        );
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand('copy');
          } catch {}
          ta.remove();
        }
        hideSelectionBar();
        showToast(t('toastCopiedGemini'));
      }
    });
  }

  if (els.bookSearchInput) {
    els.bookSearchInput.addEventListener('input', (e) => {
      clearTimeout(searchDebounce);
      const val = e.target.value;
      searchDebounce = setTimeout(() => runBookSearch(val), 220);
    });
    els.bookSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(searchDebounce);
        runBookSearch(els.bookSearchInput.value);
      }
    });
  }

  window.addEventListener('pagehide', saveProgressNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveProgressNow();
  });

  // Only trigger responsive reflow & anchor restoration when WIDTH actually changes
  // (ignores height-only changes from toolbar auto-hide animation).
  const ro = new ResizeObserver((entries) => {
    if (state.view !== 'reader') return;
    for (const entry of entries) {
      const w = Math.round(entry.contentRect.width);
      if (w > 0 && w !== lastWorkspaceWidth) {
        updateLayout(w);
        lastScrollTop = els.viewport.scrollTop;
        autoHideLockedUntil = Math.max(autoHideLockedUntil, Date.now() + 120);
      }
    }
  });
  ro.observe(els.workspace);

  return {
    revokeChapterUrls,
    resetLayoutWidth,
    clearNavHistory,
    clearSearchPanel,
    hideSelectionBar,
    refreshChapterHighlights,
    returnToPreviousSpot,
    hasNavHistory: () => navHistory.length > 0,
    updateReturnButton,
    updateFooterMeta,
    captureAnchor,
    saveProgressNow,
    scheduleSaveProgress,
    updateLayout,
    setTocOpen,
    switchDrawerTab,
    renderReaderToc,
    renderReaderBookmarks,
    renderChapter,
    buildCurrentSpotDraft,
  };
}
