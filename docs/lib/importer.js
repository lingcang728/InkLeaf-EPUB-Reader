// Single & recursive folder batch EPUB importer with streaming Blob persistence.
import { extractFolderCategory } from './backup.js';
import {
  META_STORE,
  idbGet,
  idbSaveBook,
  pickNewerProgress,
  readLocalProgress,
} from './db.js';
import { parseEpubStructure } from './epub.js';
import { SHELF_BATCH_SIZE } from './shelf.js';
import { computeBlobKey } from './zip.js';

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

export function createImportController({
  state,
  els,
  t,
  showToast,
  loadLibraryMeta,
  openBookByKey,
}) {
  async function importSingleBlob(blob, fileName, folder = '') {
    const key = await computeBlobKey(blob);
    const existing = await idbGet(META_STORE, key).catch(() => null);
    const parsed = await parseEpubStructure(blob, fileName, {
      extractCover: !existing || !existing.coverDataUrl,
      t,
    });

    const now = Date.now();
    const savedProgress = pickNewerProgress(existing && existing.progress, readLocalProgress(key));
    const resolvedFolder = folder || (existing && existing.folder) || '';
    const meta = {
      key,
      title: parsed.title,
      author: parsed.author,
      fileName,
      folder: resolvedFolder,
      size: blob.size || 0,
      chapterCount: parsed.chapters.length,
      chapterSizes: parsed.chapters.map((c) => c.size || 1024),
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
        const folder = extractFolderCategory(item.relPath);
        const res = await importSingleBlob(item.file, item.name, folder);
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
        const rel = f.webkitRelativePath || f._relPath || f.name;
        const res = await importSingleBlob(f, f.name, extractFolderCategory(rel));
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

  function refreshBatchModalLocale() {
    if (!els.batchModal.hidden && !state.batchRunning) {
      updateBatchModalHeader();
      renderBatchList();
    }
  }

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

  return {
    closeBatchModal,
    refreshBatchModalLocale,
  };
}
