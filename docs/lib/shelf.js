// Bookshelf view rendering, cover fallback, jump modal (chapters & saved spots), and deletion.
import {
  FILES_STORE,
  TOC_STORE,
  getBookPercent,
  getLastReadTimestamp,
  idbDeleteBook,
  idbGet,
  idbGetAllMeta,
  idbPutMeta,
  pickNewerProgress,
  pickRecentBook,
  pruneOrphanLocalProgress,
  readLocalProgress,
  removeLocalProgress,
  sortBooksForShelf,
} from './db.js';
import { parseEpubStructure } from './epub.js';

export const SHELF_BATCH_SIZE = 36;

export function createShelfController({
  state,
  els,
  t,
  showToast,
  formatRelativeTime,
  createBookmarkElement,
  openBookByKey,
  closeReaderToShelf,
  exportBookMarkdown,
}) {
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

  function getBookSpotLabel(meta) {
    if (!meta || !meta.progress) {
      const total = meta.chapterCount || 0;
      return total === 1 ? t('spotNotStartedSingle') : t('spotNotStarted', { total });
    }
    const chIdx = meta.progress.chapterIndex || 0;
    const total = meta.chapterCount || 1;
    const chTitle = meta.progress.chapterTitle || t('fallbackChapter', { n: chIdx + 1 });
    return t('spotChapter', { ch: chIdx + 1, total, title: chTitle });
  }

  function getFilteredBooks() {
    const q = state.searchQuery.trim().toLowerCase();
    const status = state.shelfStatusFilter || 'all';
    const folder = state.shelfFolderFilter || '';
    const sortBy = state.shelfSort || 'recent';

    let list = state.books.filter((b) => {
      if (q) {
        const hit =
          (b.title || '').toLowerCase().includes(q) ||
          (b.author || '').toLowerCase().includes(q) ||
          (b.fileName || '').toLowerCase().includes(q) ||
          (b.folder || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (folder && (b.folder || '') !== folder) return false;
      if (status !== 'all') {
        const pct = getBookPercent(b);
        const hasProg = Boolean(b.progress);
        if (status === 'unread' && hasProg) return false;
        if (status === 'reading' && (!hasProg || pct >= 98)) return false;
        if (status === 'finished' && pct < 98) return false;
      }
      return true;
    });

    if (sortBy === 'added') {
      list = list.slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    } else if (sortBy === 'title') {
      list = list
        .slice()
        .sort((a, b) =>
          (a.title || '').localeCompare(b.title || '', state.lang === 'zh' ? 'zh-CN' : 'en'),
        );
    } else if (sortBy === 'progress') {
      list = list.slice().sort((a, b) => getBookPercent(b) - getBookPercent(a));
    }
    return list;
  }

  function updateManageBar() {
    if (!els.shelfManageBar) return;
    const active = Boolean(state.shelfManageMode);
    els.shelfManageBar.hidden = !active;
    if (els.btnShelfManage) {
      els.btnShelfManage.textContent = active ? t('btnManageDone') : t('btnManage');
      els.btnShelfManage.classList.toggle('active', active);
    }
    if (!active) return;
    const n = state.selectedBookKeys.size;
    els.shelfManageSummary.textContent = t('manageSelected', { n });
    els.btnManageDelete.disabled = n === 0;
    els.btnManageDelete.textContent = t('manageDeleteBtn', { n });
  }

  function renderFolderFilterOptions() {
    if (!els.shelfFolderFilter) return;
    const counts = new Map();
    for (const b of state.books) {
      if (b.folder) counts.set(b.folder, (counts.get(b.folder) || 0) + 1);
    }
    const folders = Array.from(counts.keys()).sort((a, b) =>
      a.localeCompare(b, state.lang === 'zh' ? 'zh-CN' : 'en'),
    );
    if (!folders.length) {
      els.shelfFolderFilter.hidden = true;
      state.shelfFolderFilter = '';
      return;
    }
    if (state.shelfFolderFilter && !counts.has(state.shelfFolderFilter)) {
      state.shelfFolderFilter = '';
    }
    els.shelfFolderFilter.hidden = false;
    els.shelfFolderFilter.innerHTML = '';
    const optAll = document.createElement('option');
    optAll.value = '';
    optAll.textContent = t('folderAll');
    els.shelfFolderFilter.appendChild(optAll);
    for (const f of folders) {
      const opt = document.createElement('option');
      opt.value = f;
      opt.textContent = `${f} (${counts.get(f)})`;
      els.shelfFolderFilter.appendChild(opt);
    }
    els.shelfFolderFilter.value = state.shelfFolderFilter || '';
  }

  function buildBookCard(meta) {
    const card = document.createElement('article');
    card.className =
      'book-card' +
      (state.shelfManageMode && state.selectedBookKeys.has(meta.key) ? ' selected' : '');
    card.setAttribute('role', 'listitem');

    const top = document.createElement('div');
    top.className = 'book-card-top';
    top.addEventListener('click', () => {
      if (state.shelfManageMode) {
        if (state.selectedBookKeys.has(meta.key)) state.selectedBookKeys.delete(meta.key);
        else state.selectedBookKeys.add(meta.key);
        renderShelf();
        return;
      }
      openBookByKey(meta.key);
    });

    if (state.shelfManageMode) {
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'card-select-cb';
      cb.checked = state.selectedBookKeys.has(meta.key);
      cb.addEventListener('click', (e) => e.stopPropagation());
      cb.addEventListener('change', () => {
        if (cb.checked) state.selectedBookKeys.add(meta.key);
        else state.selectedBookKeys.delete(meta.key);
        card.classList.toggle('selected', cb.checked);
        updateManageBar();
      });
      top.appendChild(cb);
    }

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
    if (meta.folder) {
      const folderTag = document.createElement('span');
      folderTag.className = 'folder-chip';
      folderTag.textContent = meta.folder;
      author.appendChild(folderTag);
    }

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

    renderFolderFilterOptions();
    if (els.shelfStatusPills) {
      els.shelfStatusPills.querySelectorAll('[data-status-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.statusFilter === (state.shelfStatusFilter || 'all'));
      });
    }
    if (els.shelfSortSelect) {
      els.shelfSortSelect.value = state.shelfSort || 'recent';
    }
    updateManageBar();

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
    const isFiltered =
      Boolean(q) ||
      (state.shelfStatusFilter && state.shelfStatusFilter !== 'all') ||
      Boolean(state.shelfFolderFilter);
    const filtered = getFilteredBooks();
    els.shelfSectionTitle.textContent = isFiltered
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

  async function loadLibraryMeta() {
    try {
      const rawAll = await idbGetAllMeta();
      const toSync = [];
      const lean = rawAll.map((rec) => {
        const clean = { ...rec };
        const localProg = readLocalProgress(clean.key);
        const merged = pickNewerProgress(clean.progress, localProg);
        if (merged) {
          const hadNewerLocal =
            localProg && (!clean.progress || (localProg.updatedAt || 0) > (clean.progress.updatedAt || 0));
          clean.progress = merged;
          if ((merged.updatedAt || 0) > (clean.lastReadAt || 0)) {
            clean.lastReadAt = merged.updatedAt;
          }
          if ((merged.updatedAt || 0) > (clean.updatedAt || 0)) {
            clean.updatedAt = merged.updatedAt;
          }
          if (hadNewerLocal) toSync.push(clean);
        }
        if (!Array.isArray(clean.bookmarks)) clean.bookmarks = [];
        return clean;
      });
      state.books = sortBooksForShelf(lean);
      pruneOrphanLocalProgress(lean.map((b) => b.key));
      for (const rec of toSync) {
        idbPutMeta(rec).catch(() => {});
      }
    } catch {
      state.books = [];
    }
    renderShelf();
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
    if (els.btnJumpExportMd) {
      els.btnJumpExportMd.hidden = bms.length === 0;
    }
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
      const fileRec = await idbGet(FILES_STORE, bookKey).catch(() => null);
      if (fileRec && fileRec.blob) {
        try {
          const parsed = await parseEpubStructure(fileRec.blob, meta.fileName || meta.title, {
            extractCover: false,
            t,
          });
          tocRec = { key: bookKey, chapters: parsed.chapters, toc: parsed.toc };
        } catch {}
      }
    }

    if (state.jumpBookKey !== bookKey) return;
    renderJumpChapters(meta, tocRec);
  }

  function refreshJumpModalLocale() {
    if (els.jumpModal.hidden || !state.jumpBookKey) return;
    const meta = state.books.find((b) => b.key === state.jumpBookKey);
    if (!meta) return;
    els.jumpModalSub.textContent = t('jumpProgressSub', {
      spot: getBookSpotLabel(meta),
      pct: getBookPercent(meta),
    });
    els.btnJumpResume.textContent = meta.progress ? t('jumpResume') : t('jumpFromStart');
    renderJumpBookmarks(meta);
  }

  els.btnLoadMore.addEventListener('click', appendNextShelfBatch);
  els.shelfSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value || '';
    state.shelfVisibleCount = SHELF_BATCH_SIZE;
    renderShelf();
  });

  if (els.shelfStatusPills) {
    els.shelfStatusPills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-status-filter]');
      if (!btn) return;
      state.shelfStatusFilter = btn.dataset.statusFilter || 'all';
      state.shelfVisibleCount = SHELF_BATCH_SIZE;
      renderShelf();
    });
  }
  if (els.shelfFolderFilter) {
    els.shelfFolderFilter.addEventListener('change', (e) => {
      state.shelfFolderFilter = e.target.value || '';
      state.shelfVisibleCount = SHELF_BATCH_SIZE;
      renderShelf();
    });
  }
  if (els.shelfSortSelect) {
    els.shelfSortSelect.addEventListener('change', (e) => {
      state.shelfSort = e.target.value || 'recent';
      state.shelfVisibleCount = SHELF_BATCH_SIZE;
      renderShelf();
    });
  }
  if (els.btnShelfManage) {
    els.btnShelfManage.addEventListener('click', () => {
      state.shelfManageMode = !state.shelfManageMode;
      state.selectedBookKeys.clear();
      renderShelf();
    });
  }
  if (els.btnManageSelectAll) {
    els.btnManageSelectAll.addEventListener('click', () => {
      const visible = getFilteredBooks();
      const allSelected = visible.length > 0 && visible.every((b) => state.selectedBookKeys.has(b.key));
      if (allSelected) {
        for (const b of visible) state.selectedBookKeys.delete(b.key);
      } else {
        for (const b of visible) state.selectedBookKeys.add(b.key);
      }
      renderShelf();
    });
  }
  if (els.btnManageDelete) {
    els.btnManageDelete.addEventListener('click', async () => {
      const keys = Array.from(state.selectedBookKeys);
      if (!keys.length) return;
      if (!window.confirm(t('toastConfirmBatchDelete', { n: keys.length }))) return;
      for (const k of keys) {
        try {
          await idbDeleteBook(k);
          removeLocalProgress(k);
        } catch {}
      }
      state.selectedBookKeys.clear();
      state.shelfManageMode = false;
      await loadLibraryMeta();
      showToast(t('toastBatchDeleted', { n: keys.length }));
    });
  }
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
  if (els.btnJumpExportMd) {
    els.btnJumpExportMd.addEventListener('click', () => {
      const meta = state.books.find((b) => b.key === state.jumpBookKey);
      if (meta && exportBookMarkdown) exportBookMarkdown(meta);
    });
  }

  return {
    loadLibraryMeta,
    renderShelf,
    closeJumpModal,
    refreshJumpModalLocale,
  };
}
