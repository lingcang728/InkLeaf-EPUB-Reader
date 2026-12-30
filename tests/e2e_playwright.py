"""End-to-end Playwright verification for InkLeaf Reader (docs/ hosted PWA)."""

import http.server
import io
import json
import os
import socketserver
import sys
import tempfile
import threading
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO_DIR = Path(__file__).resolve().parent.parent
DOCS_DIR = REPO_DIR / "docs"


def make_test_epub(
    path: Path,
    title: str = "测试长文：极简主义与第一性原理",
    author: str = "Test Author",
    body_extra: str = "",
    para_count: int = 36,
) -> None:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        z.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0"?><container version="1.0" '
            'xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
            '<rootfiles><rootfile full-path="OEBPS/content.opf" '
            'media-type="application/oebps-package+xml"/></rootfiles></container>',
        )
        z.writestr(
            "OEBPS/content.opf",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>{title}</dc:title>
    <dc:creator>{author}</dc:creator>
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
</package>""",
        )
        z.writestr(
            "OEBPS/nav.xhtml",
            """<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<body><nav epub:type="toc"><ol>
  <li><a href="ch1.xhtml">第一章 缘起与测试</a></li>
  <li><a href="ch2.xhtml">第二章 深入验证</a></li>
</ol></nav></body></html>""",
        )
        paras = "\n".join(
            f'<p style="color:#000;background:#fff;text-align:center;">第 {i} 段：'
            f"原生 DOM 阅读器正文测试段落，用于验证滚动、书签、重排与深色样式净化。"
            f" Paragraph {i} for reflow and selection checks.</p>"
            for i in range(1, para_count + 1)
        )
        z.writestr(
            "OEBPS/ch1.xhtml",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <h1>第一章 缘起与测试</h1>
  {body_extra}
  {paras}
</body></html>""",
        )
        z.writestr(
            "OEBPS/ch2.xhtml",
            """<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <h1>第二章 深入验证</h1>
  <p>Second chapter text for navigation checks.</p>
</body></html>""",
        )
    path.write_bytes(buf.getvalue())


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DOCS_DIR), **kwargs)

    def log_message(self, format, *args):
        pass


def start_static_server():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def assert_header_clean(page, label: str) -> None:
    res = page.evaluate(
        """() => {
            const header = document.querySelector('#shelf-view:not([hidden]) .shelf-header, #reader-view:not([hidden]) .toolbar');
            const hOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
            const issues = [];
            if (header) {
                const hr = header.getBoundingClientRect();
                const items = Array.from(header.querySelectorAll('button, label, input, .brand-name, .count-pill, .book-title'))
                    .filter(el => {
                        const s = getComputedStyle(el);
                        return !el.hidden && s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
                    });
                for (const el of items) {
                    const r = el.getBoundingClientRect();
                    if (r.right > hr.right + 1 || r.left < hr.left - 1) {
                        issues.push({ type: 'clipped', id: el.id || el.className, text: el.textContent.trim().slice(0, 20) });
                    }
                    if (r.height > hr.height + 2) {
                        issues.push({ type: 'tall', id: el.id || el.className, h: Math.round(r.height) });
                    }
                }
                for (let i = 0; i < items.length; i++) {
                    for (let j = i + 1; j < items.length; j++) {
                        if (items[i].contains(items[j]) || items[j].contains(items[i])) continue;
                        const a = items[i].getBoundingClientRect();
                        const b = items[j].getBoundingClientRect();
                        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
                            issues.push({ type: 'overlap', a: items[i].id || items[i].className, b: items[j].id || items[j].className });
                        }
                    }
                }
            }
            return { hOverflow, issues };
        }"""
    )
    assert not res["hOverflow"], f"[{label}] horizontal overflow detected"
    assert not res["issues"], f"[{label}] header layout issues: {json.dumps(res['issues'], ensure_ascii=False)}"


def run_tests() -> None:
    httpd, port = start_static_server()
    base_url = f"http://127.0.0.1:{port}/index.html"
    console_errors = []
    page_errors = []

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        book_a = tmp_dir / "book-a.epub"
        make_test_epub(book_a, title="第一本书 Alpha", author="Author A")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN")
            page = ctx.new_page()
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            # 1. Empty shelf renders cleanly at 1440x900 and 853x533 (150% zoom)
            page.goto(base_url, wait_until="networkidle")
            page.wait_for_selector("#shelf-empty:not([hidden])")
            assert_header_clean(page, "empty_1440")
            page.set_viewport_size({"width": 853, "height": 533})
            page.wait_for_timeout(150)
            assert_header_clean(page, "empty_853_150pct")
            page.set_viewport_size({"width": 1440, "height": 900})

            # 2. Import EPUB -> opens reader with native DOM
            page.set_input_files("#file-input", str(book_a))
            page.wait_for_selector("#reader-view:not([hidden])", timeout=10000)
            page.wait_for_function("() => document.querySelectorAll('#epub-content [data-block-id]').length >= 30")
            assert_header_clean(page, "reader_1440")
            assert "1 / 2" in page.text_content("#chapter-counter")

            # 3. Navigate to Chapter 2 and back to Chapter 1
            page.click("#btn-next")
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('2 / 2')")
            assert "第二章 深入验证" in page.text_content("#epub-content")
            page.click("#btn-prev")
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('1 / 2')")

            # 4. Save a bookmark (Important Spot)
            page.click("#btn-add-bookmark")
            page.wait_for_selector("#bm-modal:not([hidden])")
            page.fill("#bm-note-input", "关键测试位置")
            page.click('#bm-form button[type="submit"]')
            page.wait_for_selector("#bm-modal", state="hidden")
            assert page.text_content("#drawer-bm-count").strip() == "1"

            # 5. Return to shelf -> book card + recent banner + jump modal work
            page.click("#btn-back-shelf")
            page.wait_for_selector("#shelf-view:not([hidden])")
            page.wait_for_selector("#recent-banner:not([hidden])")
            assert "第一本书 Alpha" in page.text_content("#recent-title")
            assert_header_clean(page, "shelf_with_book_1440")

            page.click("#btn-recent-jump")
            page.wait_for_selector("#jump-modal:not([hidden])")
            page.wait_for_function("() => document.querySelectorAll('#jump-chapters-list .toc-item').length === 2")
            assert page.text_content("#jump-bm-count").strip() == "1"
            page.click("#btn-jump-close")

            # 6. Language & Theme toggle work
            page.click("#btn-lang-shelf")
            assert page.evaluate("() => document.documentElement.lang") == "en"
            page.click("#btn-theme-shelf")  # dark -> system
            page.click("#btn-theme-shelf")  # system -> light
            assert not page.evaluate("() => document.documentElement.classList.contains('dark')")
            page.click("#btn-theme-shelf")  # light -> dark
            assert page.evaluate("() => document.documentElement.classList.contains('dark')")

            browser.close()

    httpd.shutdown()
    assert not console_errors, f"Console errors: {console_errors}"
    assert not page_errors, f"Page errors: {page_errors}"
    print("E2E OK: all baseline reader and shelf checks passed.")


if __name__ == "__main__":
    run_tests()
