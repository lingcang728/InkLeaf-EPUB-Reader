# InkLeaf Reader（墨叶阅读）

纯本地、离线可用的深色 EPUB 书架与阅读器，专为配合 Chrome 右侧 **Ask Gemini** 侧栏共读而设计。

**在线直接打开**：https://lingcang728.github.io/InkLeaf-EPUB-Reader/

## 为什么做这个

传统 Chrome EPUB 扩展运行在 `chrome-extension://` 或 `file://` 页面，打开右侧 Ask Gemini 会报错 `This tab can't be read`。InkLeaf 采用「离线 HTTPS 原生 DOM 阅读器（`docs/`）+ 工具栏迷你书架 MV3 扩展（`chrome-extension/`）」架构：

- **原生顶层 DOM + Ask Gemini 共读流**：无 `iframe` / `canvas` 隔离，Ask Gemini 可直接读正文与截屏框选；正文划词自动弹出轻量工具条，支持 **4 色持久高亮、多行可编辑笔记、以及一键带《书名 · 章节》出处复制给 Gemini**，整书笔记可一键导出为 Obsidian 友好的 Markdown（`.md`）。
- **全书流式搜索与阅读定位栈**：支持按章流式全文搜索并高亮定位；支持点击脚注（含 `linear="no"` 附录）后一键「↩ 返回上一位置」及浏览器后退键接管；`ResizeObserver` 侧栏挤压不跳行。
- **老旧与技术类 EPUB 深度兼容**：自动解码 GBK/GB18030 老旧中文 ZIP 文件名与非 UTF-8 章节，识别 `META-INF/encryption.xml` DRM 加密书，兼容 `<div>` 排版章节锚点、行内公式/生僻字小图不断句，并自动适配深色模式下的黑线 SVG 与图表反色/灯箱查看。
- **精细排版与真实进度**：全局记住字号、提供深色 / 暖纸（Sepia）/ 浅色 / 系统 4 种主题与黑体/宋体、行距、版心宽度调节；按章节字节权重计算真实进度与剩余阅读时间。
- **百本大书库 + 一键备份还原**：流式低内存导入整个文件夹并自动保留子目录作为分类筛选，支持按状态（在读/未读/已读）筛选、排序、批量删除，以及一键导出/合并恢复 JSON 备份（进度 + 高亮 + 笔记 + 偏好）与空间占用查看。
- **工具栏迷你书架扩展 + 离线 PWA**：扩展仅申请 `storage` 与单域名权限，点工具栏图标即可在任意网页查看最近在读进度、搜索书架与笔记并一键直达章节；首次加载后断网照常可用。

## 使用方式

### 方式一：直接用网页版（推荐，无需装扩展）
在正常 Chrome 标签页打开 https://lingcang728.github.io/InkLeaf-EPUB-Reader/ ，拖入任意 `.epub` 文件或整个电子书文件夹即可阅读，随时在右侧打开 Chrome Ask Gemini 共读；也可安装为离线 PWA 桌面应用。

### 方式二：安装 Chrome 扩展（工具栏迷你书架）
1. 运行 `npm run pack` 生成 `dist/inkleaf-reader-cws.zip`（或直接使用 `chrome-extension/` 目录）。
2. 在 Chrome 打开 `chrome://extensions/`，开启右上角「开发者模式」。
3. 点击「加载已解压的扩展程序」，选中 `chrome-extension/` 文件夹。
4. 在任意网页点击工具栏上的 InkLeaf 图标，即可呼出迷你书架查看最近进度、搜索笔记并一键跳入对应章节。

## 目录结构

```text
docs/                  # GitHub Pages 静态离线书架与阅读器（零构建原生 ES 模块）
  ├── index.html       # 书架 + 阅读器主壳页
  ├── app.css          # 深色/暖纸/浅色视觉与响应式排版
  ├── app.js           # 视图编排、备份恢复与扩展深度链接同步
  ├── sw.js            # Network-First 离线 Service Worker
  ├── privacy.html     # 中英双语隐私政策
  ├── icons/           # 192×192 & 512×512 PWA PNG 图标
  └── lib/             # zip / epub / db / i18n / annotations / backup / reader / shelf / importer
chrome-extension/      # Chrome MV3 迷你书架扩展（popup + 单域名本地同步 + 路由）
scripts/               # pack-extension.mjs（零依赖校验与打 CWS 上传包）
tests/                 # Node 原生单元测试 + Playwright 真实浏览器端到端测试（含离线与扩展验证）
store-assets/          # Chrome Web Store 图标、截图与上架文案
```

## 本地开发与验证（零第三方依赖）

要求：Node.js 22+（测试端到端需本机 Python Playwright）。

```bash
# 运行核心引擎、备份、PWA 与扩展单元测试
npm run test:unit

# 校验并打包 Chrome Web Store 上传包 -> dist/inkleaf-reader-cws.zip
npm run pack

# 运行 Playwright 真实浏览器端到端测试（含离线刷新与扩展弹窗）
npm run test:e2e

# 一次性执行完整门禁（打包 + 单测 + 端到端）
npm run verify
```
