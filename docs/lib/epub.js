// EPUB structure parser, cover thumbnailer, and native-DOM chapter sanitizer.
import { parseZipFromBlob } from './zip.js';

const COVER_MAX_WIDTH = 160;

export function cleanText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (!maxLen || s.length <= maxLen) return s;
  return s.slice(0, maxLen).trim() + '…';
}

export function resolvePath(base, rel) {
  const clean = (rel || '').split('#')[0].split('?')[0].trim();
  if (!clean) return base;
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {}
  if (decoded.startsWith('/')) return decoded.replace(/^\/+/, '');
  const parts = base.replace(/\\/g, '/').split('/');
  parts.pop();
  for (const p of decoded.split('/')) {
    if (!p || p === '.') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return parts.join('/');
}

export function guessMime(path) {
  const ext = (path.split('.').pop() || '').toLowerCase();
  const map = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    avif: 'image/avif',
  };
  return map[ext] || 'application/octet-stream';
}

export function parseNavTocXml(xhtml) {
  const doc = new DOMParser().parseFromString(xhtml, 'text/html');
  const nav =
    doc.querySelector('nav[epub\\:type*="toc"]') ||
    doc.querySelector('nav[role="doc-toc"]') ||
    doc.querySelector('nav');
  if (!nav) return [];
  const items = [];
  function walk(listEl, depth) {
    for (const child of Array.from(listEl.children)) {
      if (child.tagName.toLowerCase() !== 'li') continue;
      const link = child.querySelector(':scope > a, :scope > span > a');
      if (link) {
        const href = (link.getAttribute('href') || '').trim();
        const label = cleanText(link.textContent, 120);
        if (href && label) items.push({ label, href, depth });
      }
      const sub = child.querySelector(':scope > ol, :scope > ul');
      if (sub) walk(sub, depth + 1);
    }
  }
  const rootList = nav.querySelector('ol, ul');
  if (rootList) walk(rootList, 0);
  return items;
}

export function parseNcxTocXml(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const navMap = doc.querySelector('navMap');
  if (!navMap) return [];
  const items = [];
  function walk(parent, depth) {
    for (const node of Array.from(parent.children)) {
      if (node.localName !== 'navPoint') continue;
      const textNode = node.querySelector(':scope > navLabel > text');
      const contentNode = node.querySelector(':scope > content');
      const label = cleanText(textNode ? textNode.textContent : '', 120);
      const href = contentNode ? (contentNode.getAttribute('src') || '').trim() : '';
      if (label && href) items.push({ label, href, depth });
      walk(node, depth + 1);
    }
  }
  walk(navMap, 0);
  return items;
}

async function createCoverThumbnail(bytes, mime) {
  if (!bytes || !bytes.byteLength) return null;
  const blob = new Blob([bytes], { type: mime || 'image/jpeg' });
  const url = URL.createObjectURL(blob);
  let canvas = null;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const ratio = img.naturalWidth > COVER_MAX_WIDTH ? COVER_MAX_WIDTH / img.naturalWidth : 1;
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    let out = canvas.toDataURL('image/webp', 0.72);
    if (!out || !out.startsWith('data:image/webp')) {
      out = canvas.toDataURL('image/jpeg', 0.72);
    }
    return out;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export async function parseEpubStructure(blob, fallbackName, { extractCover = false, t } = {}) {
  const tr = t || ((k) => k);
  const dec = new TextDecoder('utf-8');
  const zip = await parseZipFromBlob(blob, tr);

  const containerBytes = await zip.readEntry('META-INF/container.xml');
  let opfPath = null;
  if (containerBytes) {
    const cDoc = new DOMParser().parseFromString(dec.decode(containerBytes), 'application/xml');
    opfPath = cDoc.querySelector('rootfile')?.getAttribute('full-path');
  }
  if (!opfPath) {
    for (const [k, v] of zip.entries) {
      if (k.endsWith('.opf')) {
        opfPath = v.name;
        break;
      }
    }
  }
  if (!opfPath) throw new Error(tr('errMissingOpf'));

  const opfBytes = await zip.readEntry(opfPath);
  if (!opfBytes) throw new Error(tr('errUnreadableOpf'));
  const opfDoc = new DOMParser().parseFromString(dec.decode(opfBytes), 'application/xml');

  const titleNode =
    opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
  const creatorNode =
    opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator');
  const title = cleanText(titleNode?.textContent, 140) || fallbackName.replace(/\.epub$/i, '');
  const author = cleanText(creatorNode?.textContent, 100);

  const manifest = new Map();
  const imageMap = new Map();
  let navHref = null;
  const spineEl = opfDoc.getElementsByTagNameNS('*', 'spine')[0];
  let ncxId = spineEl ? spineEl.getAttribute('toc') || null : null;
  let coverItem = null;

  const metaNodes = Array.from(opfDoc.getElementsByTagNameNS('*', 'meta'));
  const coverMeta = metaNodes.find(
    (m) => (m.getAttribute('name') || '').toLowerCase() === 'cover',
  );
  const coverMetaId = coverMeta ? coverMeta.getAttribute('content') : null;

  for (const item of Array.from(opfDoc.getElementsByTagNameNS('*', 'item'))) {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mt = item.getAttribute('media-type') || '';
    const props = (item.getAttribute('properties') || '').split(/\s+/);
    if (id && href) manifest.set(id, { id, href, mt, props });
    if (props.includes('nav') && href) navHref = href;
    if (!ncxId && mt === 'application/x-dtbncx+xml') ncxId = id;

    const isImage = mt.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(href);
    if (isImage && href) {
      const full = resolvePath(opfPath, href);
      imageMap.set(full.toLowerCase(), { fullPath: full, mime: mt || guessMime(full) });
      if (props.includes('cover-image') || (coverMetaId && id === coverMetaId)) {
        coverItem = { fullPath: full, mime: mt || guessMime(full) };
      } else if (!coverItem && /cover/i.test(id + ' ' + href)) {
        coverItem = { fullPath: full, mime: mt || guessMime(full) };
      }
    }
  }

  let coverDataUrl = null;
  if (extractCover && coverItem) {
    const cBytes = await zip.readEntry(coverItem.fullPath);
    if (cBytes) {
      coverDataUrl = await createCoverThumbnail(cBytes, coverItem.mime);
    }
  }

  const spineRefs = Array.from(opfDoc.getElementsByTagNameNS('*', 'itemref'))
    .filter((r) => r.getAttribute('linear') !== 'no')
    .map((r) => manifest.get(r.getAttribute('idref')))
    .filter(Boolean);

  const orderedItems =
    spineRefs.length > 0
      ? spineRefs
      : Array.from(manifest.values()).filter(
          (item) => /xhtml|html/i.test(item.mt) || /\.(x?html?|htm)$/i.test(item.href),
        );

  const chapters = [];
  const pathToChapterIdx = new Map();
  for (const item of orderedItems) {
    const full = resolvePath(opfPath, item.href);
    const lower = full.toLowerCase();
    if (!zip.entries.has(lower)) continue;
    const idx = chapters.length;
    pathToChapterIdx.set(lower, idx);
    chapters.push({
      title: tr('fallbackSection', { n: idx + 1 }),
      href: full,
      isGeneric: true,
    });
  }
  if (!chapters.length) throw new Error(tr('errNoChapters'));

  let rawToc = [];
  let tocBasePath = opfPath;
  if (navHref) {
    const fullNav = resolvePath(opfPath, navHref);
    const navBytes = await zip.readEntry(fullNav);
    if (navBytes) {
      tocBasePath = fullNav;
      rawToc = parseNavTocXml(dec.decode(navBytes));
    }
  }
  if (!rawToc.length && ncxId && manifest.has(ncxId)) {
    const fullNcx = resolvePath(opfPath, manifest.get(ncxId).href);
    const ncxBytes = await zip.readEntry(fullNcx);
    if (ncxBytes) {
      tocBasePath = fullNcx;
      rawToc = parseNcxTocXml(dec.decode(ncxBytes));
    }
  }

  const toc = [];
  for (const entry of rawToc) {
    const [rawPath, fragment] = entry.href.split('#');
    const resolved = resolvePath(tocBasePath, rawPath);
    const chapterIndex = pathToChapterIdx.get(resolved.toLowerCase());
    if (chapterIndex === undefined) continue;
    if (chapters[chapterIndex].isGeneric && entry.label) {
      chapters[chapterIndex].title = entry.label;
      chapters[chapterIndex].isGeneric = false;
    }
    toc.push({
      label: entry.label,
      chapterIndex,
      fragment: fragment || '',
      depth: Math.min(3, entry.depth || 0),
    });
  }
  if (!toc.length) {
    chapters.forEach((ch, idx) => {
      toc.push({ label: ch.title, chapterIndex: idx, fragment: '', depth: 0 });
    });
  }

  return {
    title,
    author,
    chapters: chapters.map(({ title: ct, href }) => ({ title: ct, href })),
    toc,
    coverDataUrl,
    imageMap,
    zip,
  };
}

export async function loadAndSanitizeChapter(book, chapterIdx, t) {
  const tr = t || ((k) => k);
  const ch = book.chapters[chapterIdx];
  const rawBytes = await book.zip.readEntry(ch.href);
  if (!rawBytes) {
    return { html: '<p>' + tr('fallbackEmptyChapter') + '</p>', heading: ch.title, objectUrls: [] };
  }
  const raw = new TextDecoder('utf-8').decode(rawBytes);
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((n) => n.remove());

  const neededImgs = new Map();
  doc.body.querySelectorAll('img, image').forEach((el) => {
    const isSvgImage = el.tagName.toLowerCase() === 'image';
    const attrVal = isSvgImage
      ? el.getAttribute('xlink:href') || el.getAttribute('href')
      : el.getAttribute('src');
    if (!attrVal || /^(https?:|data:|blob:)/i.test(attrVal)) return;
    const resolved = resolvePath(ch.href, attrVal).toLowerCase();
    if (book.imageMap.has(resolved) || book.zip.entries.has(resolved)) {
      if (!neededImgs.has(resolved)) neededImgs.set(resolved, []);
      neededImgs.get(resolved).push({ el, isSvgImage });
    }
  });

  const objectUrls = [];
  for (const [lowerPath, refs] of neededImgs.entries()) {
    const info = book.imageMap.get(lowerPath) || {
      fullPath: book.zip.entries.get(lowerPath)?.name || lowerPath,
      mime: guessMime(lowerPath),
    };
    const imgBytes = await book.zip.readEntry(info.fullPath);
    if (!imgBytes) continue;
    const url = URL.createObjectURL(new Blob([imgBytes], { type: info.mime }));
    objectUrls.push(url);
    for (const { el, isSvgImage } of refs) {
      if (isSvgImage) {
        el.setAttribute('href', url);
        el.removeAttribute('xlink:href');
      } else {
        el.setAttribute('src', url);
      }
    }
  }

  let blockId = 0;
  const blockTags = new Set([
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'P', 'BLOCKQUOTE', 'PRE', 'UL', 'OL', 'FIGURE', 'TABLE',
  ]);
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (
        name.startsWith('on') ||
        name === 'style' ||
        name === 'bgcolor' ||
        name === 'text' ||
        name === 'color'
      ) {
        el.removeAttribute(attr.name);
      } else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) {
        el.setAttribute(attr.name, '#');
      }
    }
    if (blockTags.has(el.tagName)) {
      el.setAttribute('data-block-id', 'ch' + chapterIdx + '-b' + blockId++);
    }
  });

  const heading = cleanText(doc.body.querySelector('h1,h2,h3')?.textContent, 120);
  if (heading && /^(第 \d+ 节|Section \d+)$/.test(ch.title)) {
    ch.title = heading;
  }
  return { html: doc.body.innerHTML, heading: heading || ch.title, objectUrls };
}
