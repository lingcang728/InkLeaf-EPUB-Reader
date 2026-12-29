# Chrome Web Store 上架填表资料（InkLeaf Reader v1.0.0）

直接复制下面各字段填入 Chrome Web Store Developer Dashboard（https://chrome.google.com/webstore/devconsole）。

---

## 1. 基本信息（Store Listing — 支持 English + 中文简体双语本地化）

- **Extension Package（上传包）**：`inkleaf-reader-cws.zip`（内置 `_locales/en` 和 `_locales/zh_CN`，上传后 Chrome 商店后台会自动开放 `English` 和 `中文 (简体)` 两套本地化页面！）
- **English Name（默认英文名）**：`InkLeaf Reader`（短名：`InkLeaf`）
- **中文名称（简体中文本地化）**：`墨叶阅读 · InkLeaf Reader`（短名：`墨叶阅读`）
- **Category（分类）**：`Productivity`（效率工具）
- **Pricing / Monetization**：
  - 商店发布本身选择 Free；
  - **等你填好 Gumroad `productId` 开启 $4.99 买断收费时**，务必勾选 **「This item contains in-app purchases」**，并在中英文简介中保留下面的定价说明。
  - 若首版暂未开启 Gumroad，先不勾选应用内购买，等开启收费时同步勾选即可。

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
• 温润深色护眼阅读：默认墨炭暖纸深色模式（支持跟随系统 / 浅色），自动净化 EPUB 冲突的白底黑字内联样式。
• 本地书架与精准续读：自动提取封面、展示书架总数、阅读百分比与上次阅读章节，一键继续阅读。
• 重要位置（书签）与章节直达：阅读时一键收藏当前行或划选句，支持在书架直接选任意章节或重要位置开读。
• 一键导入整个文件夹 & 超低内存引擎：支持递归扫描上百本 EPUB 文件夹，按需 Blob 切片读取与按章解压，导入百本也能保持极低内存占用。
• 中英双语 + 离线可用：自动适配浏览器语言并支持顶栏一键切换中/英；PWA 离线缓存，首次加载后断网照常读。

定价说明（透明公开）：
• 免费版：可完整体验任意单本 EPUB 深色阅读与 Chrome Ask Gemini 划词/截屏协同，本地书架支持保存 2 本书、每本最多标记 3 处重要位置。
• Pro 一次性买断（早鸟 $4.99，无订阅）：通过 Gumroad License Key 永久解锁无限本地书架、一键导入整个文件夹（百本流式入库）与无限重要位置。
```

### Detailed Description（详细描述）
```text
InkLeaf Reader is a fast, local-first dark EPUB bookshelf and reader built specifically for reading alongside Chrome's Ask Gemini side panel.

WHY INKLEAF READER?
Standard Chrome EPUB extensions run on chrome-extension:// or file:// URLs, causing Chrome's Ask Gemini sidebar to display "This tab can't be read". InkLeaf Reader solves this cleanly with a lightweight, offline-capable HTTPS reader shell — zero local server required — while keeping 100% of your EPUB files, covers, reading progress, and bookmarks strictly inside your browser's local IndexedDB.

KEY FEATURES
• Seamless Chrome Ask Gemini Compatibility: Chapters render directly in top-level native DOM (no iframe sandbox), so Ask Gemini can read page context, capture selected text, and answer screen selections out of the box.
• Adaptive Split-Screen Reflow: ResizeObserver detects when the right-hand Gemini panel opens or resizes, smoothly adjusting typography and margins while locking your exact reading paragraph so you never lose your place.
• Calm Dark Reading: Defaults to an eye-friendly matte dark theme (with System and Light modes) and automatically strips harsh publisher inline white backgrounds and black text styles.
• Local Bookshelf & Progress Tracking: Displays book covers, total book count, reading percentage, last-read chapter, and quick "Continue Reading" resume.
• Important Spots (Bookmarks) & Chapter Jump: Save any paragraph or highlighted passage as an Important Spot, and jump straight to any chapter or bookmark directly from the bookshelf.
• Whole-Folder Import & Ultra-Low Memory Engine: Drop or select an entire folder of 100+ EPUBs. On-demand Blob-sliced ZIP parsing and lazy per-chapter decoding keep browser RAM minimal even with huge libraries.
• Offline Ready (PWA): Works offline after the first load.

PRICING (TRANSPARENT DISCLOSURE)
• Free Tier: Read any single EPUB in dark mode with full Chrome Ask Gemini compatibility, store up to 2 books on your local bookshelf, and save up to 3 Important Spots per book.
• InkLeaf Reader Pro (One-Time Purchase — Early Bird $4.99, no subscription): Unlocks unlimited local bookshelf capacity, one-click whole-folder recursive batch import, and unlimited Important Spots via a Gumroad license key.

PRIVACY FIRST
Zero book uploads. Zero tracking. Zero ads. All EPUB files stay 100% local in your browser.
```

---

## 2. 隐私与权限声明（Privacy Tab — 审核必看，直接照填）

- **Privacy Policy URL**：`https://lingcang728.github.io/InkLeaf-EPUB-Reader/privacy.html`
- **Homepage URL**：`https://lingcang728.github.io/InkLeaf-EPUB-Reader/`
- **Support URL**：`https://github.com/lingcang728/InkLeaf-EPUB-Reader/issues`

### Single Purpose Description（单一用途说明）
```text
InkLeaf Reader provides a local-first EPUB bookshelf and dark-mode reader inside Chrome that renders EPUB books as native web DOM so users can read and use Chrome's built-in Ask Gemini side panel seamlessly.
```

### Permission Justifications（逐条权限理由）
- **`tabs`**:
  `Used to focus an existing InkLeaf Reader tab instead of opening duplicates when clicking the toolbar icon, and to detect when a user opens a .epub URL so it can be bridged directly into InkLeaf Reader.`
- **`storage`**:
  `Used exclusively to cache the user's optional Gumroad Pro license verification state locally in chrome.storage.local so Pro features remain unlocked offline.`
- **`host_permissions` (`file:///*.epub`, `http://*/*.epub`, `https://*/*.epub`, `https://lingcang728.github.io/InkLeaf-EPUB-Reader/*`, `https://api.gumroad.com/*`)**:
  `1) Reader page host: injects bridge.js to transfer opened local/web .epub files into the hosted local-first reader shell. 2) .epub URL patterns: lets the user drag or click .epub files and open them directly in InkLeaf Reader. 3) api.gumroad.com: verifies optional one-time Pro license keys entered by the user.`
- **Are you using remote code?**
  - 选 **No**（扩展本身所有 JS/CSS 全部本地打包在 ZIP 中，不执行远程注入代码）。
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

---

## 4. 如何开启 Gumroad $4.99 买断收款（随时 1 分钟切开）

1. 登录你的 Gumroad 后台 → 新建 Digital Product，名称 `InkLeaf Reader Pro (Lifetime)`，定价 `$4.99`（后续随时可涨到 `$6.99` / `$9.99`）。
2. 在商品 Settings 里勾选开启 **Generate a unique license key per sale**，复制页面上的 **Product ID** 和商品购买链接。
3. 打开仓库里的 `docs/app.js` 顶部 `PRO_CONFIG`，把 `gumroadProductId` 和 `gumroadCheckoutUrl` 填进去后 `git push origin main` 即可秒生效（**无需重新提交 Chrome 扩展审核**！）。
4. 同步在 Chrome Web Store 开发者后台勾选「Contains in-app purchases」保存即可。
