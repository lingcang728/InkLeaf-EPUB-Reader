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
- **English (128 chars)**：
  `Local dark EPUB reader & quick-jump shelf popup built for Chrome Ask Gemini, with full-book search, highlights & Markdown notes.`
- **中文 (简体)**：
  `纯本地深色 EPUB 书架与阅读器（含工具栏迷你书架快跳），原生 DOM 兼容 Chrome Ask Gemini 划词与截图问答，支持全书搜索、高亮与笔记导出。`

### 中文详细描述（填入 Chrome 商店 `中文 (简体)` 本地化页签）
```text
墨叶阅读（InkLeaf Reader）是一款专为配合 Chrome 右侧 Ask Gemini 侧栏打造的纯本地深色 EPUB 书架、工具栏迷你快跳书架与阅读器。

为什么选择墨叶阅读？
传统 Chrome EPUB 插件运行在 chrome-extension:// 或 file:// 协议下，打开 Chrome 右侧 Ask Gemini 时会报错「This tab can't be read」。墨叶阅读通过轻量离线 HTTPS 原生 DOM 壳页彻底解决该限制，无需启动任何本地服务，100% 电子书、高亮与笔记均保存在本地浏览器，绝不上传。

核心特性：
• 工具栏迷你书架弹窗：在任意网页点击 InkLeaf 图标，即可查看最近在读进度、搜索本地书架与高亮笔记，一键直达对应章节与段落。
• 为 Chrome Ask Gemini 共读打造：原生顶层 DOM 渲染（无 iframe 沙箱）；正文划词自动弹出工具条，支持 4 色持久高亮、多行可编辑笔记、以及一键带《书名 · 章节》出处复制给 Gemini。
• 全书流式搜索 & 脚注返回栈：不占内存按章搜索全书关键词并高亮直达；点脚注（含 linear="no" 附录）或目录跳转后一键「返回上一位置」。
• 温润深色/暖纸护眼 + 深度 EPUB 兼容：提供深色、暖纸（Sepia）、浅色、跟随系统 4 种主题，支持黑体/宋体、全局字号、行距与版心调节；兼容老旧 GBK/GB18030 中文 EPUB、div 排版章节、行内公式小图，以及深色模式下的黑线 SVG/图表反色与灯箱查看。
• 百本文件夹书库 + 一键备份还原：递归扫描整个文件夹并自动保留子目录分类，支持状态筛选、排序、批量删除，一键导出 Markdown 笔记与 JSON 全库进度/笔记备份。
• 极简权限 + 离线可用：仅申请 storage 与单域名同步权限，不碰任何其他网站与浏览历史，支持中英双语与离线阅读。
```

### Detailed Description（详细描述）
```text
InkLeaf Reader is a fast, free, local-first dark EPUB bookshelf, toolbar Mini-Bookshelf popup, and reader built specifically for reading alongside Chrome's Ask Gemini side panel.

WHY INKLEAF READER?
Standard Chrome EPUB extensions run on chrome-extension:// or file:// URLs, causing Chrome's Ask Gemini sidebar to show "This tab can't be read". InkLeaf Reader renders books in clean, top-level native DOM on an offline-capable HTTPS shell — zero local server needed — while keeping 100% of your EPUB files, highlights, and notes locally in your browser.

KEY FEATURES
• Toolbar Mini-Bookshelf Popup: Click the InkLeaf icon from any Chrome tab to view recently read books and reading progress, search your local library or saved notes, and jump straight to the exact chapter or highlight.
• Built for Chrome Ask Gemini Co-Reading: Top-level native DOM works cleanly with Ask Gemini page reading, text selection, and screenshots. Highlight passages in 4 calm colors, write multi-line notes, or copy selected text with clean book & chapter citations directly into Ask Gemini.
• Full-Book Search & Reading Return Stack: Stream-search keywords across every chapter with low RAM usage. Jump to footnotes (including non-linear appendices) or TOC entries and return to your previous spot in one click.
• Calm Typography & Real-World EPUB Support: Dark, Warm Sepia, Light, and System themes; Sans/Serif fonts; global font size, line spacing, and page width controls. Handles legacy GBK/GB18030 EPUBs, DIV-based chapters, inline formula images, and dark-mode vector diagrams (auto-adapted SVG + diagram invert/lightbox viewer).
• 100+ Book Folder Library & One-Click Backup: Import entire folders while preserving subfolder categories, filter by reading status, batch manage, export Markdown notes (Obsidian-ready), and back up/restore progress and notes as JSON.
• Privacy First & Offline Ready: Zero uploads, zero tracking, zero ads. Works offline after first load with instant English / Chinese switching.
```

---

## 2. 隐私与权限声明（Privacy Tab — 极简零高危权限）

- **Privacy Policy URL**：`https://lingcang728.github.io/InkLeaf-EPUB-Reader/privacy.html`
- **Homepage URL**：`https://lingcang728.github.io/InkLeaf-EPUB-Reader/`
- **Support URL**：`https://github.com/lingcang728/InkLeaf-EPUB-Reader/issues`

### Single Purpose Description（单一用途说明）
```text
InkLeaf Reader provides a local-first EPUB Mini-Bookshelf toolbar popup and native-DOM reader tab so Chrome users can browse recent books, search saved highlights/notes, and read EPUBs alongside Chrome's Ask Gemini side panel.
```

### Permission Justifications
- **`storage`**：
  `Stores a lightweight local summary of the user's bookshelf (book titles, reading progress percentages, and recent saved notes — never EPUB files) inside chrome.storage.local so the toolbar Mini-Bookshelf popup works instantly from any Chrome tab.`
- **`host_permissions` & single-origin `content_scripts` (`https://lingcang728.github.io/InkLeaf-EPUB-Reader/*`)**：
  `Runs exclusively on InkLeaf Reader's own page to sync the lightweight local bookshelf summary to the toolbar popup and focus/deep-link an already-open InkLeaf Reader tab without requesting the broad "tabs" permission or accessing any other website.`
- **Are you using remote code?**
  - 选 **No**（扩展内全部脚本均为本地打包的 `background.js`、`sync.js`、`popup.js`，不加载或执行远程代码）。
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
