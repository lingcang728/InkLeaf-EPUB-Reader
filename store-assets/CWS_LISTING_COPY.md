# Chrome Web Store 上架填表资料（InkLeaf Reader v1.0.0）

直接复制下面各字段填入 Chrome Web Store Developer Dashboard（https://chrome.google.com/webstore/devconsole）。

---

## 1. 基本信息（Store Listing）

- **Extension Package（上传包）**：`inkleaf-reader-cws.zip`
- **Name（扩展名称）**：`InkLeaf Reader`
- **Category（分类）**：`Productivity`（效率工具）或 `Lifestyle`
- **Language（默认语言）**：`English (United States)`（可再加 `中文 (简体)` 本地化）
- **Pricing / Monetization**：
  - 商店发布本身选择 Free；
  - **等你填好 Gumroad `productId` 开启 $4.99 买断收费时**，务必勾选 **「This item contains in-app purchases」**，并在简介中保留下面的定价说明。
  - 若首版暂未开启 Gumroad，先不勾选应用内购买，等开启收费时同步勾选即可。

### Summary（简短描述，上限 132 字符）
- **English (128 chars)**：
  `Local-first dark EPUB bookshelf & reader for Chrome. Native DOM rendering works with Ask Gemini text selection & screenshots.`
- **中文**：
  `纯本地深色 EPUB 书架与阅读器，原生 DOM 渲染完美兼容 Chrome 右侧 Ask Gemini 划词与截图问答，支持整文件夹导入。`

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
