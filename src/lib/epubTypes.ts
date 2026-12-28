export type ThemeMode = 'dark' | 'system' | 'light';
export type ResolvedTheme = 'dark' | 'light';
export type FontFamilyMode = 'sans' | 'serif';
export type LayoutTier = 'wide' | 'split' | 'compact';

export interface EpubTocItem {
  id: string;
  label: string;
  href: string;
  chapterIndex: number;
  fragment?: string;
  depth: number;
}

export interface EpubChapter {
  id: string;
  href: string;
  title: string;
  html: string;
  textLength: number;
}

export interface EpubBook {
  title: string;
  author: string;
  language: string;
  fileName: string;
  isSample: boolean;
  chapters: EpubChapter[];
  toc: EpubTocItem[];
  objectUrls: string[];
}

export interface LayoutMetrics {
  tier: LayoutTier;
  containerWidth: number;
  sheetMaxWidth: number;
  horizontalPadding: number;
  baseFontSize: number;
  lineHeight: number;
  h1Scale: number;
  h2Scale: number;
  canDockToc: boolean;
  compactToolbar: boolean;
}

export interface ReadingAnchor {
  blockId: string;
  offsetRatio: number;
  fallbackScrollRatio: number;
}
