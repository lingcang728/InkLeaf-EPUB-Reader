// In-book streaming full-text search, inline DOM highlights, Ask Gemini citations,
// and Obsidian-friendly Markdown notes export.
import { cleanText, decodeXmlBytes } from './epub.js';

export const HIGHLIGHT_COLORS = ['sage', 'amber', 'sky', 'rose'];

const HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
};

/**
 * Strips XHTML/HTML markup to searchable plain text without spawning a DOMParser per chapter.
 */
export function stripHtmlToText(rawHtml) {
  const withoutBodySkip = String(rawHtml || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(?:p|div|h[1-6]|li|blockquote|pre|tr|br|hr|section|article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  const decoded = withoutBodySkip.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code) => {
    const lower = code.toLowerCase();
    if (lower.startsWith('#x')) {
      const cp = parseInt(lower.slice(2), 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    if (lower.startsWith('#')) {
      const cp = parseInt(lower.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    return HTML_ENTITIES[lower] || m;
  });

  return decoded.replace(/[ \t\r\f\v]+/g, ' ').replace(/\n+/g, '\n').trim();
}

/**
 * Finds case-insensitive matches within plain text and extracts clean context snippets.
 */
export function searchTextMatches(plainText, query, maxPerChapter = 6, radius = 38) {
  const q = String(query || '').trim();
  if (!q) return [];
  const hayLower = plainText.toLowerCase();
  const needleLower = q.toLowerCase();
  const hits = [];
  let pos = 0;
  let matchIndex = 0;

  while (hits.length < maxPerChapter) {
    const idx = hayLower.indexOf(needleLower, pos);
    if (idx === -1) break;
    const start = Math.max(0, idx - radius);
    const end = Math.min(plainText.length, idx + q.length + radius);
    const before = (start > 0 ? '…' : '') + plainText.slice(start, idx).replace(/\n/g, ' ');
    const matchText = plainText.slice(idx, idx + q.length);
    const after =
      plainText.slice(idx + q.length, end).replace(/\n/g, ' ') + (end < plainText.length ? '…' : '');
    hits.push({ matchIndex, snippetBefore: before, matchText, snippetAfter: after });
    matchIndex += 1;
    pos = idx + Math.max(1, q.length);
  }
  return hits;
}

/**
 * Streams through EPUB chapters one by one to perform full-text search with low memory usage.
 */
export async function searchBookChapters(
  book,
  query,
  { maxResults = 80, maxPerChapter = 6, onProgress, isCancelled } = {},
) {
  const q = String(query || '').trim();
  if (!book || !q) return { hits: [], truncated: false };
  const hits = [];
  let truncated = false;
  const total = book.chapters.length;

  for (let i = 0; i < total; i++) {
    if (isCancelled && isCancelled()) return { hits, truncated: false, cancelled: true };
    const ch = book.chapters[i];
    const bytes = await book.zip.readEntry(ch.href);
    if (bytes) {
      const plain = stripHtmlToText(decodeXmlBytes(bytes));
      const chHits = searchTextMatches(plain, q, maxPerChapter);
      for (const h of chHits) {
        hits.push({
          chapterIndex: i,
          chapterTitle: ch.title,
          matchIndex: h.matchIndex,
          snippetBefore: h.snippetBefore,
          matchText: h.matchText,
          snippetAfter: h.snippetAfter,
          query: q,
        });
        if (hits.length >= maxResults) {
          truncated = true;
          break;
        }
      }
    }
    if (onProgress) onProgress(i + 1, total, hits.length);
    if (truncated) break;
    if (i % 4 === 3) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return { hits, truncated, cancelled: false };
}

/**
 * Formats a selected passage with book & chapter citation for pasting into Chrome Ask Gemini.
 */
export function formatGeminiCitation(quote, bookTitle, chapterTitle, lang = 'zh') {
  const cleanQuote = String(quote || '').trim();
  const title = cleanText(bookTitle, 100);
  const ch = cleanText(chapterTitle, 80);
  if (lang === 'zh') {
    const src = ch ? `《${title}》· ${ch}` : `《${title}》`;
    return `> ${cleanQuote}\n\n—— ${src}`;
  }
  const src = ch ? `${title} · ${ch}` : title;
  return `> ${cleanQuote}\n\n— ${src}`;
}

/**
 * Generates an Obsidian / Markdown compatible notes document from a book's highlights and saved spots.
 */
export function buildBookNotesMarkdown(meta, lang = 'zh') {
  const isZh = lang === 'zh';
  const title = meta.title || (isZh ? '未命名书籍' : 'Untitled Book');
  const author = meta.author || '';
  const bms = Array.isArray(meta.bookmarks) ? meta.bookmarks.slice() : [];
  const pct =
    meta.progress && typeof meta.progress.percent === 'number' ? meta.progress.percent : 0;
  const dateStr = new Date().toISOString().slice(0, 10);

  const lines = [];
  lines.push(isZh ? `# 《${title}》阅读笔记` : `# ${title} — Reading Notes`);
  lines.push('');
  if (author) lines.push(isZh ? `- **作者**：${author}` : `- **Author**: ${author}`);
  lines.push(isZh ? `- **阅读进度**：${pct}%` : `- **Progress**: ${pct}%`);
  lines.push(
    isZh
      ? `- **摘录与笔记**：${bms.length} 条（导出于 ${dateStr}）`
      : `- **Highlights & Notes**: ${bms.length} (exported ${dateStr})`,
  );
  lines.push('');

  if (!bms.length) {
    lines.push(isZh ? '_暂无摘录或笔记。_' : '_No highlights or notes yet._');
    return lines.join('\n');
  }

  // Order by chapterIndex asc, then createdAt asc
  bms.sort((a, b) => {
    const chDiff = (a.chapterIndex || 0) - (b.chapterIndex || 0);
    if (chDiff !== 0) return chDiff;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });

  const colorLabels = isZh
    ? { sage: '墨绿高亮', amber: '琥珀高亮', sky: '静蓝高亮', rose: '玫红高亮' }
    : { sage: 'Sage', amber: 'Amber', sky: 'Sky', rose: 'Rose' };

  let lastChIdx = -1;
  for (const bm of bms) {
    const chIdx = bm.chapterIndex || 0;
    if (chIdx !== lastChIdx) {
      lastChIdx = chIdx;
      const chHeading =
        bm.chapterTitle || (isZh ? `第 ${chIdx + 1} 章` : `Chapter ${chIdx + 1}`);
      lines.push(`## ${chHeading}`);
      lines.push('');
    }
    const quoteText = String(bm.exactText || bm.quote || '').trim();
    if (quoteText) {
      for (const qLine of quoteText.split(/\r?\n/)) {
        lines.push(`> ${qLine}`);
      }
      lines.push('');
    }
    const tag = bm.color && colorLabels[bm.color] ? `[${colorLabels[bm.color]}] ` : '';
    const noteText = String(bm.note || '').trim();
    if (noteText) {
      lines.push(`${tag}${noteText}`);
      lines.push('');
    } else if (tag) {
      lines.push(`_${tag.trim()}_`);
      lines.push('');
    }
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

/**
 * Extracts block anchor, exact text, and character offset for the current text selection inside reader prose.
 */
export function extractSelectionHighlight(contentRoot, chapterIndex, chapterTitle, scrollTop) {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!contentRoot.contains(range.commonAncestorContainer)) return null;

  const rawText = sel.toString();
  const exactText = rawText.replace(/\s+/g, ' ').trim();
  if (exactText.length < 2) return null;

  const startEl =
    range.startContainer.nodeType === 1
      ? range.startContainer
      : range.startContainer.parentElement;
  const block = startEl && startEl.closest ? startEl.closest('[data-block-id]') : null;
  let blockOffset = 0;
  let anchor = null;

  if (block) {
    anchor = { id: block.getAttribute('data-block-id'), ratio: 0 };
    try {
      const preRange = document.createRange();
      preRange.selectNodeContents(block);
      preRange.setEnd(range.startContainer, range.startOffset);
      blockOffset = preRange.toString().length;
    } catch {
      blockOffset = 0;
    }
  }

  const rect = range.getBoundingClientRect();
  return {
    chapterIndex,
    chapterTitle,
    anchor,
    scrollTop: Math.round(scrollTop || 0),
    exactText: exactText.slice(0, 600),
    quote: cleanText(exactText, 180),
    blockOffset,
    rect,
  };
}

/**
 * Wraps a character range [startOffset, endOffset) inside an element with <mark> spans safely
 * across inline child nodes (<em>, <strong>, <a>, etc.).
 */
function wrapTextRangeInElement(container, startOffset, endOffset, className, bmId) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const slices = [];
  let cursor = 0;
  let node;

  while ((node = walker.nextNode())) {
    const text = node.nodeValue || '';
    const nextCursor = cursor + text.length;
    if (nextCursor > startOffset && cursor < endOffset) {
      const parentEl = node.parentElement;
      if (!parentEl || !parentEl.closest('mark.hl-mark, mark.search-hit')) {
        slices.push({
          node,
          from: Math.max(0, startOffset - cursor),
          to: Math.min(text.length, endOffset - cursor),
        });
      }
    }
    cursor = nextCursor;
    if (cursor >= endOffset) break;
  }

  let firstMark = null;
  for (let i = slices.length - 1; i >= 0; i--) {
    const { node: tNode, from, to } = slices[i];
    if (to <= from) continue;
    let targetNode = tNode;
    if (from > 0) targetNode = targetNode.splitText(from);
    if (to - from < targetNode.nodeValue.length) targetNode.splitText(to - from);
    const mark = document.createElement('mark');
    mark.className = className;
    if (bmId) mark.dataset.bmId = bmId;
    targetNode.parentNode.insertBefore(mark, targetNode);
    mark.appendChild(targetNode);
    firstMark = mark;
  }
  return firstMark;
}

function findBestOffsetInText(haystack, needle, hintOffset = 0) {
  if (!haystack || !needle) return -1;
  let bestIdx = -1;
  let bestDist = Infinity;
  let pos = 0;
  while (true) {
    const idx = haystack.indexOf(needle, pos);
    if (idx === -1) break;
    const dist = Math.abs(idx - (hintOffset || 0));
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
    pos = idx + 1;
  }
  return bestIdx;
}

/**
 * Renders persisted colored highlights for the active chapter directly onto native DOM prose.
 */
export function applyHighlightsToContainer(contentRoot, bookmarks, chapterIndex) {
  if (!contentRoot || !Array.isArray(bookmarks)) return;
  const chapterHighlights = bookmarks.filter(
    (bm) => bm && bm.chapterIndex === chapterIndex && bm.color && (bm.exactText || bm.quote),
  );
  if (!chapterHighlights.length) return;

  for (const bm of chapterHighlights) {
    const needle = String(bm.exactText || bm.quote || '').trim();
    if (needle.length < 2) continue;
    const color = HIGHLIGHT_COLORS.includes(bm.color) ? bm.color : 'sage';
    const cls = `hl-mark hl-${color}` + (bm.note ? ' has-note' : '');

    let targetBlock = null;
    if (bm.anchor && bm.anchor.id) {
      targetBlock = contentRoot.querySelector(
        '[data-block-id="' + CSS.escape(String(bm.anchor.id)) + '"]',
      );
    }

    if (targetBlock) {
      const idx = findBestOffsetInText(targetBlock.textContent || '', needle, bm.blockOffset);
      if (idx !== -1) {
        wrapTextRangeInElement(targetBlock, idx, idx + needle.length, cls, bm.id);
        continue;
      }
    }

    // Fallback: scan blocks in chapter in case block numbering changed slightly
    const blocks = contentRoot.querySelectorAll('[data-block-id]');
    for (const block of blocks) {
      const idx = findBestOffsetInText(block.textContent || '', needle, 0);
      if (idx !== -1) {
        wrapTextRangeInElement(block, idx, idx + needle.length, cls, bm.id);
        break;
      }
    }
  }
}

/**
 * Highlights and returns the N-th search match element inside the rendered chapter DOM.
 */
export function highlightSearchMatchInContainer(contentRoot, query, matchOrdinal = 0) {
  if (!contentRoot || !query) return null;
  const qLower = String(query).trim().toLowerCase();
  if (!qLower) return null;

  const blocks = contentRoot.querySelectorAll('[data-block-id]');
  let seen = 0;
  for (const block of blocks) {
    const textLower = (block.textContent || '').toLowerCase();
    let pos = 0;
    while (true) {
      const idx = textLower.indexOf(qLower, pos);
      if (idx === -1) break;
      if (seen === matchOrdinal) {
        return wrapTextRangeInElement(block, idx, idx + qLower.length, 'search-hit', '');
      }
      seen += 1;
      pos = idx + Math.max(1, qLower.length);
    }
  }
  return null;
}

/**
 * Renders a single bookmark/highlight card shared by the reader drawer and shelf jump modal.
 */
export function buildBookmarkItemElement(
  bm,
  { t, formatRelativeTime, onOpen, onEdit, onDelete },
) {
  const item = document.createElement('div');
  item.className = 'bm-item';
  item.addEventListener('click', onOpen);

  const top = document.createElement('div');
  top.className = 'bm-item-top';

  const noteTitle = document.createElement('div');
  noteTitle.className = 'bm-item-note';
  if (bm.color) {
    const dot = document.createElement('span');
    dot.className = 'bm-color-dot hl-dot-' + bm.color;
    noteTitle.appendChild(dot);
  }
  const headingText = bm.note
    ? cleanText(bm.note.split(/\r?\n/)[0], 56)
    : bm.chapterTitle || t('fallbackChapter', { n: bm.chapterIndex + 1 });
  noteTitle.appendChild(document.createTextNode((bm.color ? '' : '★ ') + headingText));

  const actions = document.createElement('div');
  actions.className = 'bm-item-actions';
  if (onEdit) {
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'bm-edit-btn';
    editBtn.textContent = t('bmEditBtn');
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onEdit();
    });
    actions.appendChild(editBtn);
  }

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'danger-btn';
  del.textContent = t('cardDelete');
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    onDelete();
  });
  actions.appendChild(del);

  top.appendChild(noteTitle);
  top.appendChild(actions);

  const quote = document.createElement('p');
  quote.className = 'bm-item-quote';
  quote.textContent = bm.quote || bm.exactText || bm.chapterTitle || t('fallbackMarkedSpot');

  item.appendChild(top);
  item.appendChild(quote);

  if (bm.note && bm.note.includes('\n')) {
    const body = document.createElement('div');
    body.className = 'bm-note-body';
    body.textContent = bm.note;
    item.appendChild(body);
  }

  const metaRow = document.createElement('div');
  metaRow.className = 'bm-item-meta';
  const chSpan = document.createElement('span');
  chSpan.textContent = bm.chapterTitle || t('fallbackChapter', { n: bm.chapterIndex + 1 });
  const timeSpan = document.createElement('span');
  timeSpan.textContent = formatRelativeTime(bm.createdAt);
  metaRow.appendChild(chSpan);
  metaRow.appendChild(timeSpan);

  item.appendChild(metaRow);
  return item;
}

