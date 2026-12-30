// Reader view controller: chapter rendering, responsive reflow, anchor lock, bookmarks & TOC.
import { idbPutMeta, writeLocalProgress } from './db.js';
import { cleanText, loadAndSanitizeChapter, resolvePath } from './epub.js';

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
}) {
  let lastScrollTop = 0;
  let lastWorkspaceWidth = 0;
  let autoHideLockedUntil = 0;
  let saveTimer = null;
  let scrollTimer = null;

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
    if (!state.activeBook) return { within: 0, overall: 0 };
    const total = state.activeBook.chapters.length || 1;
    const maxScroll = Math.max(1, els.viewport.scrollHeight - els.viewport.clientHeight);
    const within = Math.max(0, Math.min(1, (els.viewport.scrollTop || 0) / maxScroll));
    const overall = Math.max(0, Math.min(1, (state.chapterIndex + within) / total));
    return { within, overall };
  }

  function updateProgressBar() {
    if (!els.progressFill || !state.activeBook) return;
    const { overall } = computeOverallProgress();
    els.progressFill.style.transform = 'scaleX(' + overall.toFixed(4) + ')';
    els.progressFill.style.opacity = overall > 0.005 ? '0.8' : '0';
  }

  function commitProgress() {
    if (!state.activeBook || !state.activeMeta) return;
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
    if (!state.activeMeta) return;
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
    const maxW = isWide ? 860 : isCompact ? w : Math.min(760, w - 24);

    document.documentElement.style.setProperty('--reader-font-size', baseFont.toFixed(2) + 'px');
    document.documentElement.style.setProperty(
      '--reader-line-height',
      isWide ? '1.84' : isCompact ? '1.7' : '1.78',
    );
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
    els.tabToc.classList.toggle('active', isToc);
    els.tabToc.setAttribute('aria-selected', String(isToc));
    els.tabBookmarks.classList.toggle('active', !isToc);
    els.tabBookmarks.setAttribute('aria-selected', String(!isToc));
    els.tocList.hidden = !isToc;
    els.bookmarkPanel.hidden = isToc;
  }

  function renderReaderToc() {
    els.tocList.innerHTML = '';
    if (!state.activeBook) return;
    const frag = document.createDocumentFragment();
    for (const item of state.activeBook.toc) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toc-item' + (item.chapterIndex === state.chapterIndex ? ' active' : '');
      btn.dataset.chapterIndex = String(item.chapterIndex);
      btn.style.paddingLeft = 10 + (item.depth || 0) * 14 + 'px';
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        renderChapter(item.chapterIndex, item.fragment ? { fragment: item.fragment } : null);
        if (els.workspace.classList.contains('overlay-toc')) setTocOpen(false);
      });
      frag.appendChild(btn);
    }
    els.tocList.appendChild(frag);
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
            renderChapter(bm.chapterIndex, {
              anchor: bm.anchor || null,
              scrollTop: bm.scrollTop || 0,
            });
            if (els.workspace.classList.contains('overlay-toc')) setTocOpen(false);
          },
          onDelete: async () => {
            state.activeMeta.bookmarks = state.activeMeta.bookmarks.filter((x) => x.id !== bm.id);
            await idbPutMeta(state.activeMeta);
            renderReaderBookmarks();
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

  async function renderChapter(index, restore) {
    if (!state.activeBook) return;
    const book = state.activeBook;
    const chapters = book.chapters;
    const clampedIdx = Math.max(0, Math.min(chapters.length - 1, index));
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

    els.chapterCounter.textContent = clampedIdx + 1 + ' / ' + chapters.length;
    els.chapterFooterMeta.textContent = heading || chapters[clampedIdx].title;
    els.btnPrev.disabled = clampedIdx <= 0;
    els.btnFooterPrev.disabled = clampedIdx <= 0;
    els.btnNext.disabled = clampedIdx >= chapters.length - 1;
    els.btnFooterNext.disabled = clampedIdx >= chapters.length - 1;

    Array.from(els.tocList.children).forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.chapterIndex) === clampedIdx);
    });

    if (restore && (restore.fragment || restore.anchor || restore.scrollTop)) {
      state.pendingFragment = restore.fragment || null;
      state.anchor = restore.anchor || null;
      state.pendingScrollTop = restore.scrollTop || 0;
      requestAnimationFrame(applyRestorePosition);
    } else {
      state.pendingFragment = null;
      state.pendingScrollTop = 0;
      state.anchor = null;
      captureAnchor();
    }

    setToolbarAutoHidden(false);
    lastScrollTop = els.viewport.scrollTop;
    updateProgressBar();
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

  // Internal chapter links
  els.content.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link || !state.activeBook) return;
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
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const [rawPath, fragment] = href.split('#');
    const currentHref = state.activeBook.chapters[state.chapterIndex].href;
    const resolved = resolvePath(currentHref, rawPath).toLowerCase();
    const targetIdx = state.activeBook.chapters.findIndex(
      (c) => c.href.toLowerCase() === resolved,
    );
    if (targetIdx !== -1) {
      renderChapter(targetIdx, fragment ? { fragment } : null);
    }
  });

  // Scroll listener (progress bar, auto-hide toolbar, debounced anchor save)
  els.viewport.addEventListener(
    'scroll',
    () => {
      if (state.view !== 'reader') return;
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
        scheduleSaveProgress();
      }, 80);
    },
    { passive: true },
  );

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
