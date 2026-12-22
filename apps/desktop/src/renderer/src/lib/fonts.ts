import hankenLatin from '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url';

/**
 * Hanken Grotesk ships as one Latin variable file. Loading it through the FontFace API (rather than the
 * package's CSS) keeps the bundle to the Latin subset only. Shippori Mincho B1 (500, Latin) is a plain CSS import in main.tsx.
 * Japanese text (結び) falls back to Yu Mincho, as on the website.
 */
export function loadFonts(): void {
  const face = new FontFace('Hanken Grotesk', `url(${hankenLatin}) format('woff2')`, { weight: '100 900', style: 'normal', display: 'swap' });
  void face.load().then((f) => document.fonts.add(f)).catch(() => undefined);
}
