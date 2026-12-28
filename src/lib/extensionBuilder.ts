import JSZip from 'jszip';

export interface ExtensionBundleFiles {
  'manifest.json': string;
  'background.js': string;
  'viewer.html': string;
  'viewer.css': string;
  'viewer.js': string;
  'README.txt': string;
}

/**
 * Generates the source files for a minimal, zero-dependency Chrome Manifest V3 extension
 * dedicated strictly to opening EPUBs in Chrome with:
 * - Native DOM rendering (full compatibility with Chrome Ask Gemini text selection & screenshot)
 * - Live prefers-color-scheme: dark detection + dark mode default
 * - ResizeObserver fluid responsive reflow with reading-paragraph anchor lock
 */
export function generateChromeExtensionFiles(): ExtensionBundleFiles {
  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'InkLeaf EPUB 深色阅读器',
      version: '0.1.0',
      description:
        '在 Chrome 中以深色模式直接打开本地 EPUB，原生 DOM 自由划词，适配右侧 Ask Gemini 侧栏自适应缩放换行。',
      permissions: ['tabs', 'storage'],
      host_permissions: [
        'file:///*.epub',
        'file:///*.EPUB',
        'http://*/*.epub',
        'https://*/*.epub',
      ],
      background: {
        service_worker: 'background.js',
      },
      action: {
        default_title: '打开 InkLeaf EPUB 阅读器',
      },
    },
    null,
    2,
  );

  const backgroundJs = `// InkLeaf Minimal EPUB Extension (MV3)
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const targetUrl = changeInfo.url || tab.url;
  if (!targetUrl) return;
  const viewerPrefix = chrome.runtime.getURL('viewer.html');
  if (targetUrl.startsWith(viewerPrefix)) return;

  const isEpub = /^(file|https?):\\/\\/.*\\.epub(?:[?#].*)?$/i.test(targetUrl);
  if (isEpub) {
    const redirectUrl = viewerPrefix + '?src=' + encodeURIComponent(targetUrl);
    chrome.tabs.update(tabId, { url: redirectUrl });
  }
});
`;

  const viewerHtml = `<!doctype html>
<html lang="zh-CN" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>InkLeaf · Chrome EPUB 深色阅读器</title>
    <link rel="stylesheet" href="viewer.css" />
  </head>
  <body>
    <header class="toolbar" id="toolbar">
      <div class="tb-left">
        <button id="btn-toc" class="icon-btn" title="目录" aria-label="切换目录">☰</button>
        <span id="book-title" class="book-title">InkLeaf EPUB 阅读器</span>
      </div>
      <div class="tb-center">
        <button id="btn-prev" class="icon-btn" title="上一章" aria-label="上一章">‹</button>
        <span id="chapter-counter" class="counter">0 / 0</span>
        <button id="btn-next" class="icon-btn" title="下一章" aria-label="下一章">›</button>
        <span class="sep"></span>
        <button id="btn-zoom-out" class="icon-btn" title="缩小字号" aria-label="缩小字号">−</button>
        <span id="zoom-label" class="counter">100%</span>
        <button id="btn-zoom-in" class="icon-btn" title="放大字号" aria-label="放大字号">+</button>
      </div>
      <div class="tb-right">
        <button id="btn-theme" class="text-btn" title="切换深色/跟随系统/浅色">深色</button>
        <label class="primary-btn" for="file-input">打开 EPUB</label>
        <input id="file-input" type="file" accept=".epub,application/epub+zip" hidden />
      </div>
    </header>

    <div class="workspace" id="workspace">
      <aside class="toc-drawer" id="toc-drawer" aria-label="电子书目录">
        <div class="toc-head">
          <span>目录</span>
          <button id="btn-toc-close" class="icon-btn" aria-label="关闭目录">✕</button>
        </div>
        <nav id="toc-list" class="toc-list"></nav>
      </aside>
      <div id="toc-backdrop" class="toc-backdrop" hidden></div>

      <main class="reader-viewport" id="reader-viewport">
        <div id="empty-state" class="empty-state">
          <h1>拖入或打开本地 EPUB 文件</h1>
          <p>原生 DOM 渲染，可直接配合 Chrome 右侧 Ask Gemini 划词提问与截图问答。</p>
          <p id="status-msg" class="status-msg"></p>
          <label class="primary-btn large" for="file-input">选择 .epub 文件</label>
        </div>
        <article id="epub-sheet" class="epub-sheet" hidden>
          <div id="epub-content" class="epub-prose"></div>
          <footer class="chapter-footer">
            <button id="btn-footer-prev" class="text-btn">← 上一章</button>
            <button id="btn-footer-next" class="text-btn">下一章 →</button>
          </footer>
        </article>
      </main>
    </div>

    <div id="drop-overlay" class="drop-overlay" hidden>
      <div class="drop-box">松开鼠标以打开 EPUB</div>
    </div>

    <script src="viewer.js"></script>
  </body>
</html>
`;

  const viewerCss = `:root {
  --bg-chrome: #f4f4f6;
  --bg-toolbar: #ffffff;
  --bg-sheet: #ffffff;
  --bg-subtle: #f4f4f6;
  --border: rgba(24, 24, 27, 0.12);
  --text-main: #18181b;
  --text-muted: #52525b;
  --accent: #0284c7;
  --reader-font-size: 17.5px;
  --reader-line-height: 1.84;
  --reader-h1-scale: 1.85;
  --reader-h2-scale: 1.35;
  --sheet-max-width: 840px;
  --sheet-pad-x: 48px;
}

html.dark {
  --bg-chrome: #18191c;
  --bg-toolbar: #202124;
  --bg-sheet: #0c0c0e;
  --bg-subtle: #16171b;
  --border: rgba(255, 255, 255, 0.1);
  --text-main: #e4e4e7;
  --text-muted: #9ca3af;
  --accent: #7dd3fc;
  color-scheme: dark;
}

* { box-sizing: border-box; }
html, body {
  margin: 0;
  height: 100%;
  background: var(--bg-chrome);
  color: var(--text-main);
  font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  overflow: hidden;
}

.toolbar {
  height: 48px;
  padding: 0 12px;
  background: var(--bg-toolbar);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tb-left, .tb-center, .tb-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.book-title {
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 240px;
}
.counter {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  min-width: 44px;
  text-align: center;
  white-space: nowrap;
}
.sep {
  width: 1px;
  height: 16px;
  background: var(--border);
  margin: 0 4px;
}
.icon-btn, .text-btn, .primary-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-main);
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  padding: 7px 9px;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.icon-btn:hover, .text-btn:hover {
  background: rgba(128, 128, 128, 0.16);
}
.primary-btn {
  background: #2b2d32;
  color: #f4f4f5;
  border-color: var(--border);
  padding: 7px 12px;
  font-weight: 500;
}
.primary-btn:hover { background: #383b42; }
.primary-btn.large { padding: 10px 18px; font-size: 14px; }

.workspace {
  position: relative;
  display: flex;
  height: calc(100vh - 48px);
  width: 100%;
}

.toc-drawer {
  width: 272px;
  flex-shrink: 0;
  background: var(--bg-toolbar);
  border-right: 1px solid var(--border);
  display: none;
  flex-direction: column;
  height: 100%;
  z-index: 30;
}
.toc-drawer.open { display: flex; }
.workspace.overlay-toc .toc-drawer {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}
.toc-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 20;
}
.toc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
  font-weight: 600;
}
.toc-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}
.toc-item {
  display: block;
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
  line-height: 1.4;
}
.toc-item:hover { background: rgba(128, 128, 128, 0.14); color: var(--text-main); }
.toc-item.active { background: rgba(125, 211, 252, 0.14); color: var(--text-main); font-weight: 600; }

.reader-viewport {
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 20px 12px 64px;
}
.workspace.compact .reader-viewport { padding: 0 0 48px; }

.epub-sheet {
  width: 100%;
  max-width: var(--sheet-max-width);
  margin: 0 auto;
  background: var(--bg-sheet);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 40px var(--sheet-pad-x) 48px;
  min-height: calc(100vh - 110px);
}
.workspace.compact .epub-sheet {
  border-radius: 0;
  border-left: 0;
  border-right: 0;
  padding: 24px var(--sheet-pad-x) 40px;
}

.epub-prose {
  font-size: var(--reader-font-size);
  line-height: var(--reader-line-height);
  overflow-wrap: break-word;
  line-break: strict;
  user-select: text;
}
.epub-prose h1 {
  font-size: calc(var(--reader-font-size) * var(--reader-h1-scale));
  line-height: 1.35;
  margin: 0 0 0.85em;
  padding-bottom: 0.55em;
  border-bottom: 1px solid var(--border);
  text-wrap: balance;
}
.epub-prose h2 {
  font-size: calc(var(--reader-font-size) * var(--reader-h2-scale));
  line-height: 1.38;
  margin: 1.8em 0 0.7em;
}
.epub-prose p { margin: 0 0 1.25em; }
.epub-prose blockquote {
  margin: 1.4em 0;
  padding: 0.9em 1.2em;
  border-radius: 6px;
  background: var(--bg-subtle);
  border: 1px solid var(--border);
  color: var(--text-muted);
}
.epub-prose img, .epub-prose svg {
  display: block;
  max-width: 100%;
  height: auto;
  max-height: 75vh;
  margin: 1.5em auto;
  border-radius: 6px;
}
.epub-prose pre {
  background: var(--bg-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 14px;
  overflow-x: auto;
  font-size: 0.86em;
}
.epub-prose table {
  display: block;
  width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  margin: 1.4em 0;
}
.epub-prose th, .epub-prose td {
  padding: 8px 10px;
  border: 1px solid var(--border);
  text-align: left;
}
.epub-prose a { color: var(--accent); }

.chapter-footer {
  display: flex;
  justify-content: space-between;
  margin-top: 40px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
}

.empty-state {
  max-width: 520px;
  margin: 14vh auto 0;
  text-align: center;
  padding: 32px 24px;
  background: var(--bg-sheet);
  border: 1px solid var(--border);
  border-radius: 10px;
}
.empty-state h1 { font-size: 20px; margin: 0 0 10px; }
.empty-state p { color: var(--text-muted); font-size: 14px; line-height: 1.65; margin: 0 0 16px; }
.status-msg { color: #f59e0b !important; min-height: 20px; }

.drop-overlay {
  position: fixed;
  inset: 0;
  background: rgba(12, 12, 14, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.drop-box {
  padding: 28px 42px;
  border: 1px dashed var(--accent);
  border-radius: 10px;
  font-size: 16px;
  background: var(--bg-toolbar);
}

@media (max-width: 680px) {
  .book-title { max-width: 110px; }
  .sep { display: none; }
}
`;

  const viewerJs = `// InkLeaf Standalone Chrome Extension EPUB Viewer (Zero External Dependencies)
(() => {
  const state = {
    book: null,
    chapterIndex: 0,
    fontScale: 100,
    themeMode: localStorage.getItem('inkleaf-ext-theme') || 'dark',
    tocOpen: false,
    objectUrls: [],
    anchor: null,
  };

  const els = {
    workspace: document.getElementById('workspace'),
    viewport: document.getElementById('reader-viewport'),
    sheet: document.getElementById('epub-sheet'),
    content: document.getElementById('epub-content'),
    empty: document.getElementById('empty-state'),
    statusMsg: document.getElementById('status-msg'),
    title: document.getElementById('book-title'),
    counter: document.getElementById('chapter-counter'),
    zoomLabel: document.getElementById('zoom-label'),
    tocDrawer: document.getElementById('toc-drawer'),
    tocList: document.getElementById('toc-list'),
    tocBackdrop: document.getElementById('toc-backdrop'),
    btnTheme: document.getElementById('btn-theme'),
    fileInput: document.getElementById('file-input'),
    dropOverlay: document.getElementById('drop-overlay'),
  };

  // --- 1. Live System Dark Mode Detection ---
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
    els.btnTheme.textContent = labelMap[state.themeMode] || '深色';
  }
  darkMedia.addEventListener('change', applyTheme);
  applyTheme();

  els.btnTheme.addEventListener('click', () => {
    const order = ['dark', 'system', 'light'];
    state.themeMode = order[(order.indexOf(state.themeMode) + 1) % order.length];
    localStorage.setItem('inkleaf-ext-theme', state.themeMode);
    applyTheme();
  });

  // --- 2. Pure-JS ZIP Reader via DecompressionStream('deflate-raw') ---
  function parseZip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const minOff = Math.max(0, bytes.byteLength - 65557);
    for (let i = bytes.byteLength - 22; i >= minOff; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd === -1) throw new Error('无效的 EPUB/ZIP 文件');
    const count = view.getUint16(eocd + 10, true);
    let pos = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');
    const entries = new Map();
    for (let i = 0; i < count; i++) {
      const method = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const lfhOffset = view.getUint32(pos + 42, true);
      const name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      entries.set(name.toLowerCase(), { name, method, compSize, lfhOffset });
      pos += 46 + nameLen + extraLen + commentLen;
    }
    async function readEntry(path) {
      const entry = entries.get(path.replace(/^\\/+/, '').toLowerCase());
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
        for (const c of chunks) { out.set(c, off); off += c.byteLength; }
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
    try { decoded = decodeURIComponent(clean); } catch {}
    if (decoded.startsWith('/')) return decoded.replace(/^\\/+/, '');
    const parts = base.split('/');
    parts.pop();
    for (const p of decoded.split('/')) {
      if (!p || p === '.') continue;
      if (p === '..') parts.pop();
      else parts.push(p);
    }
    return parts.join('/');
  }

  function sanitizeHtml(raw, chapterIdx, assetMap, basePath) {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((n) => n.remove());
    let blockId = 0;
    const blockTags = new Set(['H1','H2','H3','H4','H5','H6','P','BLOCKQUOTE','PRE','UL','OL','FIGURE','TABLE']);
    doc.body.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'bgcolor' || name === 'text') {
          el.removeAttribute(attr.name);
        } else if (name === 'style') {
          el.removeAttribute('style');
        } else if ((name === 'href' || name === 'src') && /^\\s*javascript:/i.test(attr.value)) {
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
      if (blockTags.has(el.tagName)) {
        el.setAttribute('data-block-id', 'ch' + chapterIdx + '-b' + blockId++);
      }
    });
    const heading = doc.body.querySelector('h1,h2,h3')?.textContent?.trim() || '';
    return { html: doc.body.innerHTML, heading };
  }

  async function openEpubBuffer(buffer, fallbackName) {
    state.objectUrls.forEach((u) => URL.revokeObjectURL(u));
    state.objectUrls = [];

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
        if (k.endsWith('.opf')) { opfPath = v.name; break; }
      }
    }
    if (!opfPath) throw new Error('未找到 EPUB 清单文件');

    const opfBytes = await zip.readEntry(opfPath);
    const opfDoc = new DOMParser().parseFromString(dec.decode(opfBytes), 'application/xml');
    const title = opfDoc.querySelector('title')?.textContent?.trim() || fallbackName;

    const manifest = new Map();
    const assetMap = new Map();
    for (const item of opfDoc.querySelectorAll('manifest > item')) {
      const id = item.getAttribute('id');
      const href = item.getAttribute('href');
      const mt = item.getAttribute('media-type') || '';
      if (id && href) manifest.set(id, { id, href, mt });
      if (mt.startsWith('image/') && href) {
        const full = resolvePath(opfPath, href);
        const imgBytes = await zip.readEntry(full);
        if (imgBytes) {
          const url = URL.createObjectURL(new Blob([imgBytes], { type: mt }));
          state.objectUrls.push(url);
          assetMap.set(full.toLowerCase(), url);
        }
      }
    }

    const spineRefs = Array.from(opfDoc.querySelectorAll('spine > itemref'))
      .filter((r) => r.getAttribute('linear') !== 'no')
      .map((r) => manifest.get(r.getAttribute('idref')))
      .filter(Boolean);

    const chapters = [];
    for (const item of spineRefs) {
      const full = resolvePath(opfPath, item.href);
      const rawBytes = await zip.readEntry(full);
      if (!rawBytes) continue;
      const { html, heading } = sanitizeHtml(dec.decode(rawBytes), chapters.length, assetMap, full);
      if (!html.trim()) continue;
      chapters.push({
        title: heading || '第 ' + (chapters.length + 1) + ' 节',
        html,
      });
    }
    if (!chapters.length) throw new Error('未能提取到可读章节（可能存在 DRM 加密）');

    state.book = { title, chapters };
    state.chapterIndex = 0;
    els.title.textContent = title;
    document.title = title + ' · InkLeaf';
    renderToc();
    renderChapter(0);
  }

  function renderToc() {
    els.tocList.innerHTML = '';
    if (!state.book) return;
    state.book.chapters.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.className = 'toc-item' + (idx === state.chapterIndex ? ' active' : '');
      btn.textContent = ch.title;
      btn.addEventListener('click', () => {
        renderChapter(idx);
        if (els.workspace.classList.contains('overlay-toc')) setTocOpen(false);
      });
      els.tocList.appendChild(btn);
    });
  }

  function renderChapter(index) {
    if (!state.book) return;
    state.chapterIndex = Math.max(0, Math.min(state.book.chapters.length - 1, index));
    els.empty.hidden = true;
    els.sheet.hidden = false;
    els.content.innerHTML = state.book.chapters[state.chapterIndex].html;
    els.viewport.scrollTop = 0;
    els.counter.textContent = (state.chapterIndex + 1) + ' / ' + state.book.chapters.length;
    Array.from(els.tocList.children).forEach((el, idx) => {
      el.classList.toggle('active', idx === state.chapterIndex);
    });
    captureAnchor();
  }

  // --- 3. Fluid Responsive Reflow + Scroll Anchor Preservation ---
  function captureAnchor() {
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
    if (!state.anchor) return;
    const target = els.content.querySelector('[data-block-id="' + state.anchor.id + '"]');
    if (!target) return;
    const vpRect = els.viewport.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const blockTop = r.top - vpRect.top + els.viewport.scrollTop;
    const targetScroll = blockTop + r.height * state.anchor.ratio - 36;
    els.viewport.scrollTop = Math.max(0, Math.round(targetScroll));
  }

  function updateLayout(width) {
    const w = Math.max(280, Math.round(width));
    const scale = state.fontScale / 100;
    const isWide = w >= 1020;
    const isCompact = w < 620;
    const baseFont = (isWide ? 17.5 : isCompact ? 15.5 : 16.5) * scale;
    const padX = isWide ? Math.min(64, Math.round(w * 0.055)) : isCompact ? 18 : Math.max(24, Math.round(w * 0.048));
    const maxW = isWide ? 860 : isCompact ? w : Math.min(760, w - 24);

    document.documentElement.style.setProperty('--reader-font-size', baseFont.toFixed(2) + 'px');
    document.documentElement.style.setProperty('--reader-line-height', isWide ? '1.84' : isCompact ? '1.7' : '1.78');
    document.documentElement.style.setProperty('--reader-h1-scale', isWide ? '1.88' : isCompact ? '1.42' : '1.65');
    document.documentElement.style.setProperty('--sheet-max-width', maxW + 'px');
    document.documentElement.style.setProperty('--sheet-pad-x', padX + 'px');

    const overlayToc = w < 1080;
    els.workspace.classList.toggle('overlay-toc', overlayToc);
    els.workspace.classList.toggle('compact', isCompact);
    els.tocBackdrop.hidden = !(state.tocOpen && overlayToc);
    restoreAnchor();
  }

  let scrollTimer = null;
  els.viewport.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(captureAnchor, 80);
  }, { passive: true });

  const ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      updateLayout(entry.contentRect.width);
    }
  });
  ro.observe(els.workspace);

  function setTocOpen(open) {
    state.tocOpen = open;
    els.tocDrawer.classList.toggle('open', open);
    els.tocBackdrop.hidden = !(open && els.workspace.classList.contains('overlay-toc'));
  }

  document.getElementById('btn-toc').addEventListener('click', () => setTocOpen(!state.tocOpen));
  document.getElementById('btn-toc-close').addEventListener('click', () => setTocOpen(false));
  els.tocBackdrop.addEventListener('click', () => setTocOpen(false));
  document.getElementById('btn-prev').addEventListener('click', () => renderChapter(state.chapterIndex - 1));
  document.getElementById('btn-next').addEventListener('click', () => renderChapter(state.chapterIndex + 1));
  document.getElementById('btn-footer-prev').addEventListener('click', () => renderChapter(state.chapterIndex - 1));
  document.getElementById('btn-footer-next').addEventListener('click', () => renderChapter(state.chapterIndex + 1));

  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    state.fontScale = Math.min(150, state.fontScale + 10);
    els.zoomLabel.textContent = state.fontScale + '%';
    updateLayout(els.workspace.clientWidth);
  });
  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    state.fontScale = Math.max(75, state.fontScale - 10);
    els.zoomLabel.textContent = state.fontScale + '%';
    updateLayout(els.workspace.clientWidth);
  });

  async function handleFile(file) {
    if (!file) return;
    try {
      els.statusMsg.textContent = '正在解析 ' + file.name + ' ...';
      const buf = await file.arrayBuffer();
      await openEpubBuffer(buf, file.name);
      els.statusMsg.textContent = '';
    } catch (err) {
      els.statusMsg.textContent = err.message || '打开 EPUB 失败';
    }
  }

  els.fileInput.addEventListener('change', (e) => handleFile(e.target.files?.[0]));
  window.addEventListener('dragover', (e) => { e.preventDefault(); els.dropOverlay.hidden = false; });
  window.addEventListener('dragleave', (e) => { if (e.relatedTarget === null) els.dropOverlay.hidden = true; });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropOverlay.hidden = true;
    handleFile(e.dataTransfer?.files?.[0]);
  });

  // Auto-open ?src=file:///...epub when redirected by background.js
  const srcParam = new URLSearchParams(location.search).get('src');
  if (srcParam) {
    els.statusMsg.textContent = '正在加载本地 EPUB ...';
    fetch(srcParam)
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then((buf) => openEpubBuffer(buf, decodeURIComponent(srcParam.split('/').pop() || 'Book.epub')))
      .catch(() => {
        els.statusMsg.textContent =
          '浏览器拦截了 file:// 读取：请前往 chrome://extensions/ 为本扩展开启「允许访问文件网址」，或直接将 EPUB 文件拖入本页。';
      });
  }
})();
`;

  const readmeTxt = `InkLeaf EPUB 深色阅读器（Chrome 最小试玩插件）
================================================

核心特性：
1. 专注 EPUB 打开与阅读，纯本地零上传、零外部依赖。
2. 原生主文档 DOM 渲染（无 iframe 沙箱），完美兼容 Chrome 右侧 Ask Gemini 划词带入上下文与 Select from screen 截图提问。
3. 默认深色模式，实时检测浏览器/系统 prefers-color-scheme: dark，并自动净化 EPUB 中冲突的白底/黑字内联样式。
4. 通过 ResizeObserver 实时感知右侧 Ask Gemini 侧栏挤压，自动缩放字号与边距、收起目录抽屉，并锁定当前阅读段落不跳行。

安装步骤（30 秒）：
1. 解压本压缩包到任意固定目录（例如 D:\\ChromeExtensions\\inkleaf-epub）。
2. 在 Chrome 地址栏打开：chrome://extensions/
3. 打开右上角「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择刚才解压出来的目录。
5. 点击本扩展卡片的「详情」，向下滚动并开启「允许访问文件网址」。
6. 完成后，直接把本地 .epub 文件拖进 Chrome 标签页，或点击右上角插件图标即可阅读！
`;

  return {
    'manifest.json': manifestJson,
    'background.js': backgroundJs,
    'viewer.html': viewerHtml,
    'viewer.css': viewerCss,
    'viewer.js': viewerJs,
    'README.txt': readmeTxt,
  };
}

export async function buildChromeExtensionZipBlob(): Promise<Blob> {
  const zip = new JSZip();
  const files = generateChromeExtensionFiles();
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
