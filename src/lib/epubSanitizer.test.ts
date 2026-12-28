import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseContainerXml,
  parseNavToc,
  parseNcxToc,
  parseOpfXml,
  resolveEpubPath,
  sanitizeEpubHtml,
  sanitizeInlineStyle,
} from './epubSanitizer';

test('resolveEpubPath resolves sibling, nested, and parent relative paths', () => {
  assert.equal(resolveEpubPath('OEBPS/content.opf', 'text/ch1.xhtml'), 'OEBPS/text/ch1.xhtml');
  assert.equal(resolveEpubPath('OEBPS/text/ch1.xhtml', '../images/fig1.png'), 'OEBPS/images/fig1.png');
  assert.equal(resolveEpubPath('OEBPS/text/ch1.xhtml', 'ch2.xhtml#sec-2'), 'OEBPS/text/ch2.xhtml');
});

test('parseContainerXml extracts rootfile OPF path', () => {
  const xml = `<?xml version="1.0"?>
    <container version="1.0">
      <rootfiles>
        <rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/>
      </rootfiles>
    </container>`;
  assert.equal(parseContainerXml(xml), 'OEBPS/package.opf');
});

test('parseOpfXml extracts metadata, manifest, spine order, and nav href', () => {
  const opf = `<?xml version="1.0"?>
    <package version="3.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>置身事内</dc:title>
        <dc:creator>兰小欢</dc:creator>
        <dc:language>zh-CN</dc:language>
      </metadata>
      <manifest>
        <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
        <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine>
        <itemref idref="c1"/>
        <itemref idref="c2"/>
      </spine>
    </package>`;
  const parsed = parseOpfXml(opf);
  assert.equal(parsed.title, '置身事内');
  assert.equal(parsed.author, '兰小欢');
  assert.equal(parsed.navHref, 'nav.xhtml');
  assert.deepEqual(parsed.spineIds, ['c1', 'c2']);
});

test('parseNavToc and parseNcxToc preserve nesting depth', () => {
  const nav = `<nav epub:type="toc"><ol>
    <li><a href="ch1.xhtml">第一章</a>
      <ol><li><a href="ch1.xhtml#s1">1.1 引言</a></li></ol>
    </li>
    <li><a href="ch2.xhtml">第二章</a></li>
  </ol></nav>`;
  const navItems = parseNavToc(nav);
  assert.equal(navItems.length, 3);
  assert.equal(navItems[0].depth, 0);
  assert.equal(navItems[1].depth, 1);
  assert.equal(navItems[2].label, '第二章');

  const ncx = `<ncx><navMap>
    <navPoint id="p1"><navLabel><text>序言</text></navLabel><content src="preface.xhtml"/></navPoint>
    <navPoint id="p2"><navLabel><text>正文</text></navLabel><content src="body.xhtml"/>
      <navPoint id="p2-1"><navLabel><text>子节</text></navLabel><content src="body.xhtml#sub"/></navPoint>
    </navPoint>
  </navMap></ncx>`;
  const ncxItems = parseNcxToc(ncx);
  assert.equal(ncxItems.length, 3);
  assert.equal(ncxItems[2].depth, 1);
  assert.equal(ncxItems[2].href, 'body.xhtml#sub');
});

test('sanitizeInlineStyle strips hardcoded light colors and fixed widths', () => {
  const cleaned = sanitizeInlineStyle(
    'color: #000000; background-color: #fff; width: 900px; text-align: center; font-weight: 600;',
  );
  assert.equal(cleaned, 'text-align: center; font-weight: 600');
});

test('sanitizeEpubHtml strips scripts/handlers, rewrites images, and injects data-block-id anchors', () => {
  const raw = `<html><body>
    <script>alert(1)</script>
    <h1 style="color: black;" onclick="evil()">标题一</h1>
    <p style="background: white; color: #111;">正文段落</p>
    <img src="../img/a.png" />
    <a href="javascript:void(0)">bad</a>
  </body></html>`;
  const result = sanitizeEpubHtml(raw, 2, (src) =>
    src === '../img/a.png' ? 'blob:resolved-a' : undefined,
  );
  assert.ok(!result.html.includes('<script'));
  assert.ok(!result.html.includes('onclick'));
  assert.ok(!result.html.includes('color: black'));
  assert.ok(!result.html.includes('background: white'));
  assert.ok(!result.html.includes('javascript:'));
  assert.ok(result.html.includes('src="blob:resolved-a"'));
  assert.ok(result.html.includes('data-block-id="ch2-b0"'));
  assert.ok(result.html.includes('data-block-id="ch2-b1"'));
  assert.equal(result.firstHeading, '标题一');
});
