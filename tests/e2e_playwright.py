"""End-to-end Playwright verification for InkLeaf Reader (docs/ hosted PWA)."""

import http.server
import io
import json
import socketserver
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
    <item id="fn" href="notes.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="c1"/>
    <itemref idref="c2"/>
    <itemref idref="fn" linear="no"/>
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
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink">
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
  <div class="wrap">
    <div>第二章 Div 排版段落一：验证非 p 标签章节也能获得锚点。</div>
    <div>Second chapter text for navigation and anchor checks.</div>
    <div>第三段验证结束。</div>
  </div>
</body></html>""",
        )
        z.writestr(
            "OEBPS/notes.xhtml",
            """<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <h2 id="fn1">附注一：linear=no 非线性脚注</h2>
  <p>这是位于 linear="no" 附录文件中的脚注正文。</p>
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
                        issues.push({ type: 'clipped', id: el.id || el.className, text: el.textContent.trim().slice(0, 20), r: [Math.round(r.left), Math.round(r.right)], hr: [Math.round(hr.left), Math.round(hr.right)] });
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

    adversarial_xhtml = """
      <a id="selfclose"/>
      <p id="after-selfclose" style="color:#000;background:#fff;text-align:center;">Paragraph right after self-closing anchor with inline icon <img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" width="16" height="16" id="inline-ico"/> and footnote <a href="notes.xhtml#fn1" id="fn-link">[1]</a>.</p>
      <base href="https://evil.example/"/>
      <form action="javascript:alert(1)"><button formaction="javascript:alert(2)">nope</button></form>
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="40" id="dark-svg">
        <a xlink:href="javascript:alert(3)"><rect width="200" height="40" fill="none" stroke="#000000"/></a>
        <use href="https://evil.example/a.svg#x"/>
      </svg>
    """

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        book_a = tmp_dir / "book-a.epub"
        book_b = tmp_dir / "book-b.epub"
        book_c = tmp_dir / "book-c.epub"
        make_test_epub(book_a, title="第一本书 Alpha", author="Author A", body_extra=adversarial_xhtml)
        make_test_epub(book_b, title="第二本书 Beta", author="Author B", para_count=6)
        make_test_epub(book_c, title="第三本书 Gamma", author="Author C", para_count=6)

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN")
            page = ctx.new_page()
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            # 1. Empty shelf renders cleanly across 1440, 853 (150% zoom), 600, 450
            page.goto(base_url, wait_until="networkidle")
            page.wait_for_selector("#shelf-empty:not([hidden])")
            for w, h, tag in [(1440, 900, "empty_1440"), (853, 533, "empty_853"), (600, 800, "empty_600"), (450, 800, "empty_450")]:
                page.set_viewport_size({"width": w, "height": h})
                page.wait_for_timeout(120)
                assert_header_clean(page, tag)
            page.set_viewport_size({"width": 1440, "height": 900})

            # 2. Import adversarial EPUB -> verifies XHTML self-closing + XSS + inline style allowlist
            page.set_input_files("#file-input", str(book_a))
            page.wait_for_selector("#reader-view:not([hidden])", timeout=10000)
            page.wait_for_function("() => document.querySelectorAll('#epub-content [data-block-id]').length >= 30")

            san = page.evaluate(
                """() => {
                    const prose = document.getElementById('epub-content');
                    const a = prose.querySelector('a#selfclose');
                    const pAfter = prose.querySelector('p#after-selfclose');
                    return {
                        selfCloseChildren: a ? a.children.length : -1,
                        pInsideAnchor: Boolean(pAfter && pAfter.closest('a')),
                        pStyle: pAfter ? pAfter.getAttribute('style') : null,
                        hasBase: Boolean(prose.querySelector('base')),
                        hasForm: Boolean(prose.querySelector('form')),
                        hasJavascriptUri: prose.innerHTML.toLowerCase().includes('javascript:'),
                        externalUseHref: prose.querySelector('use') ? prose.querySelector('use').getAttribute('href') : null,
                    };
                }"""
            )
            assert san["selfCloseChildren"] == 0, f"Self-closing <a> swallowed children: {san}"
            assert not san["pInsideAnchor"], f"Following <p> trapped inside <a>: {san}"
            assert san["pStyle"] == "text-align: center", f"Safe inline style not preserved: {san}"
            assert not san["hasBase"] and not san["hasForm"], f"Dangerous elements survived: {san}"
            assert not san["hasJavascriptUri"], f"XSS javascript: URI survived sanitization: {san}"
            assert san["externalUseHref"] is None, f"External SVG <use> survived: {san}"

            # 3. Scroll + toolbar auto-hide MUST NOT snap scrollTop back
            scroll_check = page.evaluate(
                """async () => {
                    const vp = document.getElementById('reader-viewport');
                    vp.scrollTop = 300;
                    vp.dispatchEvent(new Event('scroll'));
                    await new Promise(r => setTimeout(r, 140));
                    vp.scrollTop = 580;
                    vp.dispatchEvent(new Event('scroll'));
                    const samples = [];
                    for (let i = 0; i < 8; i++) {
                        await new Promise(r => setTimeout(r, 35));
                        samples.push(Math.round(vp.scrollTop));
                    }
                    return {
                        hidden: document.body.classList.contains('toolbar-auto-hidden'),
                        minScroll: Math.min(...samples),
                        finalScroll: samples[samples.length - 1],
                    };
                }"""
            )
            assert scroll_check["hidden"], "Toolbar should auto-hide on downward scroll"
            assert scroll_check["minScroll"] >= 560, f"Scroll snapped back during toolbar auto-hide: {scroll_check}"

            # Reset scroll to top so toolbar is visible, then check ALL split-screen widths in ZH & EN
            page.evaluate("const vp = document.getElementById('reader-viewport'); vp.scrollTop = 0; vp.dispatchEvent(new Event('scroll'));")
            page.wait_for_timeout(250)
            for lang_tag in ["zh", "en"]:
                for w, h in [(1440, 900), (853, 533), (600, 800), (450, 800)]:
                    page.set_viewport_size({"width": w, "height": h})
                    page.wait_for_timeout(120)
                    assert_header_clean(page, f"reader_{lang_tag}_{w}x{h}")
                page.click("#btn-lang-reader")
                page.wait_for_timeout(100)
            page.set_viewport_size({"width": 1440, "height": 900})

            # 4. Settings popover (Serif, global zoom, Sepia), linear=no footnote + return stack, DIV chapter anchors, Bookmark
            inline_and_svg = page.evaluate(
                """() => ({
                    inlineMedia: document.getElementById('inline-ico')?.classList.contains('epub-inline-media') || false,
                    svgDarkAdapt: document.getElementById('dark-svg')?.classList.contains('epub-dark-adapt') || false,
                })"""
            )
            assert inline_and_svg["inlineMedia"], f"Inline small image not marked inline: {inline_and_svg}"
            assert inline_and_svg["svgDarkAdapt"], f"Dark-stroke SVG not auto-adapted: {inline_and_svg}"

            page.click("#btn-reader-settings")
            page.wait_for_selector("#settings-popover:not([hidden])")
            page.click("#btn-font-serif")
            assert page.get_attribute("#epub-content", "data-font") == "serif"
            page.click("#btn-zoom-in")
            assert page.text_content("#zoom-label").strip() == "110%"
            page.click("#btn-reader-settings")
            page.wait_for_selector("#settings-popover", state="hidden")

            # Click linear="no" footnote link -> renders aux doc & shows return pill -> returns to Ch 1
            page.click("#fn-link")
            page.wait_for_selector("#return-spot-btn:not([hidden])")
            assert "附注一" in page.text_content("#epub-content")
            page.click("#return-spot-btn")
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('1 / 2')")

            # Next chapter (DIV-only) must still assign data-block-id anchors
            page.click("#btn-next")
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('2 / 2')")
            div_anchors = page.evaluate("() => document.querySelectorAll('#epub-content [data-block-id]').length")
            assert div_anchors >= 3, f"DIV-only chapter missing anchor blocks: {div_anchors}"
            page.click("#btn-prev")
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('1 / 2')")

            page.click("#btn-add-bookmark")
            page.wait_for_selector("#bm-modal:not([hidden])")
            page.fill("#bm-note-input", "关键测试位置\n第二行笔记内容")
            page.click('#bm-form button[type="submit"]')
            page.wait_for_selector("#bm-modal", state="hidden")
            assert page.text_content("#drawer-bm-count").strip() == "1"

            # 4b. Full-book search -> click Chapter 2 hit -> lands on Ch 2 with <mark class="search-hit">
            page.click("#btn-search-book")
            page.wait_for_selector("#search-panel:not([hidden])")
            page.fill("#book-search-input", "Second chapter text")
            page.wait_for_function("() => document.querySelectorAll('#book-search-results .search-hit-item').length >= 1")
            page.locator("#book-search-results .search-hit-item").first.click()
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('2 / 2')")
            assert page.locator("#epub-content mark.search-hit").count() >= 1

            # 4c. Text selection -> floating bar -> Sage highlight -> click mark to edit note -> persists across chapter reload
            page.evaluate(
                """() => {
                    const p = document.querySelector('#epub-content [data-block-id]');
                    const range = document.createRange();
                    const tn = p.firstChild;
                    range.setStart(tn, 0);
                    range.setEnd(tn, Math.min(12, tn.textContent.length));
                    const sel = window.getSelection();
                    sel.removeAllRanges();
                    sel.addRange(range);
                    document.dispatchEvent(new Event('selectionchange'));
                }"""
            )
            page.wait_for_selector("#selection-bar:not([hidden])", timeout=3000)
            page.click('#selection-bar [data-hl-color="sage"]')
            page.wait_for_function("() => document.querySelectorAll('#epub-content mark.hl-mark.hl-sage').length >= 1")
            assert page.text_content("#drawer-bm-count").strip() == "2"

            # Click inline highlight mark -> opens edit modal -> saves multi-line note
            page.locator("#epub-content mark.hl-mark.hl-sage").first.click()
            page.wait_for_selector("#bm-modal:not([hidden])")
            page.fill("#bm-note-input", "高亮编辑笔记\n来自 Gemini 的总结")
            page.click('#bm-form button[type="submit"]')
            page.wait_for_selector("#bm-modal", state="hidden")

            # Verify Markdown export triggers download cleanly (drawer is open from search at 1440px)
            if not page.locator("#toc-drawer.open").count():
                page.click("#btn-toc")
            page.click("#tab-bookmarks")
            with page.expect_download() as dl_info:
                page.click("#btn-export-md")
            dl = dl_info.value
            assert dl.suggested_filename.endswith("-notes.md")
            page.click("#btn-toc-close")

            page.click("#btn-prev")
            page.wait_for_function("() => document.getElementById('chapter-counter').textContent.includes('1 / 2')")

            # 5. Back to shelf -> batch import 2 unread books -> Book A MUST remain "Recently Read"!
            page.click("#btn-back-shelf")
            page.wait_for_selector("#shelf-view:not([hidden])")
            page.wait_for_selector("#recent-banner:not([hidden])")
            assert "第一本书 Alpha" in page.text_content("#recent-title")

            page.set_input_files("#file-input", [str(book_b), str(book_c)])
            page.wait_for_selector("#batch-modal:not([hidden])")
            page.click("#btn-batch-start")
            page.wait_for_selector("#batch-modal", state="hidden", timeout=15000)
            page.wait_for_function("() => document.querySelectorAll('#book-grid .book-card').length === 3")

            assert "第一本书 Alpha" in page.text_content("#recent-title"), (
                f"Batch import evicted actively read book! Got: {page.text_content('#recent-title')}"
            )

            # 6. Shelf with 3 books (search bar visible!) across 1440, 853, 600, 500, 450 in ZH & EN
            for lang_tag in ["zh", "en"]:
                for w, h in [(1440, 900), (853, 533), (600, 800), (500, 800), (450, 800)]:
                    page.set_viewport_size({"width": w, "height": h})
                    page.wait_for_timeout(120)
                    assert_header_clean(page, f"shelf3_{lang_tag}_{w}x{h}")
                page.click("#btn-lang-shelf")
                page.wait_for_timeout(100)

            # 7. Jump modal + Global fontScale persists on second book + Sepia/Light theme reload persistence
            page.set_viewport_size({"width": 1440, "height": 900})
            # Check EN card footer does not wrap time label onto 2 lines
            page.click("#btn-lang-shelf")  # zh -> en
            page.wait_for_timeout(100)
            max_badge_h = page.evaluate(
                """() => Math.max(...Array.from(document.querySelectorAll('.book-card-badges span')).map(s => Math.round(s.getBoundingClientRect().height)))"""
            )
            assert max_badge_h <= 22, f"EN shelf card badge wrapped onto 2 lines: {max_badge_h}px"
            page.click("#btn-lang-shelf")  # en -> zh

            page.click("#btn-recent-jump")
            page.wait_for_selector("#jump-modal:not([hidden])")
            page.wait_for_function("() => document.querySelectorAll('#jump-chapters-list .toc-item').length === 2")
            assert page.text_content("#jump-bm-count").strip() == "2"
            page.click("#btn-jump-close")

            # Open Book B and verify global fontScale (110%) carried over
            page.locator(".book-card").nth(1).locator(".card-action-btn.primary").click()
            page.wait_for_selector("#reader-view:not([hidden])")
            assert page.text_content("#zoom-label").strip() == "110%", "Global fontScale did not carry over to new book"
            page.click("#btn-back-shelf")
            page.wait_for_selector("#shelf-view:not([hidden])")

            page.click("#btn-theme-shelf")  # dark -> sepia
            assert page.evaluate("() => document.documentElement.dataset.theme") == "sepia"
            page.reload(wait_until="networkidle")
            assert page.evaluate("() => document.documentElement.dataset.theme") == "sepia"
            page.click("#btn-theme-shelf")  # sepia -> light
            assert not page.evaluate("() => document.documentElement.classList.contains('dark')")
            page.reload(wait_until="networkidle")
            assert not page.evaluate("() => document.documentElement.classList.contains('dark')")

            # 7b. Shelf status filter (Unread -> 1 book), JSON Backup Export & Restore, Batch Delete, and Offline SW reload
            page.click('#shelf-status-pills [data-status-filter="unread"]')
            page.wait_for_function("() => document.querySelectorAll('#book-grid .book-card').length === 1")
            page.click('#shelf-status-pills [data-status-filter="all"]')
            page.wait_for_function("() => document.querySelectorAll('#book-grid .book-card').length === 3")

            # Export JSON backup
            page.click("#btn-data-shelf")
            page.wait_for_selector("#data-modal:not([hidden])")
            with page.expect_download() as bk_dl_info:
                page.click("#btn-export-backup")
            bk_dl = bk_dl_info.value
            assert bk_dl.suggested_filename.endswith(".json")
            bk_path = tmp_dir / "exported-backup.json"
            bk_dl.save_as(str(bk_path))
            bk_json = json.loads(bk_path.read_text(encoding="utf-8"))
            assert bk_json["format"] == "inkleaf-backup" and len(bk_json["books"]) == 3

            # Modify backup to inject a new note into the top (recent) book & restore it via file input
            target_book = bk_json["books"][0]
            expected_bm_count = len(target_book["bookmarks"]) + 1
            target_book["bookmarks"].append({
                "id": "bm-restored-1",
                "chapterIndex": 0,
                "chapterTitle": "第一章 缘起与测试",
                "quote": "Restored backup quote",
                "note": "Restored from JSON",
                "createdAt": 999999,
            })
            bk_path.write_text(json.dumps(bk_json, ensure_ascii=False), encoding="utf-8")
            page.set_input_files("#backup-file-input", str(bk_path))
            page.wait_for_selector("#data-modal", state="hidden", timeout=5000)
            page.click("#btn-recent-jump")
            page.wait_for_selector("#jump-modal:not([hidden])")
            assert page.text_content("#jump-bm-count").strip() == str(expected_bm_count), (
                f"Backup restore did not merge new bookmark: expected {expected_bm_count}"
            )
            page.click("#btn-jump-close")

            # Batch delete Book C via Manage mode
            page.click("#btn-shelf-manage")
            page.wait_for_selector("#shelf-manage-bar:not([hidden])")
            page.locator("#book-grid .book-card").nth(2).locator(".card-select-cb").check()
            page.on("dialog", lambda d: d.accept())
            page.click("#btn-manage-delete")
            page.wait_for_function("() => document.querySelectorAll('#book-grid .book-card').length === 2")

            # Real Offline Service Worker verification
            page.wait_for_function("async () => Boolean((await navigator.serviceWorker.ready).active)", timeout=8000)
            ctx.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector("#shelf-view:not([hidden])", timeout=8000)
            page.wait_for_function("() => document.querySelectorAll('#book-grid .book-card').length === 2")
            ctx.set_offline(False)

            browser.close()

    httpd.shutdown()
    assert not console_errors, f"Console errors: {console_errors}"
    assert not page_errors, f"Page errors: {page_errors}"

    # 8. Real Chromium unpacked MV3 extension check (storage only, single-origin host, interactive Popup Mini-Bookshelf)
    ext_dir = str((REPO_DIR / "chrome-extension").resolve())
    with tempfile.TemporaryDirectory() as udir:
        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                udir,
                channel="chromium",
                headless=True,
                args=[
                    f"--disable-extensions-except={ext_dir}",
                    f"--load-extension={ext_dir}",
                ],
            )
            sw = (
                ctx.service_workers[0]
                if ctx.service_workers
                else ctx.wait_for_event("serviceworker", timeout=10000)
            )
            res = sw.evaluate(
                """async () => {
                    const m = chrome.runtime.getManifest();
                    const extId = chrome.runtime.id;
                    await chrome.storage.local.set({
                        inkleafSnapshot: {
                            updatedAt: Date.now(),
                            totalBooks: 2,
                            books: [
                                {
                                    key: 'epub:100:abc',
                                    title: 'Deep Work & Focus',
                                    author: 'Cal Mercer',
                                    percent: 42,
                                    chapterIndex: 1,
                                    chapterTitle: 'Chapter 2',
                                    bookmarks: [{
                                        id: 'bm-1',
                                        chapterIndex: 1,
                                        chapterTitle: 'Chapter 2',
                                        quote: 'Native DOM highlight quote',
                                        note: 'Key Gemini insight',
                                        color: 'sage',
                                        createdAt: Date.now(),
                                    }],
                                },
                                {
                                    key: 'epub:200:def',
                                    title: 'Systems Design',
                                    author: 'Martin K.',
                                    percent: 0,
                                    chapterIndex: 0,
                                    chapterTitle: '',
                                    bookmarks: [],
                                },
                            ],
                        },
                    });
                    const matchUrl = 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/*';
                    const before = await chrome.tabs.query({ url: matchUrl });
                    const created = await chrome.tabs.create({
                        url: 'https://lingcang728.github.io/InkLeaf-EPUB-Reader/',
                        active: false,
                    });
                    const after = await chrome.tabs.query({ url: matchUrl });
                    return {
                        extId,
                        permissions: m.permissions || [],
                        hostPermissions: m.host_permissions || [],
                        beforeCount: before.length,
                        createdId: created.id,
                        afterCount: after.length,
                        matchedId: after[0] ? after[0].id : null,
                    };
                }"""
            )
            assert res["permissions"] == ["storage"], f"Unexpected permissions: {res}"
            assert res["hostPermissions"] == ["https://lingcang728.github.io/InkLeaf-EPUB-Reader/*"]
            assert res["beforeCount"] == 0
            assert res["afterCount"] == 1 and res["matchedId"] == res["createdId"], (
                f"tabs.query failed without tabs permission: {res}"
            )

            # Verify interactive Popup Mini-Bookshelf renders books, search & notes cleanly
            pop = ctx.new_page()
            pop_errors = []
            pop.on("pageerror", lambda e: pop_errors.append(str(e)))
            pop.goto(f"chrome-extension://{res['extId']}/popup.html", wait_until="domcontentloaded")
            pop.wait_for_function("() => document.querySelectorAll('#books-list .book-row').length === 2")
            pop.fill("#pop-search", "Deep Work")
            pop.wait_for_function("() => document.querySelectorAll('#books-list .book-row').length === 1")
            pop.fill("#pop-search", "")
            pop.click("#tab-notes")
            pop.wait_for_function("() => document.querySelectorAll('#notes-list .note-row').length === 1")
            assert not pop_errors, f"Popup page errors: {pop_errors}"
            ctx.close()

    print("E2E OK: hosted reader + real Chromium MV3 extension checks passed.")


if __name__ == "__main__":
    run_tests()
