// EPUB structure parser, legacy encoding decoder, DRM detector, cover thumbnailer,
// and XHTML-safe native-DOM chapter sanitizer.
import { parseZipFromBlob } from './zip.js';

const COVER_MAX_WIDTH = 160;
const SVG_NS = 'http://www.w3.org/2000/svg';
const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';

const FONT_OBFUSCATION_ALGS = new Set([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#rc',
]);

const ALLOWED_INLINE_STYLE_PROPS = new Set([
  'text-align',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-indent',
  'vertical-align',
  'list-style-type',
  'text-transform',
  'font-variant',
  'margin-top',
  'margin-bottom',
  'padding-top',
  'padding-bottom',
  'border-collapse',
  'page-break-before',
  'break-before',
]);

const DANGEROUS_ELEMENTS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'form',
  'template',
  'foreignobject',
  'animate',
  'set',
  'handler',
]);

const STRIPPED_ATTRS = new Set([
  'srcdoc',
  'formaction',
  'action',
  'bgcolor',
  'text',
  'color',
  'link',
  'vlink',
  'alink',
  'background',
]);

const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'poster', 'data']);

const BLOCK_TAGS = new Set([
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'P', 'BLOCKQUOTE', 'PRE', 'UL', 'OL', 'FIGURE', 'TABLE',
]);

const CONTAINER_BLOCK_TAGS = new Set([
  ...BLOCK_TAGS,
  'DIV', 'SECTION', 'ARTICLE', 'ASIDE', 'HEADER', 'FOOTER', 'NAV', 'MAIN', 'DL', 'HR',
]);

const INLINE_PARENT_TAGS = new Set([
  'P', 'SPAN', 'A', 'LI', 'TD', 'TH', 'EM', 'STRONG', 'B', 'I', 'U',
  'SUP', 'SUB', 'SMALL', 'CITE', 'Q', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
]);

export function cleanText(str, maxLen) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (!maxLen || s.length <= maxLen) return s;
  return s.slice(0, maxLen).trim() + '…';
}

/**
 * Decodes XML / XHTML bytes supporting UTF-8, UTF-16 BOM, declared XML/HTML charset,
 * and GB18030 fallback for legacy Chinese EPUBs.
 */
export function decodeXmlBytes(bytes) {
  if (!bytes || !bytes.byteLength) return '';
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

  if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(u8.subarray(3));
  }
  if (u8.length >= 2 && u8[0] === 0xff && u8[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(u8.subarray(2));
  }
  if (u8.length >= 2 && u8[0] === 0xfe && u8[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(u8.subarray(2));
  }

  let head = '';
  const probeLen = Math.min(u8.length, 512);
  for (let i = 0; i < probeLen; i++) {
    head += u8[i] < 128 ? String.fromCharCode(u8[i]) : ' ';
  }
  const encMatch =
    head.match(/<\?xml[^>]*encoding=["']([^"']+)["']/i) ||
    head.match(/charset=["']?\s*([a-z0-9._-]+)/i);
  const declared = encMatch ? encMatch[1].trim().toLowerCase() : '';
  if (declared && declared !== 'utf-8' && declared !== 'utf8') {
    try {
      return new TextDecoder(declared).decode(u8);
    } catch {}
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u8);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(u8);
    } catch {
      return new TextDecoder('utf-8').decode(u8);
    }
  }
}

/**
 * Inspects META-INF/encryption.xml content and returns true if book content (non-font)
 * is encrypted with DRM (ignores standard IDPF/Adobe font obfuscation).
 */
export function hasContentDrm(encryptionXml) {
  if (!encryptionXml || !/EncryptedData/i.test(encryptionXml)) return false;
  const blocks = encryptionXml.match(/<(?:\w+:)?EncryptedData\b[\s\S]*?<\/(?:\w+:)?EncryptedData>/gi);
  if (!blocks || !blocks.length) return false;
  for (const block of blocks) {
    const algMatch = block.match(/EncryptionMethod[^>]*Algorithm=["']([^"']+)["']/i);
    const uriMatch = block.match(/CipherReference[^>]*URI=["']([^"']+)["']/i);
    const alg = (algMatch ? algMatch[1] : '').trim().toLowerCase();
    const uri = (uriMatch ? uriMatch[1] : '').trim().toLowerCase();
    const isFontFile = /\.(ttf|otf|woff2?|eot)$/i.test(uri);
    if (FONT_OBFUSCATION_ALGS.has(alg) && isFontFile) continue;
    return true;
  }
  return false;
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

/**
 * Returns true for URLs that could execute script or inject active content.
 * Allows safe raster data: URIs (png/jpeg/gif/webp/avif), http(s), blob, and relative/fragment links.
 */
export function isDangerousUrl(value) {
  const normalized = String(value || '').replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (!normalized) return false;
  if (normalized.startsWith('javascript:') || normalized.startsWith('vbscript:')) {
    return true;
  }
  if (normalized.startsWith('data:')) {
    return !/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(normalized);
  }
  return false;
}

/**
 * Keeps safe structural/typographic inline CSS while stripping hardcoded colors,
 * backgrounds, fixed widths, positioning, and active CSS expressions.
 */
export function sanitizeInlineStyle(styleValue) {
  const kept = [];
  for (const decl of String(styleValue || '').split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!prop || !val || !ALLOWED_INLINE_STYLE_PROPS.has(prop)) continue;
    if (/expression\s*\(|javascript:|vbscript:|url\s*\(|@import|behavior\s*:/i.test(val)) {
      continue;
    }
    kept.push(prop + ': ' + val);
  }
  return kept.join('; ');
}

function cloneNodeToHtmlDoc(node, htmlDoc) {
  if (node.nodeType === 3) {
    return htmlDoc.createTextNode(node.nodeValue || '');
  }
  if (node.nodeType !== 1) return null;

  const ns = node.namespaceURI;
  const local = (node.localName || node.nodeName || '').toLowerCase();
  if (!local || DANGEROUS_ELEMENTS.has(local)) return null;

  const el =
    ns === SVG_NS || ns === MATHML_NS
      ? htmlDoc.createElementNS(ns, node.localName)
      : htmlDoc.createElement(local);

  for (const attr of Array.from(node.attributes)) {
    try {
      if (attr.namespaceURI === 'http://www.w3.org/1999/xlink') {
        el.setAttribute('xlink:' + attr.localName, attr.value);
      } else if (attr.name !== 'xmlns' && !attr.name.startsWith('xmlns:')) {
        el.setAttribute(attr.name, attr.value);
      }
    } catch {}
  }

  for (const child of Array.from(node.childNodes)) {
    const cloned = cloneNodeToHtmlDoc(child, htmlDoc);
    if (cloned) el.appendChild(cloned);
  }
  return el;
}

/**
 * Parses EPUB chapter markup as strict XHTML first so self-closing tags such as
 * `<a id="p12"/>` or `<div/>` never swallow following siblings in HTML5 mode,
 * falling back to `text/html` for non-well-formed EPUBs.
 */
function parseChapterToHtmlDoc(raw) {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(raw, 'application/xhtml+xml');
  if (!xmlDoc.getElementsByTagName('parsererror').length) {
    const xmlBody = xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.documentElement;
    if (xmlBody) {
      const htmlDoc = document.implementation.createHTMLDocument('');
      for (const child of Array.from(xmlBody.childNodes)) {
        const cloned = cloneNodeToHtmlDoc(child, htmlDoc);
        if (cloned) htmlDoc.body.appendChild(cloned);
      }
      return htmlDoc;
    }
  }
  return parser.parseFromString(raw, 'text/html');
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
  const zip = await parseZipFromBlob(blob, tr);

  const encBytes = await zip.readEntry('META-INF/encryption.xml');
  if (encBytes && hasContentDrm(decodeXmlBytes(encBytes))) {
    throw new Error(tr('errDrmProtected'));
  }

  const containerBytes = await zip.readEntry('META-INF/container.xml');
  let opfPath = null;
  if (containerBytes) {
    const cDoc = new DOMParser().parseFromString(decodeXmlBytes(containerBytes), 'application/xml');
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
  const opfDoc = new DOMParser().parseFromString(decodeXmlBytes(opfBytes), 'application/xml');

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
      if (
        props.includes('cover-image') ||
        (coverMetaId && (id === coverMetaId || href === coverMetaId || full.endsWith('/' + coverMetaId)))
      ) {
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

  const allSpineItemRefs = Array.from(opfDoc.getElementsByTagNameNS('*', 'itemref'));
  const linearRefs = allSpineItemRefs
    .filter((r) => r.getAttribute('linear') !== 'no')
    .map((r) => manifest.get(r.getAttribute('idref')))
    .filter(Boolean);
  const nonLinearRefs = allSpineItemRefs
    .filter((r) => r.getAttribute('linear') === 'no')
    .map((r) => manifest.get(r.getAttribute('idref')))
    .filter(Boolean);

  const orderedItems =
    linearRefs.length > 0
      ? linearRefs
      : nonLinearRefs.length > 0
        ? nonLinearRefs
        : Array.from(manifest.values()).filter(
            (item) => /xhtml|html/i.test(item.mt) || /\.(x?html?|htm)$/i.test(item.href),
          );

  const chapters = [];
  const pathToChapterIdx = new Map();
  for (const item of orderedItems) {
    const full = resolvePath(opfPath, item.href);
    const lower = full.toLowerCase();
    const zipEntry = zip.entries.get(lower);
    if (!zipEntry) continue;
    const idx = chapters.length;
    pathToChapterIdx.set(lower, idx);
    chapters.push({
      title: tr('fallbackSection', { n: idx + 1 }),
      href: full,
      size: Math.max(256, zipEntry.uncompSize || zipEntry.compSize || 1024),
      isGeneric: true,
    });
  }
  if (!chapters.length) throw new Error(tr('errNoChapters'));

  // Keep non-linear spine docs & extra HTML manifest items accessible for footnote/appendix links
  const auxDocs = new Map();
  for (const item of manifest.values()) {
    const isHtml = /xhtml|html/i.test(item.mt) || /\.(x?html?|htm)$/i.test(item.href);
    if (!isHtml) continue;
    const full = resolvePath(opfPath, item.href);
    const lower = full.toLowerCase();
    if (!pathToChapterIdx.has(lower) && zip.entries.has(lower)) {
      auxDocs.set(lower, { title: item.id || full.split('/').pop() || 'Note', href: full });
    }
  }

  let rawToc = [];
  let tocBasePath = opfPath;
  if (navHref) {
    const fullNav = resolvePath(opfPath, navHref);
    const navBytes = await zip.readEntry(fullNav);
    if (navBytes) {
      tocBasePath = fullNav;
      rawToc = parseNavTocXml(decodeXmlBytes(navBytes));
    }
  }
  if (!rawToc.length && ncxId && manifest.has(ncxId)) {
    const fullNcx = resolvePath(opfPath, manifest.get(ncxId).href);
    const ncxBytes = await zip.readEntry(fullNcx);
    if (ncxBytes) {
      tocBasePath = fullNcx;
      rawToc = parseNcxTocXml(decodeXmlBytes(ncxBytes));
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
    chapters: chapters.map(({ title: ct, href, size }) => ({ title: ct, href, size })),
    auxDocs,
    toc,
    coverDataUrl,
    imageMap,
    zip,
  };
}

function isInlineMediaCandidate(el) {
  const parent = el.parentElement;
  if (!parent || !INLINE_PARENT_TAGS.has(parent.tagName)) return false;

  // Check if parent has non-whitespace sibling text alongside the media element
  for (const node of Array.from(parent.childNodes)) {
    if (node === el) continue;
    if (node.nodeType === 3 && /\S/.test(node.nodeValue || '')) return true;
    if (node.nodeType === 1 && !['BR', 'IMG', 'SVG'].includes(node.tagName)) {
      if (/\S/.test(node.textContent || '')) return true;
    }
  }

  const w = parseFloat(el.getAttribute('width') || '');
  const h = parseFloat(el.getAttribute('height') || '');
  if ((w > 0 && w <= 48) || (h > 0 && h <= 44)) return true;

  const cls = String(el.getAttribute('class') || '');
  if (/\b(inline|glyph|char|icon|emoji|math|formula|eqn)\b/i.test(cls)) return true;
  return false;
}

function shouldDarkAdaptSvg(svgEl) {
  // Ignore embedded raster cover wrappers (`<svg><image .../></svg>`)
  if (svgEl.querySelector('image')) return false;
  const serialized = svgEl.outerHTML || '';
  const hasDarkInk =
    /(?:stroke|fill)=["'](?:#0{3,6}|#1[0-9a-f]{5}|#2[0-9a-f]{5}|#3[0-9a-f]{5}|black|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\))["']/i.test(
      serialized,
    ) ||
    !/(?:stroke|fill)=/i.test(serialized);
  const hasLightBackdrop = /<rect[^>]*fill=["'](?:#f{3,6}|#e[0-9a-f]{5}|white|rgb\(\s*255)/i.test(
    serialized,
  );
  return hasDarkInk && !hasLightBackdrop;
}

function hasChildBlockElement(el) {
  for (const child of Array.from(el.children)) {
    if (CONTAINER_BLOCK_TAGS.has(child.tagName)) return true;
    if (hasChildBlockElement(child)) return true;
  }
  return false;
}

/**
 * Sanitizes an EPUB XHTML entry (either a linear chapter or an auxiliary non-linear doc)
 * into clean native HTML ready for direct top-level DOM rendering.
 */
export async function loadAndSanitizeEntry(book, entryHref, blockPrefix, fallbackTitle, t) {
  const tr = t || ((k) => k);
  const rawBytes = await book.zip.readEntry(entryHref);
  if (!rawBytes) {
    return {
      html: '<p>' + tr('fallbackEmptyChapter') + '</p>',
      heading: fallbackTitle,
      upgradedTitle: false,
      objectUrls: [],
    };
  }
  const raw = decodeXmlBytes(rawBytes);
  const doc = parseChapterToHtmlDoc(raw);

  // Strip dangerous elements (handles both HTML and SVG mixed-case local names)
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    if (DANGEROUS_ELEMENTS.has((el.localName || el.tagName || '').toLowerCase())) {
      el.remove();
    }
  }

  const neededImgs = new Map();
  doc.body.querySelectorAll('img, image').forEach((el) => {
    const isSvgImage = (el.localName || el.tagName).toLowerCase() === 'image';
    const attrVal = isSvgImage
      ? el.getAttribute('xlink:href') || el.getAttribute('href')
      : el.getAttribute('src');
    if (!attrVal || /^(https?:|data:|blob:)/i.test(attrVal)) return;
    const resolved = resolvePath(entryHref, attrVal).toLowerCase();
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
  doc.body.querySelectorAll('*').forEach((el) => {
    const tagLower = (el.localName || el.tagName || '').toLowerCase();
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || STRIPPED_ATTRS.has(name)) {
        el.removeAttribute(attr.name);
      } else if (name === 'style') {
        const cleaned = sanitizeInlineStyle(attr.value);
        if (cleaned) el.setAttribute('style', cleaned);
        else el.removeAttribute(attr.name);
      } else if (URL_ATTRS.has(name)) {
        if (tagLower === 'use' && !String(attr.value || '').trim().startsWith('#')) {
          el.removeAttribute(attr.name);
        } else if (isDangerousUrl(attr.value)) {
          if (tagLower === 'a' && name === 'href') el.setAttribute(attr.name, '#');
          else el.removeAttribute(attr.name);
        }
      }
    }

    if (tagLower === 'img' || tagLower === 'svg') {
      if (isInlineMediaCandidate(el)) {
        el.classList.add('epub-inline-media');
      }
      if (tagLower === 'svg' && shouldDarkAdaptSvg(el)) {
        el.classList.add('epub-dark-adapt');
      }
    }

    if (BLOCK_TAGS.has(el.tagName)) {
      el.setAttribute('data-block-id', blockPrefix + '-b' + blockId++);
    }
  });

  // Fallback for DIV-based chapters (common in converted / web-novel EPUBs):
  // assign anchor IDs to leaf text DIVs not inside an already-tagged block.
  doc.body.querySelectorAll('div, section, article').forEach((el) => {
    if (el.hasAttribute('data-block-id')) return;
    if (el.closest('[data-block-id]')) return;
    if (hasChildBlockElement(el)) return;
    if (!/\S/.test(el.textContent || '') && !el.querySelector('img, svg')) return;
    el.setAttribute('data-block-id', blockPrefix + '-b' + blockId++);
    if (el.tagName === 'DIV') el.classList.add('epub-div-para');
  });

  const heading = cleanText(doc.body.querySelector('h1,h2,h3')?.textContent, 120);
  const upgradedTitle = Boolean(heading && /^(第 \d+ 节|Section \d+)$/.test(fallbackTitle));
  return { html: doc.body.innerHTML, heading: heading || fallbackTitle, upgradedTitle, objectUrls };
}

export async function loadAndSanitizeChapter(book, chapterIdx, t) {
  const ch = book.chapters[chapterIdx];
  const res = await loadAndSanitizeEntry(book, ch.href, 'ch' + chapterIdx, ch.title, t);
  if (res.upgradedTitle) {
    ch.title = res.heading;
  }
  return res;
}
