export interface OpfManifestItem {
  id: string;
  href: string;
  mediaType: string;
  properties: string;
}

export interface ParsedOpf {
  title: string;
  author: string;
  language: string;
  spineIds: string[];
  manifest: Map<string, OpfManifestItem>;
  ncxId?: string;
  navHref?: string;
}

export interface RawTocEntry {
  label: string;
  href: string;
  depth: number;
}

/**
 * Resolves a relative path inside an EPUB ZIP archive against a base file path.
 */
export function resolveEpubPath(baseFilePath: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0].split('?')[0].trim();
  if (!cleanHref) {
    return baseFilePath;
  }

  let decodedHref = cleanHref;
  try {
    decodedHref = decodeURIComponent(cleanHref);
  } catch {
    // Keep original if malformed percent-encoding
  }

  if (decodedHref.startsWith('/')) {
    return decodedHref.replace(/^\/+/, '');
  }

  const baseParts = baseFilePath.split('/');
  baseParts.pop(); // remove filename

  const relParts = decodedHref.split('/');
  const resolved: string[] = [...baseParts];

  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }

  return resolved.join('/');
}

/**
 * Parses HTML/XML tag attributes from a tag opening string.
 */
function parseAttributes(tagStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tagStr)) !== null) {
    attrs[match[1].toLowerCase()] = decodeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

export function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return decodeXmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts the OPF rootfile path from META-INF/container.xml.
 */
export function parseContainerXml(xml: string): string | null {
  const match = xml.match(/<rootfile\b[^>]*>/i);
  if (!match) return null;
  const attrs = parseAttributes(match[0]);
  return attrs['full-path'] || null;
}

/**
 * Parses an EPUB 2/3 OPF package document into metadata, manifest, and spine order.
 */
export function parseOpfXml(xml: string): ParsedOpf {
  const titleMatch = xml.match(/<(?:dc:)?title\b[^>]*>([\s\S]*?)<\/(?:dc:)?title>/i);
  const authorMatch = xml.match(/<(?:dc:)?creator\b[^>]*>([\s\S]*?)<\/(?:dc:)?creator>/i);
  const langMatch = xml.match(/<(?:dc:)?language\b[^>]*>([\s\S]*?)<\/(?:dc:)?language>/i);

  const title = titleMatch ? stripTags(titleMatch[1]) : '未命名 EPUB';
  const author = authorMatch ? stripTags(authorMatch[1]) : '';
  const language = langMatch ? stripTags(langMatch[1]) : 'zh-CN';

  const manifest = new Map<string, OpfManifestItem>();
  let navHref: string | undefined;
  let ncxFallbackId: string | undefined;

  const itemRegex = /<item\b[^>]*>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRegex.exec(xml)) !== null) {
    const attrs = parseAttributes(itemMatch[0]);
    if (!attrs.id || !attrs.href) continue;
    const item: OpfManifestItem = {
      id: attrs.id,
      href: attrs.href,
      mediaType: attrs['media-type'] || '',
      properties: attrs.properties || '',
    };
    manifest.set(item.id, item);

    if (item.properties.split(/\s+/).includes('nav')) {
      navHref = item.href;
    }
    if (item.mediaType === 'application/x-dtbncx+xml') {
      ncxFallbackId = item.id;
    }
  }

  const spineTagMatch = xml.match(/<spine\b[^>]*>/i);
  const spineAttrs = spineTagMatch ? parseAttributes(spineTagMatch[0]) : {};
  const ncxId = spineAttrs.toc || ncxFallbackId;

  const spineIds: string[] = [];
  const spineBodyMatch = xml.match(/<spine\b[^>]*>([\s\S]*?)<\/spine>/i);
  if (spineBodyMatch) {
    const itemrefRegex = /<itemref\b[^>]*>/gi;
    let refMatch: RegExpExecArray | null;
    while ((refMatch = itemrefRegex.exec(spineBodyMatch[1])) !== null) {
      const attrs = parseAttributes(refMatch[0]);
      if (attrs.idref && attrs.linear !== 'no') {
        spineIds.push(attrs.idref);
      }
    }
  }

  return {
    title: title || '未命名 EPUB',
    author,
    language,
    spineIds,
    manifest,
    ncxId,
    navHref,
  };
}

/**
 * Parses EPUB 2 NCX navigation table into flat TOC entries with nesting depth.
 */
export function parseNcxToc(ncxXml: string): RawTocEntry[] {
  const entries: RawTocEntry[] = [];
  const tokenRegex = /<navPoint\b[^>]*>|<\/navPoint>|<navLabel\b[^>]*>[\s\S]*?<\/navLabel>|<content\b[^>]*>/gi;

  let depth = 0;
  const labelStack: Array<{ label: string; href: string; depth: number; emitted: boolean }> = [];
  let token: RegExpExecArray | null;

  while ((token = tokenRegex.exec(ncxXml)) !== null) {
    const raw = token[0];
    if (/^<navPoint\b/i.test(raw)) {
      labelStack.push({ label: '', href: '', depth, emitted: false });
      depth += 1;
    } else if (/^<\/navPoint>/i.test(raw)) {
      const top = labelStack.pop();
      if (top && !top.emitted && top.label && top.href) {
        entries.push({ label: top.label, href: top.href, depth: top.depth });
      }
      depth = Math.max(0, depth - 1);
    } else if (/^<navLabel\b/i.test(raw)) {
      const top = labelStack[labelStack.length - 1];
      if (top) {
        const textMatch = raw.match(/<text\b[^>]*>([\s\S]*?)<\/text>/i);
        top.label = textMatch ? stripTags(textMatch[1]) : stripTags(raw);
      }
    } else if (/^<content\b/i.test(raw)) {
      const top = labelStack[labelStack.length - 1];
      if (top && !top.emitted) {
        const attrs = parseAttributes(raw);
        top.href = attrs.src || '';
        if (top.label && top.href) {
          entries.push({ label: top.label, href: top.href, depth: top.depth });
          top.emitted = true;
        }
      }
    }
  }

  return entries;
}

/**
 * Parses EPUB 3 Navigation Document (nav.xhtml) into TOC entries.
 */
export function parseNavToc(navHtml: string): RawTocEntry[] {
  const tocNavMatch =
    navHtml.match(/<nav\b[^>]*epub:type\s*=\s*["'][^"']*\btoc\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i) ||
    navHtml.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/i);
  if (!tocNavMatch) return [];

  const body = tocNavMatch[1];
  const entries: RawTocEntry[] = [];
  const tokenRegex = /<ol\b[^>]*>|<\/ol>|<a\b[^>]*>([\s\S]*?)<\/a>/gi;
  let depth = -1;
  let token: RegExpExecArray | null;

  while ((token = tokenRegex.exec(body)) !== null) {
    const raw = token[0];
    if (/^<ol\b/i.test(raw)) {
      depth += 1;
    } else if (/^<\/ol>/i.test(raw)) {
      depth = Math.max(-1, depth - 1);
    } else if (/^<a\b/i.test(raw)) {
      const attrs = parseAttributes(raw);
      const label = stripTags(token[1] || '');
      if (attrs.href && label) {
        entries.push({
          label,
          href: attrs.href,
          depth: Math.max(0, depth),
        });
      }
    }
  }

  return entries;
}

/**
 * Strips hostile inline CSS properties (like hardcoded black text, white backgrounds,
 * fixed pixel widths, or absolute positioning) that break dark mode and fluid reflow.
 */
export function sanitizeInlineStyle(styleValue: string): string {
  const bannedProps = new Set([
    'color',
    'background',
    'background-color',
    'font-family',
    'font-size',
    'line-height',
    'width',
    'min-width',
    'max-width',
    'margin-left',
    'margin-right',
    'padding-left',
    'padding-right',
    'position',
    'left',
    'right',
    'top',
    'bottom',
    'white-space',
  ]);

  const kept: string[] = [];
  for (const decl of styleValue.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!prop || !val || bannedProps.has(prop)) continue;
    if (/expression\s*\(|javascript:|url\s*\(/i.test(val)) continue;
    kept.push(`${prop}: ${val}`);
  }

  return kept.join('; ');
}

/**
 * Extracts and sanitizes EPUB chapter XHTML for safe native-DOM rendering:
 * - Removes scripts, styles, iframes, objects, forms, event handlers, javascript: links
 * - Neutralizes inline colors/fixed widths so dark mode & responsive reflow always work
 * - Resolves image sources via provided assetUrlResolver
 * - Injects deterministic `data-block-id` attributes on block elements for scroll-anchor locking
 */
export function sanitizeEpubHtml(
  rawXhtml: string,
  chapterIndex: number,
  assetUrlResolver?: (src: string) => string | undefined,
): { html: string; firstHeading: string; textLength: number } {
  const bodyMatch = rawXhtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let html = bodyMatch ? bodyMatch[1] : rawXhtml;

  // Strip dangerous / layout-breaking tags completely
  html = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<link\b[^>]*\/?>/gi, '')
    .replace(/<meta\b[^>]*\/?>/gi, '');

  // Strip inline event handlers (onclick, onload, onerror, etc.)
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize javascript: URLs in href/src
  html = html.replace(
    /\b(href|src)\s*=\s*(?:"(\s*javascript:[^"]*)"|'(\s*javascript:[^']*)')/gi,
    '$1="#"',
  );

  // Strip legacy HTML color/bgcolor/width/height attributes on layout elements (keep img/svg viewBox)
  html = html.replace(/\s+(?:bgcolor|text|link|vlink|alink)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');

  // Sanitize inline style attributes so dark mode and fluid wrapping are never broken
  html = html.replace(/\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_m, dVal, sVal) => {
    const cleaned = sanitizeInlineStyle(dVal ?? sVal ?? '');
    return cleaned ? ` style="${cleaned}"` : '';
  });

  // Rewrite image src / SVG xlink:href if a resolver is provided
  if (assetUrlResolver) {
    html = html.replace(
      /(<(?:img|image)\b[^>]*?\b(?:src|xlink:href|href)\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi,
      (full, prefix, dSrc, sSrc) => {
        const original = dSrc ?? sSrc ?? '';
        if (!original || /^(?:https?:|data:|blob:)/i.test(original)) {
          return full;
        }
        const resolved = assetUrlResolver(original);
        return resolved ? `${prefix}"${resolved}"` : full;
      },
    );
  }

  // Inject deterministic data-block-id attributes on major reading blocks for scroll-anchor locking
  let blockCounter = 0;
  html = html.replace(
    /<(h1|h2|h3|h4|h5|h6|p|blockquote|pre|ul|ol|figure|table)(\b[^>]*?)>/gi,
    (_match, tag, rest) => {
      if (/\bdata-block-id\s*=/i.test(rest)) {
        return `<${tag}${rest}>`;
      }
      const id = `ch${chapterIndex}-b${blockCounter++}`;
      return `<${tag} data-block-id="${id}"${rest}>`;
    },
  );

  const headingMatch = html.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const firstHeading = headingMatch ? stripTags(headingMatch[1]) : '';
  const textLength = stripTags(html).length;

  return {
    html: html.trim(),
    firstHeading,
    textLength,
  };
}
