import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBookNotesMarkdown,
  formatGeminiCitation,
  searchBookChapters,
  searchTextMatches,
  stripHtmlToText,
} from '../docs/lib/annotations.js';

test('stripHtmlToText removes scripts/styles/tags and decodes HTML entities', () => {
  const html =
    '<html><head><style>body{color:red}</style></head><body><h1>第一章 &amp; 引言</h1><p>Hello &ldquo;World&rdquo; &#x2014; test</p><script>alert(1)</script></body></html>';
  const plain = stripHtmlToText(html);
  assert.equal(plain.includes('alert(1)'), false);
  assert.equal(plain.includes('color:red'), false);
  assert.equal(plain.includes('第一章 & 引言'), true);
  assert.equal(plain.includes('Hello “World” — test'), true);
});

test('searchTextMatches finds case-insensitive matches with context snippets', () => {
  const hits = searchTextMatches('Alpha beta GAMMA delta gamma epsilon', 'gamma', 5, 6);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].matchText, 'GAMMA');
  assert.equal(hits[1].matchText, 'gamma');
  assert.equal(hits[1].matchIndex, 1);
});

test('searchBookChapters streams across all chapters in order', async () => {
  const entries = {
    'ch1.xhtml': new TextEncoder().encode('<p>First chapter mentions Gemini once.</p>'),
    'ch2.xhtml': new TextEncoder().encode('<p>Second chapter also mentions GEMINI twice: gemini.</p>'),
  };
  const fakeBook = {
    chapters: [
      { title: 'Ch 1', href: 'ch1.xhtml' },
      { title: 'Ch 2', href: 'ch2.xhtml' },
    ],
    zip: {
      async readEntry(href) {
        return entries[href] || null;
      },
    },
  };
  const res = await searchBookChapters(fakeBook, 'gemini');
  assert.equal(res.hits.length, 3);
  assert.equal(res.hits[0].chapterIndex, 0);
  assert.equal(res.hits[1].chapterIndex, 1);
  assert.equal(res.hits[2].matchIndex, 1);
});

test('formatGeminiCitation produces clean bilingual citation blocks', () => {
  assert.equal(
    formatGeminiCitation('Core insight here.', 'Deep Work', 'Ch. 2', 'en'),
    '> Core insight here.\n\n— Deep Work · Ch. 2',
  );
  assert.equal(
    formatGeminiCitation('核心观点。', '深度工作', '第二章', 'zh'),
    '> 核心观点。\n\n—— 《深度工作》· 第二章',
  );
});

test('buildBookNotesMarkdown groups highlights/notes by chapter order with multi-line notes', () => {
  const meta = {
    title: '深度阅读',
    author: '陈默',
    progress: { percent: 65 },
    bookmarks: [
      {
        chapterIndex: 1,
        chapterTitle: '第二章',
        exactText: '第二章关键句子',
        color: 'amber',
        note: '第一行感悟\n第二行 Gemini 总结',
        createdAt: 200,
      },
      {
        chapterIndex: 0,
        chapterTitle: '第一章',
        quote: '第一章摘录',
        color: 'sage',
        note: '',
        createdAt: 100,
      },
    ],
  };
  const md = buildBookNotesMarkdown(meta, 'zh');
  assert.ok(md.includes('# 《深度阅读》阅读笔记'));
  assert.ok(md.includes('## 第一章'));
  assert.ok(md.includes('## 第二章'));
  assert.ok(md.indexOf('## 第一章') < md.indexOf('## 第二章'));
  assert.ok(md.includes('> 第二章关键句子'));
  assert.ok(md.includes('[琥珀高亮] 第一行感悟\n第二行 Gemini 总结'));
});
