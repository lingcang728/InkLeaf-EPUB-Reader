# Chrome Web Store 上架填表资料（InkLeaf Reader v1.0.0）

直接复制下面各字段填入 Chrome Web Store Developer Dashboard（https://chrome.google.com/webstore/devconsole）。

---

## 1. 基本信息（Store Listing — 支持 English + 中文简体双语本地化）

- **Extension Package（上传包）**：先运行 `npm run pack`，上传生成的 `dist/inkleaf-reader-cws.zip`（内置 `_locales/en` 和 `_locales/zh_CN`，上传后 Chrome 商店后台会自动开放 `English` 和 `中文 (简体)` 两套本地化页面）。
- **English Name（默认英文名）**：`InkLeaf Reader`（短名：`InkLeaf`）
- **中文名称（简体中文本地化）**：`墨叶阅读 · InkLeaf Reader`（短名：`墨叶阅读`）
- **Category（分类）**：`Productivity`（效率工具）
- **Pricing / Monetization**：Free（完全免费，不勾选「This item contains in-app purchases」）。

### Summary（简短描述，上限 132 字符）
- **English (127 chars)**：
  `Local dark EPUB reader. Native DOM works with Chrome's Ask Gemini sidebar for text & screenshot Q&A, plus full-folder import.`
- **中文 (简体)**：
  `纯本地深色 EPUB 书架与阅读器，原生 DOM 渲染完美兼容 Chrome 右侧 Ask Gemini 划词与截图问答，支持整文件夹导入。`

### 中文详细描述（填入 Chrome 商店 `中文 (简体)` 本地化页签）
```text
墨叶阅读（InkLeaf Reader）是一款专为配合 Chrome 右侧 Ask Gemini 侧栏打造的纯本地深色 EPUB 书架与阅读器。

为什么选择墨叶阅读？
传统 Chrome EPUB 插件运行在 chrome-extension:// 或 file:// 协议下，打开 Chrome 右侧 Ask Gemini 时会报错「This tab can't be read」。墨叶阅读通过轻量离线 HTTPS 壳页彻底解决该限制，无需启动任何本地服务，且 100% 的 EPUB 书籍、封面、阅读进度与重要位置均保存在你的浏览器本地 IndexedDB，绝不上传。

核心特性：
• 完美兼容 Chrome Ask Gemini：原生主文档 DOM 渲染（无 iframe 沙箱），右侧 Gemini 可直接读正文、划词提问与截屏框选。
• 侧栏挤压自适应 + 锚点锁行：打开或拖动右侧 Gemini 侧栏时，ResizeObserver 实时调整字号与留白并锁定当前阅读行不跳位。
• 温润深色护眼阅读：默认墨炭暖纸深色模式（支持跟随系统 / 浅色与黑体 / 宋体切换），自动净化 EPUB 冲突的白底黑字内联样式。
• 本地书架与精准续读：自动提取封面、展示书架总数、阅读百分比与上次阅读章节，一键继续阅读。
• 重要位置（书签）与章节直达：阅读时一键收藏当前行或划选句，支持在书架直接选任意章节或重要位置开读。
• 一键导入整个文件夹 & 超低内存引擎：支持递归扫描上百本 EPUB 文件夹，按需 Blob 切片读取与按章解压，导入百本也能保持极低内存占用。
• 极简零侵入权限 + 离线可用：不申请浏览历史或全网读写权限；中英双语一键切换，PWA 离线缓存断网照常读。
```

### Detailed Description（详细描述）
```text
InkLeaf Reader is a fast, free, local-first dark EPUB bookshelf and reader built specifically for reading alongside Chrome's Ask Gemini side panel.

WHY INKLEAF READER?
Standard Chrome EPUB extensions run on chrome-extension:// or file:// URLs, causing Chrome's Ask Gemini sidebar to display "This tab can't be read". InkLeaf Reader solves this cleanly with a lightweight, offline-capable HTTPS reader shell — zero local server required — while keeping 100% of your EPUB files, covers, reading progress, and bookmarks strictly inside your browser's local IndexedDB.

KEY FEATURES
• Seamless Chrome Ask Gemini Compatibility: Chapters render directly in top-level native DOM (no iframe sandbox), so Ask Gemini can read page context, capture selected text, and answer screen selections out of the box.
• Adaptive Split-Screen Reflow: ResizeObserver detects when the right-hand Gemini panel opens or resizes, smoothly adjusting typography and margins while locking your exact reading paragraph so you never lose your place.
• Calm Dark Reading: Defaults to an eye-friendly matte dark theme (with System and Light modes, plus Sans/Serif toggle) and strips harsh publisher inline white backgrounds and black text styles.
• Local Bookshelf & Progress Tracking: Displays book covers, book count, reading percentage, last-read chapter, and quick "Continue Reading" resume.
• Saved Spots (Bookmarks) & Chapter Jump: Save any paragraph or highlighted passage as a Saved Spot, and jump straight to any chapter or bookmark directly from the bookshelf.
• Whole-Folder Import & Ultra-Low Memory Engine: Drop or select an entire folder of 100+ EPUBs. On-demand Blob-sliced ZIP parsing and lazy per-chapter decoding keep browser RAM minimal even with huge libraries.
• Offline Ready (PWA) & Bilingual: Works offline after the first load, with instant English / Chinese switching.

PRIVACY FIRST
Zero book uploads. Zero tracking. Zero ads. No broad website permissions or browsing history access. All EPUB files stay 100% local in your browser.
```

---

## 2. 隐私与权限声明（Privacy Tab — 极简零高危权限）

- **Privacy Policy URL**：`https://lingcang728.github.io/InkLeaf-EPUB-Reader/privacy.html`
- **Homepage URL**：`https://lingcang728.github.io/InkLeaf-EPUB-Reader/`
- **Support URL**：`https://github.com/lingcang728/InkLeaf-EPUB-Reader/issues`

### Single Purpose Description（单一用途说明）
```text
InkLeaf Reader opens and focuses the local-first InkLeaf EPUB bookshelf and dark-mode reader inside Chrome so users can read EPUB books as native web DOM alongside Chrome's built-in Ask Gemini side panel.
```

### Permission Justifications
- **`permissions`**：无（已移除 `tabs` 与 `storage`）。
- **`host_permissions` (`https://lingcang728.github.io/InkLeaf-EPUB-Reader/*`)**：
  `Used exclusively to query and focus an already-open InkLeaf Reader tab when the user clicks the toolbar icon, avoiding duplicate tabs without requesting the broad "tabs" permission.`
- **Are you using remote code?**
  - 选 **No**（扩展本身仅包含本地打包的 `background.js`，不执行远程注入代码）。
- **Data Usage Certification（数据收集勾选）**：
  - 全部选 **不收集任何用户数据**，勾选三项合规承诺声明（不出售、不用于无关用途、不用于信用评估）。

---

## 3. 商店图片素材清单（全部在 `store-assets/` 目录，像素级达标）

- 商店图标 (`128×128` PNG，96×96 + 16px 透明安全边距)：`store-assets/store-icon-128.png`
- 展示截图 1 (`1280×800` 24-bit PNG)：`store-assets/screenshot-1-gemini-reader.png`
- 展示截图 2 (`1280×800` 24-bit PNG)：`store-assets/screenshot-2-bookshelf.png`
- 展示截图 3 (`1280×800` 24-bit PNG)：`store-assets/screenshot-3-folder-import.png`
- 展示截图 4 (`1280×800` 24-bit PNG)：`store-assets/screenshot-4-bookmarks-jump.png`
- 搜索推荐小图 (`440×280` 24-bit PNG)：`store-assets/promo-small-440x280.png`
