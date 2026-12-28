import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResolvedTheme, ThemeMode } from '../lib/epubTypes';

const STORAGE_KEY = 'inkleaf-theme-mode';

function readSystemDarkPreference(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readInitialThemeState(): { mode: ThemeMode; userExplicit: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'dark' || raw === 'system' || raw === 'light') {
      return { mode: raw, userExplicit: true };
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  // If system is already dark, stay in 'system' so live OS changes auto-sync;
  // otherwise default to dark mode while still listening for live OS changes.
  return {
    mode: readSystemDarkPreference() ? 'system' : 'dark',
    userExplicit: false,
  };
}

export function useColorScheme() {
  const initialRef = useRef<{ mode: ThemeMode; userExplicit: boolean } | null>(null);
  if (!initialRef.current) {
    initialRef.current = readInitialThemeState();
  }

  const [themeMode, setThemeModeState] = useState<ThemeMode>(initialRef.current.mode);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(readSystemDarkPreference);
  const userExplicitRef = useRef<boolean>(initialRef.current.userExplicit);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(media.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
      // Automatically follow live OS color-scheme changes unless the user explicitly pinned a mode
      if (!userExplicitRef.current) {
        setThemeModeState('system');
      }
    };

    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    themeMode === 'dark'
      ? 'dark'
      : themeMode === 'light'
        ? 'light'
        : systemPrefersDark
          ? 'dark'
          : 'light';

  useEffect(() => {
    const isDark = resolvedTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }, [resolvedTheme]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    userExplicitRef.current = true;
    setThemeModeState(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const cycleThemeMode = useCallback(() => {
    userExplicitRef.current = true;
    setThemeModeState((prev) => {
      const next: ThemeMode =
        prev === 'dark' ? 'system' : prev === 'system' ? 'light' : 'dark';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }, []);

  return {
    themeMode,
    resolvedTheme,
    systemScheme: (systemPrefersDark ? 'dark' : 'light') as ResolvedTheme,
    setThemeMode,
    cycleThemeMode,
  };
}
