// InkLeaf Standalone Bookshelf & EPUB Dark Reader (Zero External Dependencies)
// Native top-level DOM rendering for full Chrome Ask Gemini compatibility.
(() => {
  'use strict';

  const DB_NAME = 'inkleaf-library-v2';
  const DB_VERSION = 1;
  const META_STORE = 'meta';
  const FILES_STORE = 'files';
  const THEME_KEY = 'inkleaf-theme';
  const LOCAL_PROGRESS_PREFIX = 'inkleaf-prog:';
  const EXT_CHANNEL = 'inkleaf-ext';

  const state = {
    view: 'shelf', // 'shelf' | 'reader'
    books: [], // array of light meta records sorted by updatedAt desc
    searchQuery: '',
    themeMode: localStorage.getItem(THEME_KEY) || 'dark',
    // Active reader session
    activeBook: null, // { key, title, author, chapters: [{ title, href, html }], toc: [...] }
    activeMeta: null, // light meta record currently open
    chapterIndex: 0,
    fontScale: 100,
    tocOpen: false,
    drawerTab: 'toc', // 'toc' | 'bookmarks'
    objectUrls: [],
    anchor: null,
    pendingScrollTop: 0,
    pendingFragment: null,
    // Modals
    jumpBookKey: null,
    jumpTab: 'chapters',
    pendingBookmarkDraft: null,
    // Extension chunk transfers
    transfers: new Map(),
  };

  const els = {
    fileInput: document.getElementById('file-input'),
    shelfView: document.getElementById('shelf-view'),
    readerView: document.getElementById('reader-view'),
    // Shelf
    shelfCountPill: document.getElementById('shelf-count-pill'),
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
    shelfNoMatch: document.getElementById('shelf-no-match'),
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

  // ==================== 1. TOAST & UTILITIES ====================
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

  function hashBuffer(buffer) {
    const bytes = new Uint8Array(buffer);
    let h = 0x811c9dc5;
    const step = bytes.length > 2000000 ? Math.ceil(bytes.length / 2000000) : 1;
    for (let i = 0; i < bytes.length; i += step) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }

  function formatRelativeTime(ts) {
    if (!ts) return '未阅读';
    const diff = Date.now() - ts;
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    const d = new Date(ts);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function cleanText(str, maxLen) {
    const s = String(str || '').replace(/\s+/g, ' ').trim();
    if (!maxLen || s.length <= maxLen) return s;
    return s.slice(0, maxLen).trim() + '…';
  }

  function makeFallbackCover(title) {
    const wrap = document.createElement('div');
    wrap.className = 'fallback-cover';
    const mark = document.createElement('div');
    mark.className = 'fallback-cover-mark';
    mark.textContent = (title || '书').trim().slice(0, 1).toUpperCase();
    const label = document.createElement('div');
    label.className = 'fallback-cover-title';
    label.textContent = title || '未命名书籍';
    wrap.appendChild(mark);
    wrap.appendChild(label);
    return wrap;
  }

  function renderCoverInto(container, coverDataUrl, title) {
    container.innerHTML = '';
    if (coverDataUrl) {
      const img = document.createElement('img');
      img.src = coverDataUrl;
      img.alt = title || '封面';
      img.loading = 'lazy';
      container.appendChild(img);
    } else {
      container.appendChild(makeFallbackCover(title));
    }
  }

  // ==================== 2. THEME ====================
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const isDark =
      state.themeMode === 'dark'
        ? true
        : state.themeMode === 'light'
          ? false
          : darkMedia.matches;
    document.documentElement.classList.toggle('dark', isDark);
    const labelMap = {
      dark: '深色',
      system: darkMedia.matches ? '系统(深)' : '系统(浅)',
      light: '浅色',
    };
    const label = labelMap[state.themeMode] || '深色';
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
  darkMedia.addEventListener('change', applyTheme);
  els.btnThemeShelf.addEventListener('click', cycleTheme);
  els.btnThemeReader.addEventListener('click', cycleTheme);
  applyTheme();

  // ==================== 3. INDEXEDDB V2 (SPLIT META + FILES) ====================
  let dbPromise = null;
  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(META_STORE)) {
            db.createObjectStore(META_STORE, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(FILES_STORE)) {
            db.createObjectStore(FILES_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  function idbGet(storeName, key) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        }),
    );
  }

  function idbGetAllMeta() {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(META_STORE, 'readonly');
          const req = tx.objectStore(META_STORE).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        }),
    );
  }

  function idbPutMeta(meta) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(META_STORE, 'readwrite');
          tx.objectStore(META_STORE).put(meta);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        }),
    );
  }

  function idbSaveBook(meta, bytes) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction([META_STORE, FILES_STORE], 'readwrite');
          tx.objectStore(META_STORE).put(meta);
          tx.objectStore(FILES_STORE).put({ key: meta.key, bytes });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        }),
    );
  }

  function idbDeleteBook(key) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction([META_STORE, FILES_STORE], 'readwrite');
          tx.objectStore(META_STORE).delete(key);
          tx.objectStore(FILES_STORE).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        }),
    );
  }

  function readLocalProgress(key) {
    try {
      const raw = localStorage.getItem(LOCAL_PROGRESS_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeLocalProgress(key, progress) {
    try {
      localStorage.setItem(LOCAL_PROGRESS_PREFIX + key, JSON.stringify(progress));
    } catch {}
  }

  function pickNewerProgress(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    return (b.updatedAt || 0) > (a.updatedAt || 0) ? b : a;
  }

  // ==================== 4. PURE-JS EPUB PARSER (ZERO DEPENDENCIES) ====================
  function parseZip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const minOff = Math.max(0, bytes.byteLength - 65557);
    for (let i = bytes.byteLength - 22; i >= minOff; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd === -1) throw new Error('无效的 EPUB/ZIP 文件');
    const count = view.getUint16(eocd + 10, true);
    let pos = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');
    const entries = new Map();
    for (let i = 0; i < count; i++) {
      if (pos + 46 > bytes.byteLength) break;
      const method = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const lfhOffset = view.getUint32(pos + 42, true);
      const name = dec
        .decode(bytes.subarray(pos + 46, pos + 46 + nameLen))
        .replace(/\\/g, '/');
      entries.set(name.replace(/^\/+/, '').toLowerCase(), {
        name,
        method,
        compSize,
        lfhOffset,
      });
      pos += 46 + nameLen + extraLen + commentLen;
    }

    async function readEntry(path) {
      const key = String(path || '').replace(/^\/+/, '').replace(/\\/g, '/').toLowerCase();
      const entry = entries.get(key);
      if (!entry) return null;
      const lfh = entry.lfhOffset;
      const nLen = view.getUint16(lfh + 26, true);
      const eLen = view.getUint16(lfh + 28, true);
      const start = lfh + 30 + nLen + eLen;
      const slice = bytes.subarray(start, start + entry.compSize);
      if (entry.method === 0) return new Uint8Array(slice);
      if (entry.method === 8) {
        const ds = new DecompressionStream('deflate-raw');
        const w = ds.writable.getWriter();
        const wp = w.write(new Uint8Array(slice)).then(() => w.close());
        const chunks = [];
        const r = ds.readable.getReader();
        let total = 0;
        while (true) {
          const { done, value } = await r.read();
          if (done) break;
          chunks.push(value);
          total += value.byteLength;
        }
        await wp;
        const out = new Uint8Array(total);
        let off = 0;
        for (const c of chunks) {
          out.set(c, off);
          off += c.byteLength;
        }
        return out;
      }
      throw new Error('不支持的 ZIP 压缩方式: ' + entry.method);
    }

    return { entries, readEntry };
  }

  function resolvePath(base, rel) {
    const clean = (rel || '').split('#')[0].split('?')[0].trim();
    if (!clean) return base;
    let decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {}
    if (decoded.startsWith('/')) return decoded.replace(/^\/+/, '');
    const parts = base.replace(/\\/g, '/').split('/');
    parts.pop();
    for (const p of decoded.split('/')) {
      if (!p || p === '.') continue;
      if (p === '..') parts.pop();
      else parts.push(p);
    }
    return parts.join('/');
  }

  function guessMime(path) {
    const ext = (path.split('.').pop() || '').toLowerCase();
    const map = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      svg: 'image/svg+xml',
      avif: 'image/avif',
    };
    return map[ext] || 'application/octet-stream';
  }

  function parseNavTocXml(xhtml) {
    const doc = new DOMParser().parseFromString(xhtml, 'text/html');
    const nav =
      doc.querySelector('nav[epub\\:type*="toc"]') ||
      doc.querySelector('nav[role="doc-toc"]') ||
      doc.querySelector('nav');
    if (!nav) return [];
    const items = [];
    function walk(listEl, depth) {
      for (const child of Array.from(listEl.children)) {
        if (child.tagName.toLowerCase() !== 'li') continue;
        const link = child.querySelector(':scope > a, :scope > span > a');
        if (link) {
          const href = (link.getAttribute('href') || '').trim();
          const label = cleanText(link.textContent, 120);
          if (href && label) items.push({ label, href, depth });
        }
        const sub = child.querySelector(':scope > ol, :scope > ul');
        if (sub) walk(sub, depth + 1);
      }
    }
    const rootList = nav.querySelector('ol, ul');
    if (rootList) walk(rootList, 0);
    return items;
  }

  function parseNcxTocXml(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const navMap = doc.querySelector('navMap');
    if (!navMap) return [];
    const items = [];
    function walk(parent, depth) {
      for (const node of Array.from(parent.children)) {
        if (node.localName !== 'navPoint') continue;
        const textNode = node.querySelector(':scope > navLabel > text');
        const contentNode = node.querySelector(':scope > content');
        const label = cleanText(textNode ? textNode.textContent : '', 120);
        const href = contentNode ? (contentNode.getAttribute('src') || '').trim() : '';
        if (label && href) items.push({ label, href, depth });
        walk(node, depth + 1);
      }
    }
    walk(navMap, 0);
    return items;
  }

  function sanitizeHtml(raw, chapterIdx, assetMap, basePath) {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((n) => n.remove());
    let blockId = 0;
    const blockTags = new Set([
      'H1',
      'H2',
      'H3',
      'H4',
      'H5',
      'H6',
      'P',
      'BLOCKQUOTE',
      'PRE',
      'UL',
      'OL',
      'FIGURE',
      'TABLE',
    ]);
    doc.body.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (
          name.startsWith('on') ||
          name === 'style' ||
          name === 'bgcolor' ||
          name === 'text' ||
          name === 'color'
        ) {
          el.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) {
          el.setAttribute(attr.name, '#');
        }
      }
      if (el.tagName === 'IMG') {
        const src = el.getAttribute('src');
        if (src && !/^(https?:|data:|blob:)/i.test(src)) {
          const resolved = resolvePath(basePath, src).toLowerCase();
          if (assetMap.has(resolved)) el.setAttribute('src', assetMap.get(resolved));
        }
      }
      if (el.tagName === 'IMAGE') {
        const href = el.getAttribute('xlink:href') || el.getAttribute('href');
        if (href && !/^(https?:|data:|blob:)/i.test(href)) {
          const resolved = resolvePath(basePath, href).toLowerCase();
          if (assetMap.has(resolved)) {
            el.setAttribute('href', assetMap.get(resolved));
            el.removeAttribute('xlink:href');
          }
        }
      }
      if (blockTags.has(el.tagName)) {
        el.setAttribute('data-block-id', 'ch' + chapterIdx + '-b' + blockId++);
      }
    });
    const heading = cleanText(doc.body.querySelector('h1,h2,h3')?.textContent, 120);
    return { html: doc.body.innerHTML, heading };
  }

  async function createCoverThumbnail(bytes, mime) {
    if (!bytes || !bytes.byteLength) return null;
    // Skip SVG or oversized broken data gracefully
    const blob = new Blob([bytes], { type: mime || 'image/jpeg' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const maxW = 240;
      const ratio = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', 0.78);
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function parseEpub(buffer, fallbackName, { extractImages = true, extractCover = false } = {}) {
    const dec = new TextDecoder('utf-8');
    const zip = parseZip(buffer);
    const containerBytes = await zip.readEntry('META-INF/container.xml');
    let opfPath = null;
    if (containerBytes) {
      const cDoc = new DOMParser().parseFromString(dec.decode(containerBytes), 'application/xml');
      opfPath = cDoc.querySelector('rootfile')?.getAttribute('full-path');
    }
    if (!opfPath) {
      for (const [k, v] of zip.entries) {
        if (k.endsWith('.opf')) {
          opfPath = v.name;
          break;
        }
      }
    }
    if (!opfPath) throw new Error('未找到 EPUB 清单文件 (.opf)');

    const opfBytes = await zip.readEntry(opfPath);
    if (!opfBytes) throw new Error('无法读取 OPF 清单文件');
    const opfDoc = new DOMParser().parseFromString(dec.decode(opfBytes), 'application/xml');

    const titleNode =
      opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
    const creatorNode =
      opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator');
    const title = cleanText(titleNode?.textContent, 140) || fallbackName.replace(/\.epub$/i, '');
    const author = cleanText(creatorNode?.textContent, 100);

    const manifest = new Map();
    const assetMap = new Map();
    const objectUrls = [];
    let navHref = null;
    let ncxId = opfDoc.querySelector('spine')?.getAttribute('toc') || null;
    let coverItem = null;

    const metaNodes = Array.from(opfDoc.getElementsByTagNameNS('*', 'meta'));
    const coverMeta = metaNodes.find(
      (m) => (m.getAttribute('name') || '').toLowerCase() === 'cover',
    );
    const coverMetaId = coverMeta ? coverMeta.getAttribute('content') : null;
    const spineEl = opfDoc.getElementsByTagNameNS('*', 'spine')[0];
    if (!ncxId && spineEl) ncxId = spineEl.getAttribute('toc') || null;

    const manifestItems = Array.from(opfDoc.getElementsByTagNameNS('*', 'item'));
    for (const item of manifestItems) {
      const id = item.getAttribute('id') || '';
      const href = item.getAttribute('href') || '';
      const mt = item.getAttribute('media-type') || '';
      const props = (item.getAttribute('properties') || '').split(/\s+/);
      if (id && href) manifest.set(id, { id, href, mt, props });
      if (props.includes('nav') && href) navHref = href;
      if (!ncxId && mt === 'application/x-dtbncx+xml') ncxId = id;

      const isImage = mt.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(href);
      if (isImage && href) {
        if (props.includes('cover-image') || (coverMetaId && id === coverMetaId)) {
          coverItem = { id, href, mt };
        } else if (!coverItem && /cover/i.test(id + ' ' + href)) {
          coverItem = { id, href, mt };
        }
        if (extractImages) {
          const full = resolvePath(opfPath, href);
          const imgBytes = await zip.readEntry(full);
          if (imgBytes) {
            const url = URL.createObjectURL(new Blob([imgBytes], { type: mt || guessMime(full) }));
            objectUrls.push(url);
            assetMap.set(full.toLowerCase(), url);
          }
        }
      }
    }

    let coverDataUrl = null;
    if (extractCover && coverItem) {
      const fullCover = resolvePath(opfPath, coverItem.href);
      const cBytes = await zip.readEntry(fullCover);
      if (cBytes) {
        coverDataUrl = await createCoverThumbnail(cBytes, coverItem.mt || guessMime(fullCover));
      }
    }

    const spineRefs = Array.from(opfDoc.getElementsByTagNameNS('*', 'itemref'))
      .filter((r) => r.getAttribute('linear') !== 'no')
      .map((r) => manifest.get(r.getAttribute('idref')))
      .filter(Boolean);

    const orderedItems =
      spineRefs.length > 0
        ? spineRefs
        : Array.from(manifest.values()).filter(
            (item) => /xhtml|html/i.test(item.mt) || /\.(x?html?|htm)$/i.test(item.href),
          );

    const chapters = [];
    const pathToChapterIdx = new Map();

    for (const item of orderedItems) {
      const full = resolvePath(opfPath, item.href);
      const rawBytes = await zip.readEntry(full);
      if (!rawBytes) continue;
      const { html, heading } = sanitizeHtml(dec.decode(rawBytes), chapters.length, assetMap, full);
      if (!html.trim()) continue;
      const idx = chapters.length;
      pathToChapterIdx.set(full.toLowerCase(), idx);
      chapters.push({
        title: heading || '第 ' + (idx + 1) + ' 节',
        href: full,
        html,
      });
    }

    if (!chapters.length) {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      throw new Error('未能提取到可读章节（文件可能受 DRM 加密或已损坏）');
    }

    // Parse TOC (EPUB 3 nav preferred -> EPUB 2 NCX -> fallback chapters)
    let rawToc = [];
    let tocBasePath = opfPath;
    if (navHref) {
      const fullNav = resolvePath(opfPath, navHref);
      const navBytes = await zip.readEntry(fullNav);
      if (navBytes) {
        tocBasePath = fullNav;
        rawToc = parseNavTocXml(dec.decode(navBytes));
      }
    }
    if (!rawToc.length && ncxId && manifest.has(ncxId)) {
      const fullNcx = resolvePath(opfPath, manifest.get(ncxId).href);
      const ncxBytes = await zip.readEntry(fullNcx);
      if (ncxBytes) {
        tocBasePath = fullNcx;
        rawToc = parseNcxTocXml(dec.decode(ncxBytes));
      }
    }

    const toc = [];
    for (const entry of rawToc) {
      const [rawPath, fragment] = entry.href.split('#');
      const resolved = resolvePath(tocBasePath, rawPath);
      const chapterIndex = pathToChapterIdx.get(resolved.toLowerCase());
      if (chapterIndex === undefined) continue;
      if (chapters[chapterIndex].title.startsWith('第 ') && entry.label) {
        chapters[chapterIndex].title = entry.label;
      }
      toc.push({
        label: entry.label,
        chapterIndex,
        fragment: fragment || '',
        depth: Math.min(3, entry.depth || 0),
      });
    }
    if (!toc.length) {
      chapters.forEach((ch, idx) => {
        toc.push({ label: ch.title, chapterIndex: idx, fragment: '', depth: 0 });
      });
    }

    return { title, author, chapters, toc, coverDataUrl, objectUrls };
  }

  // ==================== 5. BOOKSHELF MANAGEMENT ====================
  async function loadLibraryMeta() {
    try {
      const all = await idbGetAllMeta();
      for (const rec of all) {
        const localProg = readLocalProgress(rec.key);
        const merged = pickNewerProgress(rec.progress, localProg);
        if (merged) {
          rec.progress = merged;
          if ((merged.updatedAt || 0) > (rec.updatedAt || 0)) {
            rec.updatedAt = merged.updatedAt;
          }
        }
        if (!Array.isArray(rec.bookmarks)) rec.bookmarks = [];
      }
      all.sort((a, b) => (b.updatedAt || b.addedAt || 0) - (a.updatedAt || a.addedAt || 0));
      state.books = all;
    } catch {
      state.books = [];
    }
    renderShelf();
  }

  function getBookPercent(meta) {
    if (!meta || !meta.progress) return 0;
    if (typeof meta.progress.percent === 'number') {
      return Math.max(0, Math.min(100, Math.round(meta.progress.percent)));
    }
    const total = meta.chapterCount || 1;
    const ch = meta.progress.chapterIndex || 0;
    const ratio = meta.progress.scrollRatio || 0;
    return Math.max(0, Math.min(100, Math.round(((ch + ratio) / total) * 100)));
  }

  function getBookSpotLabel(meta) {
    if (!meta || !meta.progress) {
      return '尚未开始 · 共 ' + (meta.chapterCount || 0) + ' 章';
    }
    const chIdx = meta.progress.chapterIndex || 0;
    const total = meta.chapterCount || 1;
    const chTitle =
      meta.progress.chapterTitle ||
      (meta.chapters && meta.chapters[chIdx] && meta.chapters[chIdx].title) ||
      '第 ' + (chIdx + 1) + ' 章';
    return '第 ' + (chIdx + 1) + '/' + total + ' 章 · ' + chTitle;
  }

  function renderShelf() {
    const count = state.books.length;
    els.shelfCountPill.textContent = count + ' 本书';
    els.shelfSearchWrap.hidden = count < 2;

    if (count === 0) {
      els.recentBanner.hidden = true;
      els.shelfGridSection.hidden = true;
      els.shelfEmpty.hidden = false;
      document.title = 'InkLeaf · EPUB 书架';
      return;
    }

    els.shelfEmpty.hidden = true;
    els.shelfGridSection.hidden = false;
    document.title = 'InkLeaf · 我的书架 (' + count + ')';

    // Recent banner: top-most updated book
    const recent = state.books[0];
    els.recentBanner.hidden = false;
    renderCoverInto(els.recentCover, recent.coverDataUrl, recent.title);
    els.recentTitle.textContent = recent.title;
    const pct = getBookPercent(recent);
    const bmCount = (recent.bookmarks || []).length;
    els.recentMeta.textContent =
      getBookSpotLabel(recent) +
      (bmCount ? ' · ' + bmCount + ' 处重要位置' : '') +
      ' · ' +
      formatRelativeTime(recent.updatedAt);
    els.recentProgressFill.style.width = pct + '%';
    els.recentProgressText.textContent = pct + '%';
    els.btnRecentContinue.textContent = recent.progress ? '继续阅读' : '开始阅读';
    els.btnRecentContinue.onclick = () => openBookByKey(recent.key);
    els.btnRecentJump.onclick = () => openJumpModal(recent.key);

    // Filtered grid
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = q
      ? state.books.filter(
          (b) =>
            (b.title || '').toLowerCase().includes(q) ||
            (b.author || '').toLowerCase().includes(q) ||
            (b.fileName || '').toLowerCase().includes(q),
        )
      : state.books;

    els.shelfSectionTitle.textContent = q
      ? '搜索结果 (' + filtered.length + '/' + count + ')'
      : '全部书籍 (' + count + ')';
    els.bookGrid.innerHTML = '';
    els.shelfNoMatch.hidden = filtered.length > 0;

    for (const meta of filtered) {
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
      author.textContent = meta.author || meta.fileName || '本地 EPUB';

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
      timeSpan.textContent = formatRelativeTime(meta.updatedAt);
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
      btnRead.textContent = meta.progress ? '继续读' : '开始读';
      btnRead.addEventListener('click', () => openBookByKey(meta.key));

      const btnJump = document.createElement('button');
      btnJump.type = 'button';
      btnJump.className = 'card-action-btn';
      btnJump.textContent = '章节/位置';
      btnJump.addEventListener('click', () => openJumpModal(meta.key));

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'danger-btn';
      btnDel.title = '从书架删除';
      btnDel.textContent = '删除';
      btnDel.addEventListener('click', () => confirmDeleteBook(meta));

      btns.appendChild(btnRead);
      btns.appendChild(btnJump);
      btns.appendChild(btnDel);

      foot.appendChild(badges);
      foot.appendChild(btns);
      card.appendChild(top);
      card.appendChild(foot);
      els.bookGrid.appendChild(card);
    }
  }

  async function confirmDeleteBook(meta) {
    if (!window.confirm('确定从本地书架移除《' + meta.title + '》吗？阅读进度与书签也将一并删除。')) {
      return;
    }
    try {
      await idbDeleteBook(meta.key);
      try {
        localStorage.removeItem(LOCAL_PROGRESS_PREFIX + meta.key);
      } catch {}
      if (state.activeMeta && state.activeMeta.key === meta.key) {
        closeReaderToShelf(false);
      }
      await loadLibraryMeta();
      showToast('已删除《' + meta.title + '》');
    } catch {
      showToast('删除失败，请重试');
    }
  }

  async function importEpubBuffers(entries, { autoOpenSingle = true } = {}) {
    if (!entries || !entries.length) return;
    let importedCount = 0;
    let lastKey = null;
    let lastError = '';

    for (const item of entries) {
      try {
        showToast('正在解析 ' + item.name + ' …', 8000);
        const buf = item.buffer;
        const key = 'file:' + buf.byteLength + ':' + hashBuffer(buf);
        const existing = await idbGet(META_STORE, key).catch(() => null);
        const parsed = await parseEpub(buf, item.name, {
          extractImages: false,
          extractCover: !existing || !existing.coverDataUrl,
        });
        parsed.objectUrls.forEach((u) => URL.revokeObjectURL(u));

        const now = Date.now();
        const savedProgress = pickNewerProgress(existing && existing.progress, readLocalProgress(key));
        const meta = {
          key,
          title: parsed.title,
          author: parsed.author,
          fileName: item.name,
          size: buf.byteLength,
          chapterCount: parsed.chapters.length,
          chapters: parsed.chapters.map((c) => ({ title: c.title, href: c.href })),
          toc: parsed.toc,
          coverDataUrl: (existing && existing.coverDataUrl) || parsed.coverDataUrl || null,
          progress: savedProgress,
          bookmarks: (existing && Array.isArray(existing.bookmarks) && existing.bookmarks) || [],
          addedAt: (existing && existing.addedAt) || now,
          updatedAt: now,
        };

        await idbSaveBook(meta, buf);
        importedCount += 1;
        lastKey = key;
      } catch (err) {
        lastError = (item.name || '文件') + '：' + (err && err.message ? err.message : '解析失败');
      }
    }

    await loadLibraryMeta();

    if (importedCount === 1 && autoOpenSingle && lastKey) {
      showToast('已导入并打开');
      await openBookByKey(lastKey);
    } else if (importedCount > 0) {
      showToast('已导入 ' + importedCount + ' 本 EPUB 到本地书架');
    } else if (lastError) {
      showToast(lastError, 5500);
    }
  }

  async function handleFileList(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && /\.epub$/i.test(f.name) || f.type === 'application/epub+zip');
    if (!files.length) {
      showToast('请选择有效的 .epub 电子书文件');
      return;
    }
    const entries = [];
    for (const file of files) {
      const buffer = await file.arrayBuffer();
      entries.push({ name: file.name, buffer });
    }
    await importEpubBuffers(entries, { autoOpenSingle: entries.length === 1 });
  }

  // ==================== 6. JUMP MODAL (PICK CHAPTER OR IMPORTANT SPOT FROM SHELF) ====================
  function openJumpModal(bookKey, defaultTab = 'chapters') {
    const meta = state.books.find((b) => b.key === bookKey);
    if (!meta) return;
    state.jumpBookKey = bookKey;
    state.jumpTab = defaultTab;
    els.jumpModalTitle.textContent = meta.title;
    els.jumpModalSub.textContent = getBookSpotLabel(meta) + ' · 进度 ' + getBookPercent(meta) + '%';
    els.jumpBmCount.textContent = String((meta.bookmarks || []).length);
    els.btnJumpResume.textContent = meta.progress ? '从上次进度继续' : '从头开始阅读';
    renderJumpModalLists(meta);
    switchJumpTab(defaultTab);
    els.jumpModal.hidden = false;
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

  function renderJumpModalLists(meta) {
    const currentChIdx = meta.progress ? meta.progress.chapterIndex : -1;

    // Chapters / TOC
    els.jumpChaptersList.innerHTML = '';
    const tocList =
      Array.isArray(meta.toc) && meta.toc.length
        ? meta.toc
        : (meta.chapters || []).map((c, idx) => ({
            label: c.title,
            chapterIndex: idx,
            fragment: '',
            depth: 0,
          }));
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
      els.jumpChaptersList.appendChild(btn);
    }

    // Bookmarks / Important Spots
    els.jumpBookmarksList.innerHTML = '';
    const bms = Array.isArray(meta.bookmarks) ? meta.bookmarks : [];
    if (!bms.length) {
      const empty = document.createElement('div');
      empty.className = 'bm-empty';
      empty.textContent = '这本书还没有标记「重要位置」。阅读时点右上角「★ 标记位置」即可收藏任意段落或划选句。';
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
            renderJumpModalLists(meta);
            renderShelf();
            showToast('已移除该重要位置');
          },
        }),
      );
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
    note.textContent = bm.note ? '★ ' + bm.note : '★ ' + (bm.chapterTitle || '第 ' + (bm.chapterIndex + 1) + ' 章');

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'danger-btn';
    del.textContent = '删除';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete();
    });

    top.appendChild(note);
    top.appendChild(del);

    const quote = document.createElement('p');
    quote.className = 'bm-item-quote';
    quote.textContent = bm.quote || bm.chapterTitle || '已标记位置';

    const metaRow = document.createElement('div');
    metaRow.className = 'bm-item-meta';
    const chSpan = document.createElement('span');
    chSpan.textContent = bm.chapterTitle || '第 ' + (bm.chapterIndex + 1) + ' 章';
    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatRelativeTime(bm.createdAt);
    metaRow.appendChild(chSpan);
    metaRow.appendChild(timeSpan);

    item.appendChild(top);
    item.appendChild(quote);
    item.appendChild(metaRow);
    return item;
  }

  // ==================== 7. READER LIFECYCLE & NAVIGATION ====================
  function switchView(view) {
    state.view = view;
    document.body.dataset.view = view;
    els.shelfView.hidden = view !== 'shelf';
    els.readerView.hidden = view !== 'reader';
    if (view === 'shelf') {
      document.body.classList.remove('toolbar-auto-hidden');
    }
  }

  function revokeActiveUrls() {
    state.objectUrls.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
    state.objectUrls = [];
  }

  async function openBookByKey(bookKey, jumpTarget) {
    try {
      const [meta, fileRec] = await Promise.all([
        idbGet(META_STORE, bookKey),
        idbGet(FILES_STORE, bookKey),
      ]);
      if (!meta || !fileRec || !fileRec.bytes) {
        showToast('未找到该书本地文件，请重新导入');
        return;
      }
      showToast('正在打开《' + meta.title + '》…', 4000);
      const parsed = await parseEpub(fileRec.bytes, meta.fileName || meta.title, {
        extractImages: true,
        extractCover: false,
      });

      revokeActiveUrls();
      state.objectUrls = parsed.objectUrls;

      const mergedProgress = pickNewerProgress(meta.progress, readLocalProgress(bookKey));
      meta.progress = mergedProgress;
      if (!Array.isArray(meta.bookmarks)) meta.bookmarks = [];

      state.activeBook = {
        key: bookKey,
        title: parsed.title,
        author: parsed.author,
        chapters: parsed.chapters,
        toc: parsed.toc,
      };
      state.activeMeta = meta;

      if (mergedProgress && typeof mergedProgress.fontScale === 'number') {
        state.fontScale = Math.max(75, Math.min(150, Math.round(mergedProgress.fontScale)));
      } else {
        state.fontScale = 100;
      }
      els.zoomLabel.textContent = state.fontScale + '%';
      els.bookTitle.textContent = parsed.title;
      document.title = parsed.title + ' · InkLeaf';

      switchView('reader');
      setTocOpen(false);
      renderReaderToc();
      renderReaderBookmarks();
      updateLayout(els.workspace.clientWidth || window.innerWidth);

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

      renderChapter(startChapter, restore);
      els.toast.hidden = true;
    } catch (err) {
      showToast('打开失败：' + (err && err.message ? err.message : '未知错误'), 5000);
    }
  }

  async function closeReaderToShelf(save = true) {
    if (save && state.activeBook && state.activeMeta) {
      captureAnchor();
      saveProgressNow();
    }
    setTocOpen(false);
    revokeActiveUrls();
    state.activeBook = null;
    state.activeMeta = null;
    switchView('shelf');
    await loadLibraryMeta();
  }

  function renderReaderToc() {
    els.tocList.innerHTML = '';
    if (!state.activeBook) return;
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
      els.tocList.appendChild(btn);
    }
  }

  function renderReaderBookmarks() {
    const bms = (state.activeMeta && state.activeMeta.bookmarks) || [];
    els.drawerBmCount.textContent = String(bms.length);
    els.bookmarkList.innerHTML = '';
    if (!bms.length) {
      const empty = document.createElement('div');
      empty.className = 'bm-empty';
      empty.textContent = '暂无重要位置。\n点击上方按钮或顶栏「★ 标记位置」，可记录当前阅读行或选中的句子。';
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
            showToast('已删除该重要位置');
          },
        }),
      );
    }
  }

  function renderChapter(index, restore) {
    if (!state.activeBook) return;
    const chapters = state.activeBook.chapters;
    state.chapterIndex = Math.max(0, Math.min(chapters.length - 1, index));
    const ch = chapters[state.chapterIndex];
    els.content.innerHTML = ch.html;
    els.viewport.scrollTop = 0;

    els.chapterCounter.textContent = (state.chapterIndex + 1) + ' / ' + chapters.length;
    els.chapterFooterMeta.textContent = ch.title;
    els.btnPrev.disabled = state.chapterIndex <= 0;
    els.btnFooterPrev.disabled = state.chapterIndex <= 0;
    els.btnNext.disabled = state.chapterIndex >= chapters.length - 1;
    els.btnFooterNext.disabled = state.chapterIndex >= chapters.length - 1;

    Array.from(els.tocList.children).forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.chapterIndex) === state.chapterIndex);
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
      const target = els.content.querySelector('[data-block-id="' + state.anchor.id + '"]');
      if (target) restoreAnchor();
      else if (state.pendingScrollTop) els.viewport.scrollTop = Math.max(0, state.pendingScrollTop);
    } else if (state.pendingScrollTop) {
      els.viewport.scrollTop = Math.max(0, state.pendingScrollTop);
    }
    state.pendingScrollTop = 0;
    updateProgressBar();
  }

  // Intercept internal EPUB links inside chapter prose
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

  // ==================== 8. IMPORTANT POSITIONS (BOOKMARKS) ====================
  function buildCurrentSpotDraft() {
    if (!state.activeBook) return null;
    const ch = state.activeBook.chapters[state.chapterIndex];

    // If the user has highlighted text, capture that exact sentence & its block anchor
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
        (anchor && els.content.querySelector('[data-block-id="' + anchor.id + '"]')) ||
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

  function openBookmarkModal() {
    const draft = buildCurrentSpotDraft();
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
    renderReaderBookmarks();
    showToast('已标记为重要位置（书架可直接从此开始）');
  });

  // ==================== 9. RESPONSIVE REFLOW + ANCHOR LOCK + PROGRESS ====================
  let lastScrollTop = 0;
  let autoHideLockedUntil = 0;
  function setToolbarAutoHidden(hidden) {
    if (state.view !== 'reader') return;
    const isHidden = document.body.classList.contains('toolbar-auto-hidden');
    if (isHidden === hidden) return;
    captureAnchor();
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
    const target = els.content.querySelector('[data-block-id="' + state.anchor.id + '"]');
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

  let saveTimer = null;
  function commitProgress() {
    if (!state.activeBook || !state.activeMeta) return;
    const { within, overall } = computeOverallProgress();
    const ch = state.activeBook.chapters[state.chapterIndex];
    const progress = {
      chapterIndex: state.chapterIndex,
      chapterTitle: ch ? ch.title : '',
      anchor: state.anchor ? { id: state.anchor.id, ratio: state.anchor.ratio } : null,
      scrollTop: Math.round(els.viewport.scrollTop || 0),
      scrollRatio: Number(within.toFixed(4)),
      percent: Math.round(overall * 100),
      fontScale: state.fontScale,
      updatedAt: Date.now(),
    };
    state.activeMeta.progress = progress;
    state.activeMeta.updatedAt = progress.updatedAt;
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

  let scrollTimer = null;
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

  const ro = new ResizeObserver((entries) => {
    if (state.view !== 'reader') return;
    for (const entry of entries) {
      updateLayout(entry.contentRect.width);
    }
    lastScrollTop = els.viewport.scrollTop;
    autoHideLockedUntil = Math.max(autoHideLockedUntil, Date.now() + 120);
  });
  ro.observe(els.workspace);

  // ==================== 10. UI EVENT WIRING ====================
  els.fileInput.addEventListener('change', (e) => {
    handleFileList(e.target.files);
    e.target.value = '';
  });

  els.shelfSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value || '';
    renderShelf();
  });

  els.btnBackShelf.addEventListener('click', () => closeReaderToShelf(true));
  els.btnToc.addEventListener('click', () => setTocOpen(!state.tocOpen));
  els.btnTocClose.addEventListener('click', () => setTocOpen(false));
  els.tocBackdrop.addEventListener('click', () => setTocOpen(false));
  els.tabToc.addEventListener('click', () => switchDrawerTab('toc'));
  els.tabBookmarks.addEventListener('click', () => switchDrawerTab('bookmarks'));

  els.btnPrev.addEventListener('click', () => renderChapter(state.chapterIndex - 1));
  els.btnNext.addEventListener('click', () => renderChapter(state.chapterIndex + 1));
  els.btnFooterPrev.addEventListener('click', () => renderChapter(state.chapterIndex - 1));
  els.btnFooterNext.addEventListener('click', () => renderChapter(state.chapterIndex + 1));

  els.btnZoomIn.addEventListener('click', () => {
    state.fontScale = Math.min(150, state.fontScale + 10);
    els.zoomLabel.textContent = state.fontScale + '%';
    updateLayout(els.workspace.clientWidth);
    scheduleSaveProgress();
  });
  els.btnZoomOut.addEventListener('click', () => {
    state.fontScale = Math.max(75, state.fontScale - 10);
    els.zoomLabel.textContent = state.fontScale + '%';
    updateLayout(els.workspace.clientWidth);
    scheduleSaveProgress();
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
      if (state.tocOpen) return setTocOpen(false);
      return;
    }
    if (state.view !== 'reader' || !els.bmModal.hidden || !els.jumpModal.hidden) return;
    const t = e.target;
    if (
      t &&
      (t.isContentEditable ||
        t.tagName === 'TEXTAREA' ||
        t.tagName === 'SELECT' ||
        (t.tagName === 'INPUT' && t.type !== 'file'))
    ) {
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      renderChapter(state.chapterIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      renderChapter(state.chapterIndex + 1);
    }
  });

  // Global Drag & Drop EPUB import (works on both shelf & reader)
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
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.hidden = true;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      handleFileList(e.dataTransfer.files);
    }
  });

  // ==================== 11. CHROME EXTENSION BRIDGE ====================
  function base64ToUint8Array(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.channel !== EXT_CHANNEL || msg.from !== 'ext') return;

    if (msg.type === 'EXT_IMPORT_START') {
      state.transfers.set(msg.transferId, {
        fileName: msg.fileName || 'Book.epub',
        chunks: new Array(msg.totalChunks || 0),
        totalBytes: 0,
      });
      showToast('正在从插件导入 ' + (msg.fileName || 'EPUB') + ' …', 12000);
    } else if (msg.type === 'EXT_IMPORT_CHUNK') {
      const tx = state.transfers.get(msg.transferId);
      if (!tx) return;
      const bytes = base64ToUint8Array(msg.dataBase64 || '');
      tx.chunks[msg.index] = bytes;
      tx.totalBytes += bytes.byteLength;
    } else if (msg.type === 'EXT_IMPORT_END') {
      const tx = state.transfers.get(msg.transferId);
      state.transfers.delete(msg.transferId);
      if (!tx) return;
      const merged = new Uint8Array(tx.totalBytes);
      let off = 0;
      for (const c of tx.chunks) {
        if (!c) continue;
        merged.set(c, off);
        off += c.byteLength;
      }
      if (location.hash === '#ext-importing') {
        history.replaceState(null, '', location.pathname + location.search);
      }
      importEpubBuffers([{ name: tx.fileName, buffer: merged.buffer }], { autoOpenSingle: true });
    } else if (msg.type === 'EXT_IMPORT_ERROR') {
      if (location.hash === '#ext-importing') {
        history.replaceState(null, '', location.pathname + location.search);
      }
      showToast(msg.message || '插件读取本地文件失败，请直接把 .epub 拖入本页', 7500);
    }
  });

  // ==================== 12. BOOT & OFFLINE PWA SERVICE WORKER ====================
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  loadLibraryMeta().then(() => {
    window.postMessage({ channel: EXT_CHANNEL, from: 'page', type: 'PAGE_READY' }, '*');
    if (location.hash === '#ext-importing') {
      showToast('正在从插件接收 EPUB 文件…', 8000);
    }
  });
})();
