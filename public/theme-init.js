'use strict';
(() => {
  const storageKey = 'pocketbeam.theme-mode.v1';
  const root = document.documentElement;
  let mode = 'system';
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark' || saved === 'system') mode = saved;
  } catch {
    // Device preference remains available when browser storage is restricted.
  }
  let prefersDark = false;
  try {
    prefersDark = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    // Fall back to the light palette when the media query API is unavailable.
  }
  const theme = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
  root.dataset.theme = theme;
  root.dataset.themeMode = mode;
  root.style.colorScheme = theme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = theme === 'dark' ? '#0b141c' : '#f5f8fa';
})();
