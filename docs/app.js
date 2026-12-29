// InkLeaf Reader (墨叶阅读) — Local-First Bilingual (ZH / EN) EPUB Bookshelf & Dark Reader
// Low-memory streaming Blob architecture + native top-level DOM for Chrome Ask Gemini.
(() => {
  'use strict';

  const DB_NAME = 'inkleaf-library-v2';
  const DB_VERSION = 2;
  const META_STORE = 'meta';
  const TOC_STORE = 'toc';
  const FILES_STORE = 'files';
  const THEME_KEY = 'inkleaf-theme';
  const LANG_KEY = 'inkleaf-lang';
  const LOCAL_PROGRESS_PREFIX = 'inkleaf-prog:';
  const EXT_CHANNEL = 'inkleaf-ext';
  const SHELF_BATCH_SIZE = 36;
  const COVER_MAX_WIDTH = 160;
  const LOCAL_LICENSE_KEY = 'inkleaf-pro-license-v1';

  // ==================== PRO & GUMROAD BILLING CONFIG ====================
  // Fill in gumroadProductId & gumroadCheckoutUrl once your Gumroad product is created
  // (enable "Generate a unique license key per sale" in Gumroad settings).
  // While gumroadProductId is empty, all Pro features stay unlocked.
  const PRO_CONFIG = Object.assign(
    {
      priceLabel: '$4.99',
      freeMaxBooks: 2,
      freeMaxBookmarks: 3,
      gumroadProductId: '',
      gumroadCheckoutUrl: '',
    },
    window.__INKLEAF_PRO_CONFIG__ || {},
  );

  // ==================== BILINGUAL I18N DICTIONARY (ZH / EN) ====================
  const I18N = {
    zh: {
      brandName: '墨叶阅读',
      docTitleEmpty: '墨叶阅读 · EPUB 书架',
      docTitleShelf: '墨叶阅读 · 我的书架 ({count})',
      docTitleReader: '{title} · 墨叶阅读',
      countBooks: '{count} 本书',
      countBookSingle: '1 本书',
      searchPlaceholder: '搜索书名或作者…',
      themeDark: '深色',
      themeLight: '浅色',
      themeSysDark: '系统(深)',
      themeSysLight: '系统(浅)',
      themeTitle: '切换深色 / 跟随系统 / 浅色',
      langToggleTitle: 'Switch to English',
      btnFolderImport: '导入文件夹',
      btnFolderTitle: '扫描整个文件夹（含子目录）批量挑选导入 EPUB',
      btnFileImport: '+ 导入文件',
      recentEyebrow: '最近阅读',
      btnContinue: '继续阅读',
      btnStart: '开始阅读',
      btnJump: '选章节 / 重要位置',
      emptyTitle: '导入你的 EPUB 书库',
      emptyDesc:
        '支持直接导入整个书库文件夹，或拖入任意 .epub 文件 / 文件夹。正文以原生网页 DOM 渲染，打开 Chrome 右侧 Gemini 即可直接划词提问或截图框选，无需启动本地服务。',
      emptyFolderBtn: '导入整个文件夹',
      emptyFileBtn: '选择 .epub 文件',
      emptyNote:
        '流式按需解析，一次导入上百本也能保持低内存占用；所有数据均保留在浏览器本地，绝不上传。',
      sectionAllBooks: '全部书籍 ({count})',
      sectionSearchResult: '搜索结果 ({shown}/{total})',
      sectionHint: '支持直接拖入 .epub 文件或整个文件夹',
      btnLoadMore: '显示更多书籍（剩余 {n} 本）',
      shelfNoMatch: '没有找到匹配的书籍',
      cardContinue: '继续读',
      cardStart: '开始读',
      cardJump: '章节/位置',
      cardDelete: '删除',
      cardDeleteTitle: '从书架删除',
      cardLocalEpub: '本地 EPUB',
      spotNotStarted: '尚未开始 · 共 {total} 章',
      spotChapter: '第 {ch}/{total} 章 · {title}',
      recentBookmarksMeta: '{n} 处重要位置',
      timeUnread: '未阅读',
      timeJustNow: '刚刚',
      timeMinAgo: '{n} 分钟前',
      timeHourAgo: '{n} 小时前',
      btnBackShelf: '← 书架',
      btnBackShelfTitle: '保存进度并返回书架',
      btnTocTitle: '目录与重要位置',
      btnPrevTitle: '上一章 (←)',
      btnNextTitle: '下一章 (→)',
      btnZoomOutTitle: '缩小字号',
      btnZoomInTitle: '放大字号',
      btnAddBookmark: '★ 标记位置',
      btnAddBookmarkTitle: '把当前位置或划选句标为重要位置（方便下次直接跳到这里）',
      tabToc: '目录',
      tabBookmarks: '重要位置',
      btnDrawerAddBm: '+ 标记当前位置为重要位置',
      btnFooterPrev: '← 上一章',
      btnFooterNext: '下一章 →',
      bmEmptyDrawer:
        '暂无重要位置。\n点击上方按钮或顶栏「★ 标记位置」，可记录当前阅读行或选中的句子。',
      bmEmptyModal:
        '这本书还没有标记「重要位置」。阅读时点右上角「★ 标记位置」即可收藏任意段落或划选句。',
      bmModalTitle: '标记为重要位置',
      bmPreviewLabel: '位置摘录',
      bmNoteLabel: '备注（可选，方便在书架快速识别）',
      bmNotePlaceholder: '例如：核心论点、第二部分开头、重点概念…',
      btnCancel: '取消',
      btnSaveSpot: '保存位置',
      jumpTabChapters: '目录章节',
      jumpResume: '从上次进度继续',
      jumpFromStart: '从头开始阅读',
      jumpLoadingToc: '正在读取目录…',
      jumpProgressSub: '{spot} · 进度 {pct}%',
      batchTitle: '从「{source}」批量导入 EPUB',
      batchSub: '共扫描到 {total} 本（{size}）',
      batchSubWithDup: '共扫描到 {total} 本（{size}） · 其中 {dup} 本已在书架',
      batchFilterPlaceholder: '筛选文件名或子目录…',
      batchSelectNew: '全选新书',
      batchSelectNone: '全不选',
      batchTagExists: '已在书架',
      batchNoMatch: '没有匹配的 .epub 文件',
      batchSummary: '已选 {sel} / {total} 本（{size}）',
      batchStartBtn: '一键导入 {n} 本',
      batchStartEmpty: '请选择书籍',
      batchProgressTitle: '正在导入 {cur} / {total} · {name}',
      batchProgressDetail: '新增 {added} 本 · 更新/去重 {updated} 本',
      batchProgressFailed: ' · 失败 {failed} 本',
      batchProgressHint: '逐本解析完立即释放内存，可放心导入上百本书',
      batchAbortBtn: '停止剩余',
      batchAborting: '正在停止…',
      batchDonePrefix: '批量导入完成：',
      batchDoneAdded: '新增 {n} 本',
      batchDoneUpdated: '更新 {n} 本',
      batchDoneFailed: '失败 {n} 本',
      batchDoneAborted: '（已停止剩余）',
      batchDoneNone: '无新增',
      batchDoneJoiner: '，',
      dropOverlay: '松开鼠标导入 EPUB 文件或整个文件夹',
      proBadgeUpgrade: '升级 Pro {price}',
      proBadgeUnlocked: 'Pro 已激活',
      proModalTitle: '墨叶阅读 Pro',
      proDefaultReason: '一次性买断，永久解锁无限本地书架与文件夹批量导入',
      proEyebrow: '早鸟一次性买断 · 无订阅',
      proBuyBtn: '前往 Gumroad 买断',
      proPerk1: '无限本地书架（免费版可存 {max} 本书）',
      proPerk2: '一键导入整个文件夹（递归扫描百本 EPUB，低内存流式入库）',
      proPerk3: '无限重要位置 / 书签（免费版每本书可标 {max} 处）',
      proPerk4: '一次买断终身有效，后续新功能免费更新',
      proKeyLabel: '已购买？输入 Gumroad 邮件中的 License Key 激活：',
      proKeyPlaceholder: '例如：XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX',
      proActivateBtn: '激活',
      proVerifyingBtn: '验证中…',
      proUnlockedDefault: '已激活 墨叶阅读 Pro（永久买断）',
      proUnlockedEmail: '已激活 墨叶阅读 Pro（{email}）',
      proDeactivateBtn: '解除此设备激活',
      proLimitBooks:
        '免费版书架最多保存 {max} 本书（当前已有 {cur} 本）。可删除旧书腾出空间，或一次性买断 Pro 解锁无限书架。',
      proLimitFolder: '一键导入整个文件夹与批量导入为 Pro 买断功能（早鸟 {price} 永久解锁）。',
      proLimitBookmarks:
        '免费版每本书最多标记 {max} 处重要位置。升级 Pro（{price} 一次性买断）即可无限标记。',
      proActivatedMsg: '激活成功！已永久解锁 墨叶阅读 Pro。',
      proActivatedToast: '已解锁 墨叶阅读 Pro，畅享无限书架与文件夹导入',
      proConfirmDeactivate:
        '确定解除当前浏览器的 Pro 激活状态吗？（随时可用原 License Key 重新激活）',
      proDeactivatedToast: '已解除本机 Pro 激活',
      proInvalidKey: '请输入 Gumroad 邮件中的 License Key',
      proInvalidOrRefunded: '激活码无效或已退款，请检查后重试',
      proWebFallbackErr: '请在已安装 墨叶阅读 / InkLeaf Reader 插件的标签页中完成激活验证',
      toastNoEpub: '未找到 .epub 电子书文件',
      toastParsing: '正在解析 {name} …',
      toastImported: '已导入《{title}》',
      toastOpening: '正在打开《{title}》…',
      toastNotFound: '未找到该书本地文件，请重新导入',
      toastOpenFailed: '打开失败：{err}',
      toastParseFailed: '解析失败',
      toastConfirmDelete: '确定从本地书架移除《{title}》吗？阅读进度与书签也将一并删除。',
      toastDeleted: '已删除《{title}》',
      toastDeleteFailed: '删除失败，请重试',
      toastBmSaved: '已标记为重要位置（书架可直接从此开始）',
      toastBmRemoved: '已删除该重要位置',
      toastExtReceiving: '正在从插件接收 EPUB 文件…',
      toastExtImporting: '正在从插件导入 {name} …',
      toastExtFailed: '插件读取本地文件失败，请直接把 .epub 拖入本页',
      fallbackSection: '第 {n} 节',
      fallbackChapter: '第 {n} 章',
      fallbackUntitled: '未命名书籍',
      fallbackEmptyChapter: '（该章节内容为空）',
      fallbackMarkedSpot: '已标记位置',
      sourceSelectedFiles: '所选文件',
      sourceSelectedFolder: '所选文件夹',
      sourceDroppedFiles: '拖入文件',
      sourceDroppedFolder: '拖入文件夹',
      errInvalidZip: '无效的 EPUB/ZIP 文件',
      errCorruptZip: '损坏的 ZIP 目录结构',
      errUnsupportedZip: '不支持的 ZIP 压缩方式: {m}',
      errMissingOpf: '未找到 EPUB 清单文件 (.opf)',
      errUnreadableOpf: '无法读取 OPF 清单文件',
      errNoChapters: '未能提取到可读章节（文件可能受 DRM 加密或已损坏）',
    },
    en: {
      brandName: 'InkLeaf Reader',
      docTitleEmpty: 'InkLeaf Reader · EPUB Shelf',
      docTitleShelf: 'InkLeaf Reader · My Shelf ({count})',
      docTitleReader: '{title} · InkLeaf Reader',
      countBooks: '{count} books',
      countBookSingle: '1 book',
      searchPlaceholder: 'Search title or author…',
      themeDark: 'Dark',
      themeLight: 'Light',
      themeSysDark: 'System (Dark)',
      themeSysLight: 'System (Light)',
      themeTitle: 'Switch Dark / System / Light',
      langToggleTitle: '切换到中文',
      btnFolderImport: 'Import Folder',
      btnFolderTitle: 'Scan a folder and its subfolders to batch-import EPUBs',
      btnFileImport: '+ Import File',
      recentEyebrow: 'Recently Read',
      btnContinue: 'Continue Reading',
      btnStart: 'Start Reading',
      btnJump: 'Chapters & Spots',
      emptyTitle: 'Import your EPUB library',
      emptyDesc:
        "Import an entire folder or drag and drop any .epub files or folders here. Books render as native DOM — open Chrome's Ask Gemini sidebar to ask about selected text or screenshots, with no local server needed.",
      emptyFolderBtn: 'Import Folder',
      emptyFileBtn: 'Choose .epub File',
      emptyNote:
        'Streamed on demand to keep memory low even with hundreds of books. Everything stays local in your browser and is never uploaded.',
      sectionAllBooks: 'All Books ({count})',
      sectionSearchResult: 'Search Results ({shown}/{total})',
      sectionHint: 'Drop .epub files or folders anywhere to import',
      btnLoadMore: 'Show more books ({n} remaining)',
      shelfNoMatch: 'No matching books found',
      cardContinue: 'Continue',
      cardStart: 'Read',
      cardJump: 'Chapters/Spots',
      cardDelete: 'Remove',
      cardDeleteTitle: 'Remove from shelf',
      cardLocalEpub: 'Local EPUB',
      spotNotStarted: 'Not started · {total} chapters',
      spotChapter: 'Ch. {ch}/{total} · {title}',
      recentBookmarksMeta: '{n} saved spots',
      timeUnread: 'Unread',
      timeJustNow: 'Just now',
      timeMinAgo: '{n}m ago',
      timeHourAgo: '{n}h ago',
      btnBackShelf: '← Shelf',
      btnBackShelfTitle: 'Save progress and return to shelf',
      btnTocTitle: 'Contents & Saved Spots',
      btnPrevTitle: 'Previous chapter (←)',
      btnNextTitle: 'Next chapter (→)',
      btnZoomOutTitle: 'Decrease font size',
      btnZoomInTitle: 'Increase font size',
      btnAddBookmark: '★ Save Spot',
      btnAddBookmarkTitle: 'Bookmark this position or selection so you can jump back anytime',
      tabToc: 'Contents',
      tabBookmarks: 'Saved Spots',
      btnDrawerAddBm: '+ Save current spot',
      btnFooterPrev: '← Previous',
      btnFooterNext: 'Next →',
      bmEmptyDrawer:
        'No saved spots yet.\nClick the button above or "★ Save Spot" in the top bar to save your current line or selected text.',
      bmEmptyModal:
        'No saved spots in this book yet. Click "★ Save Spot" in the top-right while reading to save any passage or selection.',
      bmModalTitle: 'Save Spot',
      bmPreviewLabel: 'Excerpt',
      bmNoteLabel: 'Note (optional, helps identify it on your shelf)',
      bmNotePlaceholder: 'e.g., Key argument, Part II opening, core concept…',
      btnCancel: 'Cancel',
      btnSaveSpot: 'Save Spot',
      jumpTabChapters: 'Chapters',
      jumpResume: 'Resume from last position',
      jumpFromStart: 'Start from beginning',
      jumpLoadingToc: 'Loading contents…',
      jumpProgressSub: '{spot} · {pct}% read',
      batchTitle: 'Batch import EPUBs from "{source}"',
      batchSub: 'Found {total} books ({size})',
      batchSubWithDup: 'Found {total} books ({size}) · {dup} already on shelf',
      batchFilterPlaceholder: 'Filter by filename or subfolder…',
      batchSelectNew: 'Select new',
      batchSelectNone: 'Select none',
      batchTagExists: 'On shelf',
      batchNoMatch: 'No matching .epub files',
      batchSummary: 'Selected {sel} / {total} ({size})',
      batchStartBtn: 'Import {n} Books',
      batchStartEmpty: 'Select books',
      batchProgressTitle: 'Importing {cur} / {total} · {name}',
      batchProgressDetail: 'Added {added} · Updated/deduped {updated}',
      batchProgressFailed: ' · Failed {failed}',
      batchProgressHint:
        'Memory is freed after each book, so importing hundreds of EPUBs stays lightweight',
      batchAbortBtn: 'Stop Remaining',
      batchAborting: 'Stopping…',
      batchDonePrefix: 'Batch import complete: ',
      batchDoneAdded: '{n} added',
      batchDoneUpdated: '{n} updated',
      batchDoneFailed: '{n} failed',
      batchDoneAborted: ' (stopped remaining)',
      batchDoneNone: 'nothing new',
      batchDoneJoiner: ', ',
      dropOverlay: 'Drop to import EPUB files or folders',
      proBadgeUpgrade: 'Upgrade Pro {price}',
      proBadgeUnlocked: 'Pro Active',
      proModalTitle: 'InkLeaf Reader Pro',
      proDefaultReason:
        'One-time purchase for unlimited local shelf storage and batch folder import',
      proEyebrow: 'Early-Bird Lifetime License · No Subscription',
      proBuyBtn: 'Buy on Gumroad',
      proPerk1: 'Unlimited local shelf (Free tier stores up to {max} books)',
      proPerk2:
        'One-click folder import (recursive scan for hundreds of EPUBs with low-memory streaming)',
      proPerk3: 'Unlimited saved spots & bookmarks (Free tier allows {max} per book)',
      proPerk4: 'Pay once, own forever — includes all future updates',
      proKeyLabel: 'Already purchased? Enter the License Key from your Gumroad email:',
      proKeyPlaceholder: 'e.g. XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX',
      proActivateBtn: 'Activate',
      proVerifyingBtn: 'Verifying…',
      proUnlockedDefault: 'InkLeaf Reader Pro active (Lifetime license)',
      proUnlockedEmail: 'InkLeaf Reader Pro active ({email})',
      proDeactivateBtn: 'Deactivate on this device',
      proLimitBooks:
        'The Free tier supports up to {max} books ({cur} currently saved). Remove older books to free up space, or unlock unlimited storage with a one-time Pro purchase.',
      proLimitFolder:
        'Full-folder and batch import is a Pro feature (one-time early-bird purchase at {price}).',
      proLimitBookmarks:
        'The Free tier allows up to {max} saved spots per book. Upgrade to Pro ({price} one-time) for unlimited spots.',
      proActivatedMsg: 'Activated! InkLeaf Reader Pro is now unlocked forever.',
      proActivatedToast:
        'InkLeaf Reader Pro unlocked — enjoy unlimited books and folder import',
      proConfirmDeactivate:
        'Deactivate Pro on this browser? (You can reactivate anytime with your original License Key.)',
      proDeactivatedToast: 'Pro deactivated on this device',
      proInvalidKey: 'Please enter the License Key from your Gumroad email',
      proInvalidOrRefunded: 'Invalid or refunded license key. Please check and try again.',
      proWebFallbackErr:
        'Please complete activation in a tab with the InkLeaf Reader Chrome extension installed',
      toastNoEpub: 'No .epub files found',
      toastParsing: 'Parsing {name}…',
      toastImported: 'Imported "{title}"',
      toastOpening: 'Opening "{title}"…',
      toastNotFound: 'Local file not found. Please re-import the book.',
      toastOpenFailed: 'Failed to open: {err}',
      toastParseFailed: 'Failed to parse',
      toastConfirmDelete:
        'Remove "{title}" from your local shelf? Reading progress and saved spots will also be deleted.',
      toastDeleted: 'Removed "{title}"',
      toastDeleteFailed: 'Failed to remove. Please try again.',
      toastBmSaved: 'Spot saved (you can resume directly from here on your shelf)',
      toastBmRemoved: 'Saved spot removed',
      toastExtReceiving: 'Receiving EPUB from extension…',
      toastExtImporting: 'Importing {name} from extension…',
      toastExtFailed:
        "Couldn't read local file via extension. Drag and drop the .epub onto this page instead.",
      fallbackSection: 'Section {n}',
      fallbackChapter: 'Chapter {n}',
      fallbackUntitled: 'Untitled Book',
      fallbackEmptyChapter: '(Empty chapter)',
      fallbackMarkedSpot: 'Saved spot',
      sourceSelectedFiles: 'Selected Files',
      sourceSelectedFolder: 'Selected Folder',
      sourceDroppedFiles: 'Dropped Files',
      sourceDroppedFolder: 'Dropped Folder',
      errInvalidZip: 'Invalid EPUB/ZIP file',
      errCorruptZip: 'Corrupted ZIP directory',
      errUnsupportedZip: 'Unsupported ZIP compression method: {m}',
      errMissingOpf: 'EPUB package manifest (.opf) not found',
      errUnreadableOpf: 'Unable to read OPF manifest',
      errNoChapters: 'No readable chapters found (file may be DRM-protected or corrupted)',
    },
  };

  function detectInitialLang() {
    try {
      const param = new URLSearchParams(location.search).get('lang');
      if (param === 'en' || param === 'zh') return param;
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {}
    return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
  }

  const state = {
    lang: detectInitialLang(),
    view: 'shelf',
    books: [],
    searchQuery: '',
    shelfVisibleCount: SHELF_BATCH_SIZE,
    themeMode: localStorage.getItem(THEME_KEY) || 'dark',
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
    extConnected: false,
    proUnlocked: false,
    proEmail: '',
    proLicenseKey: '',
    pendingExtRequests: new Map(),
    transfers: new Map(),
  };

  function t(key, vars) {
    const table = I18N[state.lang] || I18N.en;
    let str = table[key] !== undefined ? table[key] : I18N.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll('{' + k + '}', String(v));
      }
    }
    return str;
  }

  const els = {
    fileInput: document.getElementById('file-input'),
    folderInput: document.getElementById('folder-input'),
    shelfView: document.getElementById('shelf-view'),
    readerView: document.getElementById('reader-view'),
    // Shelf
    shelfMain: document.getElementById('shelf-main'),
    brandName: document.getElementById('brand-name'),
    shelfCountPill: document.getElementById('shelf-count-pill'),
    btnProBadge: document.getElementById('btn-pro-badge'),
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
    // Pro modal
    proModal: document.getElementById('pro-modal'),
    proModalReason: document.getElementById('pro-modal-reason'),
    btnProClose: document.getElementById('btn-pro-close'),
    proPriceValue: document.getElementById('pro-price-value'),
    btnProBuy: document.getElementById('btn-pro-buy'),
    proPerk1: document.getElementById('pro-perk-1'),
    proPerk2: document.getElementById('pro-perk-2'),
    proPerk3: document.getElementById('pro-perk-3'),
    proPerk4: document.getElementById('pro-perk-4'),
    proActivateForm: document.getElementById('pro-activate-form'),
    proKeyInput: document.getElementById('pro-key-input'),
    btnProActivate: document.getElementById('btn-pro-activate'),
    proStatusMsg: document.getElementById('pro-status-msg'),
    proUnlockedBox: document.getElementById('pro-unlocked-box'),
    proUnlockedInfo: document.getElementById('pro-unlocked-info'),
    btnProDeactivate: document.getElementById('btn-pro-deactivate'),
    // Overlays
    dropOverlay: document.getElementById('drop-overlay'),
    toast: document.getElementById('toast'),
  };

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

    els.proPerk1.textContent = t('proPerk1', { max: PRO_CONFIG.freeMaxBooks });
    els.proPerk2.textContent = t('proPerk2');
    els.proPerk3.textContent = t('proPerk3', { max: PRO_CONFIG.freeMaxBookmarks });
    els.proPerk4.textContent = t('proPerk4');

    applyTheme();
    updateProUi();
    if (state.view === 'shelf') {
      renderShelf();
    } else if (state.activeBook) {
      document.title = t('docTitleReader', { title: state.activeBook.title });
      renderReaderBookmarks();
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
    if (state.lang === 'zh') return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function cleanText(str, maxLen) {
    const s = String(str || '').replace(/\s+/g, ' ').trim();
    if (!maxLen || s.length <= maxLen) return s;
    return s.slice(0, maxLen).trim() + '…';
  }

  // O(1) memory fingerprint: reads at most 192 KiB (head + middle + tail) from Blob
  async function computeBlobKey(blob) {
    const size = blob.size || 0;
    const WIN = 65536;
    let h = 0x811c9dc5;
    function mixBytes(buf) {
      const u = new Uint8Array(buf);
      for (let i = 0; i < u.length; i++) {
        h ^= u[i];
        h = Math.imul(h, 0x01000193);
      }
    }
    if (size <= WIN * 3) {
      mixBytes(await blob.arrayBuffer());
    } else {
      const mid = Math.floor((size - WIN) / 2);
      mixBytes(await blob.slice(0, WIN).arrayBuffer());
      mixBytes(await blob.slice(mid, mid + WIN).arrayBuffer());
      mixBytes(await blob.slice(size - WIN, size).arrayBuffer());
    }
    return 'epub:' + size + ':' + (h >>> 0).toString(36);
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

  // ==================== 1b. PRO LICENSING (GUMROAD) ====================
  function isBillingEnforced() {
    return Boolean(PRO_CONFIG.gumroadProductId && PRO_CONFIG.gumroadProductId.trim());
  }

  function hasProAccess() {
    return !isBillingEnforced() || state.proUnlocked;
  }

  function requestFromExtension(type, payload, timeoutMs = 8000) {
    return new Promise((resolve) => {
      if (!state.extConnected) return resolve(null);
      const requestId =
        'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      const timer = setTimeout(() => {
        state.pendingExtRequests.delete(requestId);
        resolve(null);
      }, timeoutMs);
      state.pendingExtRequests.set(requestId, (data) => {
        clearTimeout(timer);
        resolve(data);
      });
      window.postMessage(
        Object.assign({ channel: EXT_CHANNEL, from: 'page', type, requestId }, payload || {}),
        '*',
      );
    });
  }

  function readLocalLicense() {
    try {
      const raw = localStorage.getItem(LOCAL_LICENSE_KEY);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      if (!rec || !rec.unlocked) return null;
      if (
        PRO_CONFIG.gumroadProductId &&
        rec.productId &&
        rec.productId !== PRO_CONFIG.gumroadProductId
      ) {
        return null;
      }
      return rec;
    } catch {
      return null;
    }
  }

  function writeLocalLicense(rec) {
    try {
      if (rec) localStorage.setItem(LOCAL_LICENSE_KEY, JSON.stringify(rec));
      else localStorage.removeItem(LOCAL_LICENSE_KEY);
    } catch {}
  }

  function updateProUi() {
    if (!isBillingEnforced()) {
      els.btnProBadge.hidden = true;
      return;
    }
    els.btnProBadge.hidden = false;
    if (state.proUnlocked) {
      els.btnProBadge.textContent = t('proBadgeUnlocked');
      els.btnProBadge.classList.add('unlocked');
    } else {
      els.btnProBadge.textContent = t('proBadgeUpgrade', { price: PRO_CONFIG.priceLabel });
      els.btnProBadge.classList.remove('unlocked');
    }
  }

  async function syncLicenseState() {
    if (!isBillingEnforced()) {
      updateProUi();
      return;
    }
    let rec = null;
    if (state.extConnected) {
      const resp = await requestFromExtension('LICENSE_GET', {
        productId: PRO_CONFIG.gumroadProductId,
      });
      if (resp && resp.license && resp.license.unlocked) rec = resp.license;
    }
    if (!rec) rec = readLocalLicense();
    state.proUnlocked = Boolean(rec && rec.unlocked);
    state.proEmail = (rec && rec.email) || '';
    state.proLicenseKey = (rec && rec.licenseKey) || '';
    updateProUi();
  }

  function openProModal(reasonText) {
    els.proModalReason.textContent = reasonText || t('proDefaultReason');
    els.proPriceValue.textContent = PRO_CONFIG.priceLabel;
    if (PRO_CONFIG.gumroadCheckoutUrl) {
      els.btnProBuy.href = PRO_CONFIG.gumroadCheckoutUrl;
      els.btnProBuy.hidden = false;
    } else {
      els.btnProBuy.hidden = true;
    }
    els.proStatusMsg.hidden = true;
    els.proStatusMsg.classList.remove('ok');

    if (state.proUnlocked) {
      els.proActivateForm.hidden = true;
      els.proUnlockedBox.hidden = false;
      els.proUnlockedInfo.textContent = state.proEmail
        ? t('proUnlockedEmail', { email: state.proEmail })
        : t('proUnlockedDefault');
    } else {
      els.proActivateForm.hidden = false;
      els.proUnlockedBox.hidden = true;
      els.proKeyInput.value = '';
    }
    els.proModal.hidden = false;
    if (!state.proUnlocked) {
      requestAnimationFrame(() => els.proKeyInput.focus());
    }
  }

  function closeProModal() {
    els.proModal.hidden = true;
  }

  async function verifyLicenseKey(key) {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) return { valid: false, message: t('proInvalidKey') };

    if (state.extConnected) {
      const resp = await requestFromExtension('LICENSE_VERIFY', {
        productId: PRO_CONFIG.gumroadProductId,
        licenseKey: cleanKey,
      });
      if (resp && resp.result) {
        if (resp.result.valid && resp.result.record) {
          writeLocalLicense(resp.result.record);
        }
        return resp.result;
      }
    }

    try {
      const res = await fetch('https://api.gumroad.com/v2/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          product_id: PRO_CONFIG.gumroadProductId,
          license_key: cleanKey,
          increment_uses_count: 'true',
        }),
      });
      const data = await res.json().catch(() => ({}));
      const purchase = data && data.purchase ? data.purchase : {};
      if (
        res.ok &&
        data &&
        data.success &&
        !purchase.refunded &&
        !purchase.disputed &&
        !purchase.chargebacked
      ) {
        const record = {
          unlocked: true,
          productId: PRO_CONFIG.gumroadProductId,
          licenseKey: cleanKey,
          email: purchase.email || '',
          verifiedAt: Date.now(),
        };
        writeLocalLicense(record);
        return { valid: true, record };
      }
      return { valid: false, message: data.message || t('proInvalidOrRefunded') };
    } catch {
      return { valid: false, message: t('proWebFallbackErr') };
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
  darkMedia.addEventListener('change', applyTheme);
  els.btnThemeShelf.addEventListener('click', cycleTheme);
  els.btnThemeReader.addEventListener('click', cycleTheme);
  els.btnLangShelf.addEventListener('click', toggleLanguage);
  els.btnLangReader.addEventListener('click', toggleLanguage);

  // ==================== 3. INDEXEDDB V2 (3-STORE SPLIT: META / TOC / FILES) ====================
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
          if (!db.objectStoreNames.contains(TOC_STORE)) {
            db.createObjectStore(TOC_STORE, { keyPath: 'key' });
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

  function idbSaveBook(meta, tocRecord, blob) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction([META_STORE, TOC_STORE, FILES_STORE], 'readwrite');
          tx.objectStore(META_STORE).put(meta);
          tx.objectStore(TOC_STORE).put(tocRecord);
          tx.objectStore(FILES_STORE).put({ key: meta.key, blob });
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
          const tx = db.transaction([META_STORE, TOC_STORE, FILES_STORE], 'readwrite');
          tx.objectStore(META_STORE).delete(key);
          tx.objectStore(TOC_STORE).delete(key);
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

  function stripLegacyHeavyMeta(meta) {
    if (!meta) return meta;
    const copy = { ...meta };
    delete copy.chapters;
    delete copy.toc;
    return copy;
  }

  // ==================== 4. ON-DEMAND BLOB-SLICED ZIP READER ====================
  async function parseZipFromBlob(blob) {
    const size = blob.size;
    if (size < 22) throw new Error(t('errInvalidZip'));

    const tailLen = Math.min(size, 65557);
    const tailStart = size - tailLen;
    const tailBuf = await blob.slice(tailStart, size).arrayBuffer();
    const tailView = new DataView(tailBuf);

    let eocdOff = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tailView.getUint32(i, true) === 0x06054b50) {
        eocdOff = i;
        break;
      }
    }
    if (eocdOff === -1) throw new Error(t('errInvalidZip'));

    const entryCount = tailView.getUint16(eocdOff + 10, true);
    const cdSize = tailView.getUint32(eocdOff + 12, true);
    const cdOffset = tailView.getUint32(eocdOff + 16, true);
    if (cdOffset + cdSize > size) throw new Error(t('errCorruptZip'));

    const cdBuf = await blob.slice(cdOffset, cdOffset + cdSize).arrayBuffer();
    const cdBytes = new Uint8Array(cdBuf);
    const cdView = new DataView(cdBuf);
    const dec = new TextDecoder('utf-8');
    const entries = new Map();

    let pos = 0;
    for (let i = 0; i < entryCount; i++) {
      if (pos + 46 > cdBytes.byteLength) break;
      const method = cdView.getUint16(pos + 10, true);
      const compSize = cdView.getUint32(pos + 20, true);
      const nameLen = cdView.getUint16(pos + 28, true);
      const extraLen = cdView.getUint16(pos + 30, true);
      const commentLen = cdView.getUint16(pos + 32, true);
      const lfhOffset = cdView.getUint32(pos + 42, true);
      const name = dec
        .decode(cdBytes.subarray(pos + 46, pos + 46 + nameLen))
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
      const lfhBuf = await blob.slice(entry.lfhOffset, entry.lfhOffset + 30).arrayBuffer();
      const lfhView = new DataView(lfhBuf);
      const nLen = lfhView.getUint16(26, true);
      const eLen = lfhView.getUint16(28, true);
      const dataStart = entry.lfhOffset + 30 + nLen + eLen;
      const compBuf = await blob.slice(dataStart, dataStart + entry.compSize).arrayBuffer();

      if (entry.method === 0) return new Uint8Array(compBuf);
      if (entry.method === 8) {
        const ds = new DecompressionStream('deflate-raw');
        const w = ds.writable.getWriter();
        const wp = w.write(new Uint8Array(compBuf)).then(() => w.close());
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
      throw new Error(t('errUnsupportedZip', { m: entry.method }));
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

  async function createCoverThumbnail(bytes, mime) {
    if (!bytes || !bytes.byteLength) return null;
    const blob = new Blob([bytes], { type: mime || 'image/jpeg' });
    const url = URL.createObjectURL(blob);
    let canvas = null;
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const ratio = img.naturalWidth > COVER_MAX_WIDTH ? COVER_MAX_WIDTH / img.naturalWidth : 1;
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);
      let out = canvas.toDataURL('image/webp', 0.72);
      if (!out || !out.startsWith('data:image/webp')) {
        out = canvas.toDataURL('image/jpeg', 0.72);
      }
      return out;
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }

  async function parseEpubStructure(blob, fallbackName, { extractCover = false } = {}) {
    const dec = new TextDecoder('utf-8');
    const zip = await parseZipFromBlob(blob);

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
    if (!opfPath) throw new Error(t('errMissingOpf'));

    const opfBytes = await zip.readEntry(opfPath);
    if (!opfBytes) throw new Error(t('errUnreadableOpf'));
    const opfDoc = new DOMParser().parseFromString(dec.decode(opfBytes), 'application/xml');

    const titleNode =
      opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
    const creatorNode =
      opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator');
    const title = cleanText(titleNode?.textContent, 140) || fallbackName.replace(/\.epub$/i, '');
    const author = cleanText(creatorNode?.textContent, 100);

    const manifest = new Map();
    const imageMap = new Map();
    let navHref = null;
    const spineEl = opfDoc.getElementsByTagNameNS('*', 'spine')[0];
    let ncxId = spineEl ? spineEl.getAttribute('toc') || null : null;
    let coverItem = null;

    const metaNodes = Array.from(opfDoc.getElementsByTagNameNS('*', 'meta'));
    const coverMeta = metaNodes.find(
      (m) => (m.getAttribute('name') || '').toLowerCase() === 'cover',
    );
    const coverMetaId = coverMeta ? coverMeta.getAttribute('content') : null;

    for (const item of Array.from(opfDoc.getElementsByTagNameNS('*', 'item'))) {
      const id = item.getAttribute('id') || '';
      const href = item.getAttribute('href') || '';
      const mt = item.getAttribute('media-type') || '';
      const props = (item.getAttribute('properties') || '').split(/\s+/);
      if (id && href) manifest.set(id, { id, href, mt, props });
      if (props.includes('nav') && href) navHref = href;
      if (!ncxId && mt === 'application/x-dtbncx+xml') ncxId = id;

      const isImage = mt.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(href);
      if (isImage && href) {
        const full = resolvePath(opfPath, href);
        imageMap.set(full.toLowerCase(), { fullPath: full, mime: mt || guessMime(full) });
        if (props.includes('cover-image') || (coverMetaId && id === coverMetaId)) {
          coverItem = { fullPath: full, mime: mt || guessMime(full) };
        } else if (!coverItem && /cover/i.test(id + ' ' + href)) {
          coverItem = { fullPath: full, mime: mt || guessMime(full) };
        }
      }
    }

    let coverDataUrl = null;
    if (extractCover && coverItem) {
      const cBytes = await zip.readEntry(coverItem.fullPath);
      if (cBytes) {
        coverDataUrl = await createCoverThumbnail(cBytes, coverItem.mime);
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
      const lower = full.toLowerCase();
      if (!zip.entries.has(lower)) continue;
      const idx = chapters.length;
      pathToChapterIdx.set(lower, idx);
      chapters.push({
        title: t('fallbackSection', { n: idx + 1 }),
        href: full,
        isGeneric: true,
      });
    }
    if (!chapters.length) throw new Error(t('errNoChapters'));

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
      if (chapters[chapterIndex].isGeneric && entry.label) {
        chapters[chapterIndex].title = entry.label;
        chapters[chapterIndex].isGeneric = false;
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

    return {
      title,
      author,
      chapters: chapters.map(({ title: ct, href }) => ({ title: ct, href })),
      toc,
      coverDataUrl,
      imageMap,
      zip,
    };
  }

  async function loadAndSanitizeChapter(book, chapterIdx) {
    const ch = book.chapters[chapterIdx];
    const rawBytes = await book.zip.readEntry(ch.href);
    if (!rawBytes) {
      return { html: '<p>' + t('fallbackEmptyChapter') + '</p>', heading: ch.title, objectUrls: [] };
    }
    const raw = new TextDecoder('utf-8').decode(rawBytes);
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((n) => n.remove());

    const neededImgs = new Map();
    doc.body.querySelectorAll('img, image').forEach((el) => {
      const isSvgImage = el.tagName.toLowerCase() === 'image';
      const attrVal = isSvgImage
        ? el.getAttribute('xlink:href') || el.getAttribute('href')
        : el.getAttribute('src');
      if (!attrVal || /^(https?:|data:|blob:)/i.test(attrVal)) return;
      const resolved = resolvePath(ch.href, attrVal).toLowerCase();
      if (book.imageMap.has(resolved) || book.zip.entries.has(resolved)) {
        if (!neededImgs.has(resolved)) neededImgs.set(resolved, []);
        neededImgs.get(resolved).push({ el, isSvgImage });
      }
    });

    const objectUrls = [];
    for (const [lowerPath, refs] of neededImgs.entries()) {
      const info = book.imageMap.get(lowerPath) || {
        fullPath: book.zip.entries.get(lowerPath)?.name || lowerPath,
        mime: guessMime(lowerPath),
      };
      const imgBytes = await book.zip.readEntry(info.fullPath);
      if (!imgBytes) continue;
      const url = URL.createObjectURL(new Blob([imgBytes], { type: info.mime }));
      objectUrls.push(url);
      for (const { el, isSvgImage } of refs) {
        if (isSvgImage) {
          el.setAttribute('href', url);
          el.removeAttribute('xlink:href');
        } else {
          el.setAttribute('src', url);
        }
      }
    }

    let blockId = 0;
    const blockTags = new Set([
      'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
      'P', 'BLOCKQUOTE', 'PRE', 'UL', 'OL', 'FIGURE', 'TABLE',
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
      if (blockTags.has(el.tagName)) {
        el.setAttribute('data-block-id', 'ch' + chapterIdx + '-b' + blockId++);
      }
    });

    const heading = cleanText(doc.body.querySelector('h1,h2,h3')?.textContent, 120);
    if (heading && /^(第 \d+ 节|Section \d+)$/.test(ch.title)) {
      ch.title = heading;
    }
    return { html: doc.body.innerHTML, heading: heading || ch.title, objectUrls };
  }

  // ==================== 5. BOOKSHELF MANAGEMENT ====================
  async function loadLibraryMeta() {
    try {
      const rawAll = await idbGetAllMeta();
      const lean = rawAll.map((rec) => {
        const clean = stripLegacyHeavyMeta(rec);
        const localProg = readLocalProgress(clean.key);
        const merged = pickNewerProgress(clean.progress, localProg);
        if (merged) {
          clean.progress = merged;
          if ((merged.updatedAt || 0) > (clean.updatedAt || 0)) {
            clean.updatedAt = merged.updatedAt;
          }
        }
        if (!Array.isArray(clean.bookmarks)) clean.bookmarks = [];
        return clean;
      });
      lean.sort((a, b) => (b.updatedAt || b.addedAt || 0) - (a.updatedAt || a.addedAt || 0));
      state.books = lean;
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

    const recent = state.books[0];
    els.recentBanner.hidden = false;
    renderCoverInto(els.recentCover, recent.coverDataUrl, recent.title);
    els.recentTitle.textContent = recent.title;
    const pct = getBookPercent(recent);
    const bmCount = (recent.bookmarks || []).length;
    els.recentMeta.textContent =
      getBookSpotLabel(recent) +
      (bmCount ? ' · ' + t('recentBookmarksMeta', { n: bmCount }) : '') +
      ' · ' +
      formatRelativeTime(recent.updatedAt);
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
      try {
        localStorage.removeItem(LOCAL_PROGRESS_PREFIX + meta.key);
      } catch {}
      if (state.activeMeta && state.activeMeta.key === meta.key) {
        closeReaderToShelf(false);
      }
      await loadLibraryMeta();
      showToast(t('toastDeleted', { title: meta.title }));
    } catch {
      showToast(t('toastDeleteFailed'));
    }
  }

  // ==================== 6. STREAMING SINGLE & FOLDER BATCH IMPORT ====================
  async function importSingleBlob(blob, fileName) {
    const key = await computeBlobKey(blob);
    const existing = await idbGet(META_STORE, key).catch(() => null);
    const parsed = await parseEpubStructure(blob, fileName, {
      extractCover: !existing || !existing.coverDataUrl,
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
      updatedAt: now,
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
        if (!hasProAccess() && state.books.length >= PRO_CONFIG.freeMaxBooks) {
          const candidateKey = await computeBlobKey(f);
          const alreadyInShelf = state.books.some((b) => b.key === candidateKey);
          if (!alreadyInShelf) {
            openProModal(
              t('proLimitBooks', {
                max: PRO_CONFIG.freeMaxBooks,
                cur: state.books.length,
              }),
            );
            return;
          }
        }
        showToast(t('toastParsing', { name: f.name }), 8000);
        const res = await importSingleBlob(f, f.name);
        await loadLibraryMeta();
        showToast(t('toastImported', { title: res.title }));
        await openBookByKey(res.key);
      } catch (err) {
        showToast(
          (f.name || 'EPUB') + ': ' + (err && err.message ? err.message : t('toastParseFailed')),
          5500,
        );
      }
      return;
    }

    if (!hasProAccess()) {
      openProModal(t('proLimitFolder', { price: PRO_CONFIG.priceLabel }));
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
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.relPath.toLowerCase().includes(q)
      ) {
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

      if ((i + 1) % 8 === 0) {
        await loadLibraryMeta();
      }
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
        const reader = entry.createReader();
        const nextPrefix = prefix ? prefix + '/' + entry.name : entry.name;
        while (true) {
          const batch = await new Promise((resolve) =>
            reader.readEntries(resolve, () => resolve([])),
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

  // ==================== 7. JUMP MODAL ====================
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

  // ==================== 8. READER LIFECYCLE ====================
  function switchView(view) {
    state.view = view;
    document.body.dataset.view = view;
    els.shelfView.hidden = view !== 'shelf';
    els.readerView.hidden = view !== 'reader';
    if (view === 'shelf') {
      document.body.classList.remove('toolbar-auto-hidden');
    }
  }

  function revokeChapterUrls() {
    state.chapterObjectUrls.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
    state.chapterObjectUrls = [];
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
      showToast(t('toastOpening', { title: meta.title }), 4000);

      const parsed = await parseEpubStructure(blob, meta.fileName || meta.title, {
        extractCover: false,
      });

      revokeChapterUrls();

      const mergedProgress = pickNewerProgress(meta.progress, readLocalProgress(bookKey));
      meta.progress = mergedProgress;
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

      await renderChapter(startChapter, restore);
      els.toast.hidden = true;
    } catch (err) {
      showToast(t('toastOpenFailed', { err: err && err.message ? err.message : '' }), 5000);
    }
  }

  async function closeReaderToShelf(save = true) {
    if (save && state.activeBook && state.activeMeta) {
      captureAnchor();
      saveProgressNow();
    }
    state.chapterRenderSeq += 1;
    setTocOpen(false);
    revokeChapterUrls();
    els.content.innerHTML = '';
    state.activeBook = null;
    state.activeMeta = null;
    switchView('shelf');
    await loadLibraryMeta();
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

  async function renderChapter(index, restore) {
    if (!state.activeBook) return;
    const book = state.activeBook;
    const chapters = book.chapters;
    const clampedIdx = Math.max(0, Math.min(chapters.length - 1, index));
    const seq = ++state.chapterRenderSeq;

    const { html, heading, objectUrls } = await loadAndSanitizeChapter(book, clampedIdx);
    if (seq !== state.chapterRenderSeq || state.activeBook !== book) {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      return;
    }

    revokeChapterUrls();
    state.chapterObjectUrls = objectUrls;
    state.chapterIndex = clampedIdx;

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

  // ==================== 9. IMPORTANT POSITIONS (BOOKMARKS) ====================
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
    if (
      !hasProAccess() &&
      state.activeMeta &&
      Array.isArray(state.activeMeta.bookmarks) &&
      state.activeMeta.bookmarks.length >= PRO_CONFIG.freeMaxBookmarks
    ) {
      openProModal(
        t('proLimitBookmarks', {
          max: PRO_CONFIG.freeMaxBookmarks,
          price: PRO_CONFIG.priceLabel,
        }),
      );
      return;
    }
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
    showToast(t('toastBmSaved'));
  });

  // ==================== 10. RESPONSIVE REFLOW + ANCHOR LOCK + PROGRESS ====================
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

  // ==================== 11. UI EVENT WIRING ====================
  function triggerFolderPicker() {
    if (!hasProAccess()) {
      openProModal(t('proLimitFolder', { price: PRO_CONFIG.priceLabel }));
      return;
    }
    els.folderInput.click();
  }

  els.btnFolderTrigger.addEventListener('click', triggerFolderPicker);
  els.btnEmptyFolder.addEventListener('click', triggerFolderPicker);
  els.btnProBadge.addEventListener('click', () => openProModal());
  els.btnProClose.addEventListener('click', closeProModal);
  els.proModal.addEventListener('click', (e) => {
    if (e.target === els.proModal) closeProModal();
  });

  els.proActivateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = els.proKeyInput.value.trim();
    if (!key) return;
    els.btnProActivate.disabled = true;
    els.btnProActivate.textContent = t('proVerifyingBtn');
    els.proStatusMsg.hidden = true;
    els.proStatusMsg.classList.remove('ok');

    const result = await verifyLicenseKey(key);
    els.btnProActivate.disabled = false;
    els.btnProActivate.textContent = t('proActivateBtn');

    if (result && result.valid) {
      state.proUnlocked = true;
      state.proEmail = (result.record && result.record.email) || '';
      state.proLicenseKey = key;
      updateProUi();
      els.proStatusMsg.textContent = t('proActivatedMsg');
      els.proStatusMsg.classList.add('ok');
      els.proStatusMsg.hidden = false;
      setTimeout(() => {
        closeProModal();
        showToast(t('proActivatedToast'));
      }, 650);
    } else {
      els.proStatusMsg.textContent = (result && result.message) || t('proInvalidOrRefunded');
      els.proStatusMsg.hidden = false;
    }
  });

  els.btnProDeactivate.addEventListener('click', async () => {
    if (!window.confirm(t('proConfirmDeactivate'))) return;
    if (state.extConnected) {
      await requestFromExtension('LICENSE_CLEAR');
    }
    writeLocalLicense(null);
    state.proUnlocked = false;
    state.proEmail = '';
    state.proLicenseKey = '';
    updateProUi();
    closeProModal();
    showToast(t('proDeactivatedToast'));
  });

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
      if (!els.proModal.hidden) return closeProModal();
      if (!els.bmModal.hidden) return closeBookmarkModal();
      if (!els.jumpModal.hidden) return closeJumpModal();
      if (!els.batchModal.hidden && !state.batchRunning) return closeBatchModal();
      if (state.tocOpen) return setTocOpen(false);
      return;
    }
    if (
      state.view !== 'reader' ||
      !els.proModal.hidden ||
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
      renderChapter(state.chapterIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      renderChapter(state.chapterIndex + 1);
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

  // ==================== 12. CHROME EXTENSION BRIDGE ====================
  function base64ToUint8Array(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.channel !== EXT_CHANNEL || msg.from !== 'ext') return;

    if (msg.type === 'EXT_READY') {
      state.extConnected = true;
      syncLicenseState();
      return;
    }

    if (msg.requestId && state.pendingExtRequests.has(msg.requestId)) {
      const resolve = state.pendingExtRequests.get(msg.requestId);
      state.pendingExtRequests.delete(msg.requestId);
      resolve(msg);
      return;
    }

    if (msg.type === 'EXT_IMPORT_START') {
      state.transfers.set(msg.transferId, {
        fileName: msg.fileName || 'Book.epub',
        chunks: new Array(msg.totalChunks || 0),
      });
      showToast(t('toastExtImporting', { name: msg.fileName || 'EPUB' }), 12000);
    } else if (msg.type === 'EXT_IMPORT_CHUNK') {
      const tx = state.transfers.get(msg.transferId);
      if (!tx) return;
      tx.chunks[msg.index] = base64ToUint8Array(msg.dataBase64 || '');
    } else if (msg.type === 'EXT_IMPORT_END') {
      const tx = state.transfers.get(msg.transferId);
      state.transfers.delete(msg.transferId);
      if (!tx) return;
      if (location.hash === '#ext-importing') {
        history.replaceState(null, '', location.pathname + location.search);
      }
      const blob = new Blob(tx.chunks.filter(Boolean), { type: 'application/epub+zip' });
      tx.chunks = null;
      try {
        const res = await importSingleBlob(blob, tx.fileName);
        await loadLibraryMeta();
        showToast(t('toastImported', { title: res.title }));
        await openBookByKey(res.key);
      } catch (err) {
        showToast(
          (tx.fileName || 'EPUB') + ': ' + (err && err.message ? err.message : t('toastParseFailed')),
          5500,
        );
      }
    } else if (msg.type === 'EXT_IMPORT_ERROR') {
      if (location.hash === '#ext-importing') {
        history.replaceState(null, '', location.pathname + location.search);
      }
      showToast(msg.message || t('toastExtFailed'), 7500);
    }
  });

  // ==================== 13. BOOT & SERVICE WORKER ====================
  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1')
  ) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  applyLanguage();
  loadLibraryMeta().then(() => {
    syncLicenseState();
    window.postMessage({ channel: EXT_CHANNEL, from: 'page', type: 'PAGE_READY' }, '*');
    if (location.hash === '#ext-importing') {
      showToast(t('toastExtReceiving'), 8000);
    }
  });
})();
