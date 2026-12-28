import JSZip from 'jszip';
import {
  parseContainerXml,
  parseNavToc,
  parseNcxToc,
  parseOpfXml,
  resolveEpubPath,
  sanitizeEpubHtml,
} from './epubSanitizer';
import type { EpubBook, EpubChapter, EpubTocItem } from './epubTypes';

function normalizeZipKey(path: string): string {
  return path.replace(/^\/+/, '').replace(/\\/g, '/');
}

function getZipFileCaseInsensitive(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const normalized = normalizeZipKey(targetPath);
  const exact = zip.file(normalized);
  if (exact) return exact;

  const lower = normalized.toLowerCase();
  for (const key of Object.keys(zip.files)) {
    if (normalizeZipKey(key).toLowerCase() === lower) {
      return zip.files[key];
    }
  }
  return null;
}

function guessMimeType(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    case 'avif':
      return 'image/avif';
    default:
      return 'application/octet-stream';
  }
}

export function revokeEpubUrls(book: EpubBook | null): void {
  if (!book) return;
  for (const url of book.objectUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore already revoked URLs
    }
  }
}

export async function loadEpubFromBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string,
  options?: { isSample?: boolean },
): Promise<EpubBook> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('无法解析该文件，请确认它是有效的 .epub 电子书文件。');
  }

  const containerObj = getZipFileCaseInsensitive(zip, 'META-INF/container.xml');
  let opfPath: string | null = null;

  if (containerObj) {
    const containerXml = await containerObj.async('text');
    opfPath = parseContainerXml(containerXml);
  }

  // Fallback: locate first .opf file if container.xml is non-standard
  if (!opfPath) {
    const opfKey = Object.keys(zip.files).find((k) => /\.opf$/i.test(k));
    opfPath = opfKey || null;
  }

  if (!opfPath) {
    throw new Error('未在 EPUB 中找到 OPF 目录清单（META-INF/container.xml 或 .opf）。');
  }

  const opfObj = getZipFileCaseInsensitive(zip, opfPath);
  if (!opfObj) {
    throw new Error(`找不到 OPF 清单文件：${opfPath}`);
  }

  const opfXml = await opfObj.async('text');
  const opf = parseOpfXml(opfXml);

  // Extract image assets into Blob URLs so embedded illustrations display crisply
  const assetUrlMap = new Map<string, string>();
  const objectUrls: string[] = [];

  const assetEntries = Array.from(opf.manifest.values()).filter(
    (item) =>
      item.mediaType.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(item.href),
  );

  await Promise.all(
    assetEntries.map(async (item) => {
      const fullPath = resolveEpubPath(opfPath!, item.href);
      const fileObj = getZipFileCaseInsensitive(zip, fullPath);
      if (!fileObj) return;
      const bytes = await fileObj.async('uint8array');
      const mime = item.mediaType || guessMimeType(fullPath);
      const blob = new Blob([bytes as BlobPart], { type: mime });
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      assetUrlMap.set(normalizeZipKey(fullPath).toLowerCase(), url);
    }),
  );

  // Build ordered chapter list from spine
  const chapters: EpubChapter[] = [];
  const pathToChapterIndex = new Map<string, number>();

  const spineItems =
    opf.spineIds.length > 0
      ? opf.spineIds
          .map((id) => opf.manifest.get(id))
          .filter((item): item is NonNullable<typeof item> => Boolean(item))
      : Array.from(opf.manifest.values()).filter((item) =>
          /xhtml|html/i.test(item.mediaType) || /\.(x?html?|htm)$/i.test(item.href),
        );

  for (const item of spineItems) {
    const chapterFullPath = resolveEpubPath(opfPath, item.href);
    const chapterObj = getZipFileCaseInsensitive(zip, chapterFullPath);
    if (!chapterObj) continue;

    const rawXhtml = await chapterObj.async('text');
    const chapterIndex = chapters.length;

    const { html, firstHeading, textLength } = sanitizeEpubHtml(
      rawXhtml,
      chapterIndex,
      (src) => {
        const resolvedImgPath = resolveEpubPath(chapterFullPath, src);
        return assetUrlMap.get(normalizeZipKey(resolvedImgPath).toLowerCase());
      },
    );

    if (!html && textLength === 0) continue;

    const normalizedChapterKey = normalizeZipKey(chapterFullPath).toLowerCase();
    pathToChapterIndex.set(normalizedChapterKey, chapterIndex);

    chapters.push({
      id: item.id,
      href: chapterFullPath,
      title: firstHeading || `第 ${chapterIndex + 1} 节`,
      html,
      textLength,
    });
  }

  if (chapters.length === 0) {
    revokeEpubUrls({
      title: '',
      author: '',
      language: '',
      fileName,
      isSample: Boolean(options?.isSample),
      chapters: [],
      toc: [],
      objectUrls,
    });
    throw new Error('未能从该 EPUB 中读取到可显示的章节内容（可能受 DRM 加密保护）。');
  }

  // Parse TOC (EPUB 3 nav.xhtml preferred, fallback to EPUB 2 NCX, fallback to chapter headings)
  let rawToc: Array<{ label: string; href: string; depth: number }> = [];
  let tocBasePath = opfPath;

  if (opf.navHref) {
    const navFullPath = resolveEpubPath(opfPath, opf.navHref);
    const navObj = getZipFileCaseInsensitive(zip, navFullPath);
    if (navObj) {
      tocBasePath = navFullPath;
      rawToc = parseNavToc(await navObj.async('text'));
    }
  }

  if (rawToc.length === 0 && opf.ncxId) {
    const ncxItem = opf.manifest.get(opf.ncxId);
    if (ncxItem) {
      const ncxFullPath = resolveEpubPath(opfPath, ncxItem.href);
      const ncxObj = getZipFileCaseInsensitive(zip, ncxFullPath);
      if (ncxObj) {
        tocBasePath = ncxFullPath;
        rawToc = parseNcxToc(await ncxObj.async('text'));
      }
    }
  }

  const toc: EpubTocItem[] = [];
  for (let i = 0; i < rawToc.length; i++) {
    const entry = rawToc[i];
    const [rawPath, fragment] = entry.href.split('#');
    const resolvedPath = resolveEpubPath(tocBasePath, rawPath);
    const chapterIndex = pathToChapterIndex.get(normalizeZipKey(resolvedPath).toLowerCase());
    if (chapterIndex === undefined) continue;

    // Also upgrade generic chapter title from TOC label
    if (chapters[chapterIndex].title.startsWith('第 ') && entry.label) {
      chapters[chapterIndex].title = entry.label;
    }

    toc.push({
      id: `toc-${i}`,
      label: entry.label,
      href: resolvedPath,
      chapterIndex,
      fragment,
      depth: entry.depth,
    });
  }

  if (toc.length === 0) {
    chapters.forEach((ch, idx) => {
      toc.push({
        id: `toc-ch-${idx}`,
        label: ch.title,
        href: ch.href,
        chapterIndex: idx,
        depth: 0,
      });
    });
  }

  return {
    title: opf.title || fileName.replace(/\.epub$/i, ''),
    author: opf.author,
    language: opf.language,
    fileName,
    isSample: Boolean(options?.isSample),
    chapters,
    toc,
    objectUrls,
  };
}
