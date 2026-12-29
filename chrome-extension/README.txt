InkLeaf EPUB 阅读器（Chrome 零本地服务插件 v0.2.0）
================================================

为什么能直接配合 Chrome 右侧 Ask Gemini？
- Chrome 内置 Gemini 拒绝读取 chrome-extension:// 与 file:// 页面（会报 "This tab can't be read"）。
- 本插件一键打开托管在 HTTPS 上的 InkLeaf 纯静态书架与阅读页（支持 PWA 离线缓存），彻底无需启动任何本地服务。
- 你的所有 EPUB 电子书、书架、阅读进度与重要位置（书签）100% 存储在浏览器本地 IndexedDB 中，绝不上传至任何服务器。
- 正文以原生主文档 DOM 渲染，打开 Chrome 右侧 Gemini 即可直接读取当前页、Select text 划词提问与 Select from screen 截图框选。

核心特性：
1. 本地书架：不限本数，自动提取封面、展示书架总数、每本书的阅读进度百分比与上次阅读章节。
2. 精准续读与自由定位：点开书架即可选择「继续阅读」，或通过「章节/位置」直接选任意目录章节或你标记的「重要位置」开始读。
3. 重要位置（书签）：阅读时一键「★ 标记位置」（划选句子时自动摘录所选文本），随时快速回跳。
4. 深色阅读 + 侧栏自适应：自动净化 EPUB 白底黑字内联样式，ResizeObserver 实时适配右侧 Ask Gemini 挤压并锁定当前阅读段落不跳行。
5. 离线可用：首次打开后 Service Worker 自动缓存页面壳子，断网也能正常打开书架读已导入的 EPUB。

安装步骤（30 秒）：
1. 解压本压缩包到任意固定目录（例如 D:\ChromeExtensions\inkleaf-epub）。
2. 在 Chrome 地址栏打开：chrome://extensions/
3. 打开右上角「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择刚才解压出来的文件夹。
5. （可选）进入插件「详情」开启「允许访问文件网址」，之后直接把本地 .epub 拖到 Chrome 地址栏也能自动导入书架。
6. 点击 Chrome 右上角 InkLeaf 图标即可打开书架并配合右侧 Ask Gemini 使用！
