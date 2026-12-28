import JSZip from 'jszip';

const DIAGRAM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 320" width="760" height="320">
  <rect width="760" height="320" rx="10" fill="#131418" stroke="#2c2f36" stroke-width="1.5"/>
  <text x="32" y="42" fill="#e4e4e7" font-family="system-ui, sans-serif" font-size="16" font-weight="600">Chrome 侧栏协作阅读架构（原生 DOM 渲染）</text>
  <rect x="32" y="68" width="420" height="218" rx="8" fill="#0b0b0d" stroke="#3b82f6" stroke-opacity="0.45" stroke-width="1.5"/>
  <text x="52" y="98" fill="#93c5fd" font-family="system-ui, sans-serif" font-size="13" font-weight="600">左侧：EPUB 原生 DOM 视口（自适应挤压）</text>
  <rect x="52" y="114" width="380" height="36" rx="5" fill="#18191e"/>
  <text x="66" y="137" fill="#d4d4d8" font-family="system-ui, sans-serif" font-size="12">1. 直接写入主文档 DOM，无 iframe 沙箱隔离</text>
  <rect x="52" y="160" width="380" height="36" rx="5" fill="#18191e"/>
  <text x="66" y="183" fill="#d4d4d8" font-family="system-ui, sans-serif" font-size="12">2. ResizeObserver + 段落锚点锁定，窄屏不跳行</text>
  <rect x="52" y="206" width="380" height="36" rx="5" fill="#18191e"/>
  <text x="66" y="229" fill="#d4d4d8" font-family="system-ui, sans-serif" font-size="12">3. 自动检测 prefers-color-scheme 并净化内联白底</text>
  <text x="52" y="268" fill="#71717a" font-family="monospace" font-size="11">window.getSelection() -> 直接带入右侧上下文</text>

  <path d="M462 177 L496 177" stroke="#60a5fa" stroke-width="2" stroke-dasharray="4 3"/>
  <polygon points="496,172 506,177 496,182" fill="#60a5fa"/>

  <rect x="514" y="68" width="214" height="218" rx="8" fill="#18191d" stroke="#3f3f46" stroke-width="1.5"/>
  <text x="534" y="98" fill="#f4f4f5" font-family="system-ui, sans-serif" font-size="13" font-weight="600">右侧：Chrome Ask Gemini</text>
  <rect x="534" y="118" width="174" height="64" rx="6" fill="#202127" stroke="#32343d"/>
  <text x="546" y="142" fill="#e4e4e7" font-family="system-ui, sans-serif" font-size="12">Select from screen</text>
  <text x="546" y="164" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="11">框选图表，直接解释内容</text>
  <rect x="534" y="196" width="174" height="64" rx="6" fill="#202127" stroke="#32343d"/>
  <text x="546" y="220" fill="#e4e4e7" font-family="system-ui, sans-serif" font-size="12">划词上下文联动</text>
  <text x="546" y="242" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="11">选中左文，右侧自动捕获</text>
</svg>`;

const CHAPTERS = [
  {
    id: 'ch1',
    file: 'ch1.xhtml',
    title: '楔子：为什么要在 Chrome 里直接打开 EPUB',
    body: `
      <h1>楔子：为什么要在 Chrome 里直接打开 EPUB</h1>
      <p style="color: #000000; background-color: #ffffff;">在浏览器里阅读长文和电子书，最令人着迷的工作流并不是把书关进一个孤立的桌面阅读器，而是让文字就停留在 Chrome 的原生标签页里。左侧是沉静、高对比度的深色正文，右侧随时可以唤出 Chrome 内置的 Ask Gemini 侧栏——遇到晦涩段落随手划词，上下文瞬间带入对话；遇到复杂配图，直接用 Select from screen 框选截图提问。</p>
      <blockquote>
        <p>大多数网页 EPUB 阅读器之所以无法与浏览器原生侧栏良好配合，核心原因在于它们把章节塞进了受限的 <code>&lt;iframe&gt;</code> 或 <code>&lt;canvas&gt;</code> 中，切断了主文档的选区上下文。</p>
      </blockquote>
      <p>InkLeaf 的最小原型只专注做好一件事：在 Chrome 中以纯本地、原生 DOM 的方式直接打开 <code>.epub</code> 文件。你可以像读普通网页一样自由划词选中任何一段文字，也可以直接点击右上角「打开 EPUB」或将本地电子书拖进窗口立即试读。</p>
      <h2>深色模式与样式净化</h2>
      <p>很多出版商导出的 EPUB 在段落上写死了 <code>color: #000000</code> 或 <code>background: #ffffff</code>。如果阅读器只简单改掉页面背景，就会出现刺眼的白底块或黑字融进黑底的灾难。本原型在解析 XHTML 时会自动剥离冲突的内联颜色与固定像素宽度，并持续监听系统的 <code>prefers-color-scheme: dark</code> 变化。</p>
      <p>你可以现在试着用鼠标划选上面任意一句话，或者点击工具栏中的「分屏模拟」拖拽右侧边界，观察当右侧 Ask Gemini 面板向左挤压时，正文如何平滑缩放、换行并锁定当前阅读行。</p>
    `,
  },
  {
    id: 'ch2',
    file: 'ch2.xhtml',
    title: '第一章：侧栏挤压下的自适应重排与锚点锁定',
    body: `
      <h1>第一章：侧栏挤压下的自适应重排与锚点锁定</h1>
      <p>全屏独处阅读时，视口宽度往往超过 1400px，我们需要克制的栏宽（约 760px–860px）与舒展的留白，让视线不必频繁长距离往返。但当你按下快捷键唤出 Chrome 右侧的 Ask Gemini 面板时，一切都在毫秒间改变了：面板会瞬间吃掉右侧 360px 到 520px 的空间。</p>
      <figure>
        <img src="images/architecture.svg" alt="Chrome 侧栏协作阅读架构示意图：左侧自适应 EPUB 原生 DOM 与右侧 Ask Gemini 联动" />
        <figcaption>图 1-1：原生 DOM 渲染与右侧 Ask Gemini 侧栏挤压协同示意图（支持截图问答测试）</figcaption>
      </figure>
      <h2>三档空间自适应策略</h2>
      <p>通过 <code>ResizeObserver</code> 实时测量阅读容器的真实可用宽度（而非只依赖整窗断点），页面会在三种布局档位间无感过渡：</p>
      <ul>
        <li><strong>宽屏独享（≥ 1020px）</strong>：采用约 860px 最佳阅读栏宽，目录侧栏可优雅停靠在左侧，不遮挡正文。</li>
        <li><strong>分屏协作（620px – 1019px）</strong>：右侧 Ask Gemini 展开时的典型宽度。左侧目录自动退化为悬浮抽屉把空间全部还给正文，水平边距按比例收窄，标题字号温和缩放。</li>
        <li><strong>紧凑窄栏（&lt; 620px）</strong>：当右侧对话栏拉得很宽时，工具栏自动折叠次要文案保持单行不换行，正文字号微调以保证每行仍维持 20–26 个汉字的舒适节奏。</li>
      </ul>
      <h2>为什么挤压时不会「跳丢」阅读位置？</h2>
      <p>普通网页在宽度骤减时，上方所有段落都会折行变高，导致当前视口里的文字被顶出屏幕下方，读者不得不重新翻找刚才读到哪一句。InkLeaf 为每一个段落与标题注入了稳定的 <code>data-block-id</code> 锚点：在宽度变化触发重排的一瞬间，阅读器会记录视口顶部阅读线命中的段落及内部比例，重排完成后立即把滚动条精确回位到同一行。</p>
    `,
  },
  {
    id: 'ch3',
    file: 'ch3.xhtml',
    title: '第二章：真实 EPUB 排版与图文表格压力测试',
    body: `
      <h1>第二章：真实 EPUB 排版与图文表格压力测试</h1>
      <p>一本真实的非虚构或技术类 EPUB 通常混排着中文、英文专有名词、数据对比表以及代码片段。如果窄屏下表格撑爆容器，就会出现烦人的横向滚动条，彻底破坏阅读沉浸感。</p>
      <table>
        <thead>
          <tr>
            <th>视口状态</th>
            <th>可用阅读宽度</th>
            <th>目录呈现方式</th>
            <th>基准字号 / 行高</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>全屏阅读（默认）</td>
            <td>1440px (100%)</td>
            <td>可停靠侧栏</td>
            <td>17.5px / 1.84</td>
          </tr>
          <tr>
            <td>开启 Ask Gemini</td>
            <td>920px (~64%)</td>
            <td>自动切换悬浮抽屉</td>
            <td>16.5px / 1.78</td>
          </tr>
          <tr>
            <td>宽侧栏深度对话</td>
            <td>540px (~38%)</td>
            <td>悬浮抽屉 + 紧凑顶栏</td>
            <td>15.75px / 1.70</td>
          </tr>
        </tbody>
      </table>
      <h2>中英混排与代码块折行</h2>
      <p>In technical monographs, long inline identifiers such as <code>window.matchMedia('(prefers-color-scheme: dark)')</code> or <code>DecompressionStream('deflate-raw')</code> frequently overflow narrow columns unless explicit wrapping and scrollable code blocks are enforced.</p>
      <pre><code>// Live dark-mode detection inside the Chrome Extension
const media = window.matchMedia('(prefers-color-scheme: dark)');
const syncTheme = () => {
  document.documentElement.classList.toggle('dark', media.matches);
};
media.addEventListener('change', syncTheme);</code></pre>
      <p>表格与代码块在窄栏状态下会各自保持独立可控的局部滚动，绝对不会把整页正文撑出横向滚动条。</p>
    `,
  },
  {
    id: 'ch4',
    file: 'ch4.xhtml',
    title: '第三章：如何作为 Chrome 插件本地加载试玩',
    body: `
      <h1>第三章：如何作为 Chrome 插件本地加载试玩</h1>
      <p>既然你的目标是把这套体验直接搬进自己的 Chrome 浏览器，去配合真实的 Ask Gemini 侧栏使用，我们把这套精简的 EPUB 阅读内核打包成了零外部依赖的 Manifest V3 插件。</p>
      <blockquote>
        <p>插件内部使用浏览器原生的 <code>DecompressionStream('deflate-raw')</code> 直接在本地解压 EPUB，不上传任何文件到云端，也不依赖外部 CDN 脚本，打开速度接近原生页面。</p>
      </blockquote>
      <h2>四步安装到 Chrome</h2>
      <ol>
        <li>点击顶部工具栏右侧的「导出插件」，下载 <code>inkleaf-chrome-epub-extension.zip</code> 并解压到本地文件夹。</li>
        <li>在 Chrome 地址栏打开 <code>chrome://extensions/</code>，打开右上角的「开发者模式」。</li>
        <li>点击「加载已解压的扩展程序」，选择刚才解压出来的文件夹。</li>
        <li>点击该扩展的「详情」，开启「允许访问文件网址」——此后你可以直接把本地 <code>.epub</code> 文件拖进 Chrome 标签页，或点击扩展图标随时打开。</li>
      </ol>
      <p>现在你就可以直接在左侧深色阅读，右侧唤出 Chrome 的 Ask Gemini，选中文字提问或截屏发问，亲自验证这套工作流是否顺手。</p>
    `,
  },
];

/**
 * Generates a valid, spec-compliant EPUB 3 binary in memory so the reader boots
 * through the exact same real EPUB parser pipeline as user-uploaded .epub files.
 */
export async function buildSampleEpubBuffer(): Promise<Uint8Array> {
  const zip = new JSZip();

  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  zip.file('OEBPS/images/architecture.svg', DIAGRAM_SVG);

  const manifestItems = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="img-arch" href="images/architecture.svg" media-type="image/svg+xml"/>`,
    ...CHAPTERS.map(
      (ch) => `<item id="${ch.id}" href="${ch.file}" media-type="application/xhtml+xml"/>`,
    ),
  ].join('\n    ');

  const spineItems = CHAPTERS.map((ch) => `<itemref idref="${ch.id}"/>`).join('\n    ');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">inkleaf-sample-epub-2026</dc:identifier>
    <dc:title>置身长文 · Chrome EPUB 深色阅读原型</dc:title>
    <dc:creator>InkLeaf Prototype</dc:creator>
    <dc:language>zh-CN</dc:language>
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine>
    ${spineItems}
  </spine>
</package>`,
  );

  const navList = CHAPTERS.map(
    (ch) => `<li><a href="${ch.file}">${ch.title}</a></li>`,
  ).join('\n        ');

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">
  <head><title>目录</title></head>
  <body>
    <nav epub:type="toc">
      <ol>
        ${navList}
      </ol>
    </nav>
  </body>
</html>`,
  );

  for (const ch of CHAPTERS) {
    zip.file(
      `OEBPS/${ch.file}`,
      `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">
  <head><title>${ch.title}</title></head>
  <body>
    ${ch.body}
  </body>
</html>`,
    );
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
