import { useEffect } from 'react';

// Literata — the serif Google built for long-form screen reading (Play Books). Loaded only when
// this section mounts, so no other page pays for it or changes.
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400..700;1,7..72,400..700&display=swap';
export function useReadingFont() {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = FONT_HREF;
    document.head.appendChild(l);
  }, []);
}

// Reader preferences, set on the section wrapper as CSS variables (see readerVars).
export const READER_SIZES = { sm: '1rem', md: '1.125rem', lg: '1.25rem' };
export const READER_FONTS = { serif: "'Literata', 'Source Serif 4', Georgia, serif", sans: "'Inter', system-ui, sans-serif" };
export const readerVars = ({ size = 'md', font = 'serif' } = {}) => ({
  '--tdh-fs': READER_SIZES[size] || READER_SIZES.md,
  '--tdh-read-font': READER_FONTS[font] || READER_FONTS.serif,
});
