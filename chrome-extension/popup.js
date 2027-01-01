// InkLeaf Reader Extension Popup — Mini Bookshelf, Search & Saved Spots Quick-Jump
(function () {
  const uiLang =
    typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getUILanguage
      ? chrome.i18n.getUILanguage()
      : navigator.language || 'en';
  const isZh = /^zh/i.test(uiLang);

  const COPY = isZh
    ? {
        title: '墨叶阅读',
        openShelf: '打开书架',
        searchPlaceholder: '搜索书名、作者或高亮笔记…',
        tabBooks: '最近书架',
        tabNotes: '笔记与位置',
        emptyTitle: '你的纯本地 EPUB 书架',
        emptyDesc:
          '在 Chrome 标签页中打开墨叶阅读，拖入 .epub 文件或整个文件夹即可开始阅读。正文为原生 DOM，完美配合右侧 Ask Gemini 划词与截图问答。',
        emptyBtn: '打开墨叶书架',
        noMatch: '没有匹配的书籍或笔记',
        unread: '尚未开始阅读',
        tip: '提示：打开书籍后即可拉出 Chrome 右侧 Ask Gemini 侧栏共读',
      }
    : {
        title: 'InkLeaf Reader',
        openShelf: 'Open Shelf',
        searchPlaceholder: 'Search books, authors, or notes…',
        tabBooks: 'Books',
        tabNotes: 'Notes & Spots',
        emptyTitle: 'Your Local EPUB Bookshelf',
        emptyDesc:
          'Open InkLeaf Reader in Chrome and drop .epub files or folders. Native DOM rendering works cleanly alongside Chrome Ask Gemini for text & screenshot Q&A.',
        emptyBtn: 'Open InkLeaf Bookshelf',
        noMatch: 'No matching books or notes',
        unread: 'Not started yet',
        tip: 'Tip: Open Chrome Ask Gemini side panel alongside your reader tab',
      };

  const els = {
    title: document.getElementById('pop-title'),
    count: document.getElementById('pop-count'),
    btnOpenShelf: document.getElementById('btn-open-shelf'),
    searchWrap: document.getElementById('pop-search-wrap'),
    search: document.getElementById('pop-search'),
    tabBooks: document.getElementById('tab-books'),
    tabNotes: document.getElementById('tab-notes'),
    tabNotesLabel: document.getElementById('tab-notes-label'),
    notesBadge: document.getElementById('notes-badge'),
    empty: document.getElementById('pop-empty'),
    emptyTitle: document.getElementById('pop-empty-title'),
    emptyDesc: document.getElementById('pop-empty-desc'),
    btnEmptyOpen: document.getElementById('btn-empty-open'),
    booksList: document.getElementById('books-list'),
    notesList: document.getElementById('notes-list'),
    noMatch: document.getElementById('pop-no-match'),
    tip: document.getElementById('pop-tip'),
  };

  els.title.textContent = COPY.title;
  els.btnOpenShelf.textContent = COPY.openShelf;
  els.search.placeholder = COPY.searchPlaceholder;
  els.tabBooks.textContent = COPY.tabBooks;
  els.tabNotesLabel.textContent = COPY.tabNotes;
  els.emptyTitle.textContent = COPY.emptyTitle;
  els.emptyDesc.textContent = COPY.emptyDesc;
  els.btnEmptyOpen.textContent = COPY.emptyBtn;
  els.noMatch.textContent = COPY.noMatch;
  els.tip.textContent = COPY.tip;

  let activeTab = 'books';
  let query = '';
  let books = [];
  let notes = [];

  function openReader(hash = '') {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({ type: 'OPEN_READER', hash }, () => {
        window.close();
      });
    }
  }

  function render() {
    if (!books.length) {
      els.count.hidden = true;
      els.searchWrap.hidden = true;
      els.empty.hidden = false;
      els.booksList.hidden = true;
      els.notesList.hidden = true;
      els.noMatch.hidden = true;
      return;
    }

    els.empty.hidden = true;
    els.searchWrap.hidden = false;
    els.count.hidden = false;
    els.count.textContent = String(books.length);
    els.notesBadge.textContent = String(notes.length);

    const q = query.trim().toLowerCase();
    const isBooks = activeTab === 'books';
    els.tabBooks.classList.toggle('active', isBooks);
    els.tabBooks.setAttribute('aria-selected', String(isBooks));
    els.tabNotes.classList.toggle('active', !isBooks);
    els.tabNotes.setAttribute('aria-selected', String(!isBooks));

    if (isBooks) {
      els.notesList.hidden = true;
      els.booksList.innerHTML = '';
      const filtered = books.filter(
        (b) =>
          !q ||
          (b.title || '').toLowerCase().includes(q) ||
          (b.author || '').toLowerCase().includes(q) ||
          (b.folder || '').toLowerCase().includes(q),
      );
      els.booksList.hidden = filtered.length === 0;
      els.noMatch.hidden = filtered.length > 0;
      for (const b of filtered.slice(0, 20)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'book-row';

        const tEl = document.createElement('div');
        tEl.className = 'book-row-title';
        tEl.textContent = b.title;

        const subEl = document.createElement('div');
        subEl.className = 'book-row-sub';
        subEl.textContent = b.chapterTitle
          ? b.chapterTitle
          : b.author || COPY.unread;

        const pRow = document.createElement('div');
        pRow.className = 'prog-row';
        const track = document.createElement('div');
        track.className = 'prog-track';
        const fill = document.createElement('div');
        fill.className = 'prog-fill';
        const pct = Math.max(0, Math.min(100, Math.round(b.percent || 0)));
        fill.style.width = pct + '%';
        track.appendChild(fill);
        const pctEl = document.createElement('span');
        pctEl.className = 'prog-pct';
        pctEl.textContent = pct + '%';
        pRow.appendChild(track);
        pRow.appendChild(pctEl);

        btn.appendChild(tEl);
        btn.appendChild(subEl);
        btn.appendChild(pRow);
        btn.addEventListener('click', () => {
          openReader('#book=' + encodeURIComponent(b.key));
        });
        els.booksList.appendChild(btn);
      }
    } else {
      els.booksList.hidden = true;
      els.notesList.innerHTML = '';
      const filtered = notes.filter(
        (n) =>
          !q ||
          (n.quote || '').toLowerCase().includes(q) ||
          (n.note || '').toLowerCase().includes(q) ||
          (n.bookTitle || '').toLowerCase().includes(q),
      );
      els.notesList.hidden = filtered.length === 0;
      els.noMatch.hidden = filtered.length > 0;
      for (const n of filtered.slice(0, 25)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'note-row';

        const head = document.createElement('div');
        head.className = 'note-row-head';
        if (n.color) {
          const dot = document.createElement('span');
          dot.className = 'dot dot-' + n.color;
          head.appendChild(dot);
        }
        const label = document.createElement('span');
        label.textContent = n.note || n.chapterTitle || n.bookTitle;
        head.appendChild(label);

        const qEl = document.createElement('div');
        qEl.className = 'note-row-quote';
        qEl.textContent = n.quote || n.chapterTitle;

        const mEl = document.createElement('div');
        mEl.className = 'note-row-meta';
        mEl.textContent = n.bookTitle + (n.chapterTitle ? ' · ' + n.chapterTitle : '');

        btn.appendChild(head);
        btn.appendChild(qEl);
        btn.appendChild(mEl);
        btn.addEventListener('click', () => {
          openReader(
            '#book=' +
              encodeURIComponent(n.bookKey) +
              '&ch=' +
              encodeURIComponent(String(n.chapterIndex || 0)) +
              '&bm=' +
              encodeURIComponent(n.id || ''),
          );
        });
        els.notesList.appendChild(btn);
      }
    }
  }

  els.btnOpenShelf.addEventListener('click', () => openReader(''));
  els.btnEmptyOpen.addEventListener('click', () => openReader(''));
  els.tabBooks.addEventListener('click', () => {
    activeTab = 'books';
    render();
  });
  els.tabNotes.addEventListener('click', () => {
    activeTab = 'notes';
    render();
  });
  els.search.addEventListener('input', (e) => {
    query = e.target.value || '';
    render();
  });

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['inkleafSnapshot'], (res) => {
      const snap = res && res.inkleafSnapshot;
      if (snap && Array.isArray(snap.books)) {
        books = snap.books;
        notes = [];
        for (const b of books) {
          for (const bm of b.bookmarks || []) {
            notes.push({
              ...bm,
              bookKey: b.key,
              bookTitle: b.title,
            });
          }
        }
        notes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      }
      render();
    });
  } else {
    render();
  }
})();
