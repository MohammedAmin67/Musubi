/** Generic four-pane glyph (lucide has no brand icons). */
export function WindowsGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <rect x="1" y="1" width="7.2" height="7.2" rx="0.6" />
      <rect x="9.8" y="1" width="7.2" height="7.2" rx="0.6" />
      <rect x="1" y="9.8" width="7.2" height="7.2" rx="0.6" />
      <rect x="9.8" y="9.8" width="7.2" height="7.2" rx="0.6" />
    </svg>
  );
}
