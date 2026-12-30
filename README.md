# InkLeaf Reader（墨叶阅读）

纯本地、离线可用的深色 EPUB 书架与阅读器，专为配合 Chrome 右侧 **Ask Gemini** 侧栏阅读而设计。

**在线直接打开**：https://lingcang728.github.io/InkLeaf-EPUB-Reader/

## 为什么做这个

传统 Chrome EPUB 扩展运行在 `chrome-extension://` 或 `file://` 页面，打开右侧 Ask Gemini 会报错 `This tab can't be read`。InkLeaf 采用「离线 HTTPS 静态阅读器（`docs/`）+ 极薄 Chrome MV3 图标启动器（`chrome-extension/`）」架构：

- **原生顶层 DOM 渲染**：无 `iframe` / `canvas` 隔离，Ask Gemini 可直接读正文、划词提问与截屏框选。
- **侧栏挤压不跳行**：`ResizeObserver` 仅在容器宽度变化时自适应调整栏宽、字号与留白，并按 `data-block-id` 锚点锁定当前段落。
- **低内存流式引擎**：按需 Blob 切片读取 ZIP，按章解析 XHTML 并净化冲突样式与 XSS，支持递归导入整个文件夹上百本 EPUB。
- **100% 本地隐私**：所有电子书、封面、进度与重要位置只存在你的浏览器 IndexedDB，零上传、零追踪、零广告；扩展仅申请单域名聚焦权限，不申请 `tabs` 或全网权限。
- **离线 PWA + 中英双语**：首次加载后断网可用，顶栏一键切换中/英、深色/系统/浅色与黑体/宋体。

## 使用方式

### 方式一：直接用网页版（推荐，无需装扩展）
打开 https://lingcang728.github.io/InkLeaf-EPUB-Reader/ ，拖入任意 `.epub` 文件或整个电子书文件夹即可阅读；也可在 Chrome 地址栏安装为 PWA 桌面应用。

### 方式二：安装 Chrome 扩展
1. 运行 `npm run pack` 生成 `dist/inkleaf-reader-cws.zip`（或直接使用 `chrome-extension/` 目录）。
2. 在 Chrome 打开 `chrome://extensions/`，开启右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」，选中 `chrome-extension/` 文件夹。
4. 点击工具栏上的 InkLeaf 图标即可打开或聚焦你的本地书架。

## 目录结构

```text
docs/                  # GitHub Pages 静态离线书架与阅读器（零构建原生 ES 模块）
  ├── index.html       # 书架 + 阅读器主壳页
  ├── app.css          # 深/浅色温润视觉与响应式排版
  ├── app.js           # 书架、批量导入与视图编排
  ├── sw.js            # Network-First 离线 Service Worker
  ├── privacy.html     # 中英双语隐私政策
  └── lib/             # zip.js / epub.js / db.js / i18n.js / reader.js
chrome-extension/      # Chrome MV3 极简启动器扩展（唯一源码真相源）
scripts/               # pack-extension.mjs（零依赖校验与打 CWS 上传包）
tests/                 # Node 原生单元测试 + Playwright 真实浏览器端到端测试
store-assets/          # Chrome Web Store 图标、截图与上架文案
```

## 本地开发与验证（零第三方依赖）

要求：Node.js 22+（测试端到端需本机 Python Playwright）。

```bash
# 运行核心引擎与扩展单元测试
npm run test:unit

# 校验并打包 Chrome Web Store 上传包 -> dist/inkleaf-reader-cws.zip
npm run pack

# 运行 Playwright 真实浏览器端到端测试
npm run test:e2e

# 一次性执行完整门禁（打包 + 单测 + 端到端）
npm run verify
```
