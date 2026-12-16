export type FileKind = 'doc' | 'image' | 'installer' | 'archive' | 'video';

export interface DemoFile {
  name: string;
  kind: FileKind;
  /** Stage position in percent (centre of the chip). */
  x: number;
  y: number;
  /** Parallax depth: higher is nearer. */
  depth: number;
  /** Shown on small screens too; the rest are desktop-only to keep mobile calm and cheap. */
  mobile: boolean;
}

export const demoFiles: readonly DemoFile[] = [
  { name: 'Resume_final_v3.pdf', kind: 'doc', x: 14, y: 16, depth: 1.0, mobile: true },
  { name: 'Setup_x64.exe', kind: 'installer', x: 32, y: 9, depth: 0.7, mobile: false },
  { name: 'wallpaper_4k.jpg', kind: 'image', x: 56, y: 20, depth: 1.2, mobile: true },
  { name: 'tax-2024.xlsx', kind: 'doc', x: 80, y: 12, depth: 0.8, mobile: true },
  { name: 'holiday-0231.png', kind: 'image', x: 88, y: 31, depth: 1.1, mobile: false },
  { name: 'Driver_pack.zip', kind: 'archive', x: 68, y: 38, depth: 0.6, mobile: true },
  { name: 'notes.docx', kind: 'doc', x: 42, y: 33, depth: 1.3, mobile: false },
  { name: 'receipt_march.pdf', kind: 'doc', x: 18, y: 42, depth: 0.9, mobile: true },
  { name: 'ISO_win11.iso', kind: 'installer', x: 82, y: 52, depth: 1.0, mobile: true },
  { name: 'logo_v7.svg', kind: 'image', x: 60, y: 56, depth: 0.7, mobile: false },
  { name: 'thesis_draft.docx', kind: 'doc', x: 92, y: 8, depth: 0.6, mobile: false },
  { name: 'game_launcher.exe', kind: 'installer', x: 8, y: 30, depth: 0.8, mobile: false },
  { name: 'lecture-04.mp4', kind: 'video', x: 48, y: 47, depth: 1.1, mobile: true },
  { name: 'boarding-pass.pdf', kind: 'doc', x: 74, y: 66, depth: 1.3, mobile: false },
  { name: 'icons.zip', kind: 'archive', x: 28, y: 58, depth: 0.6, mobile: false },
  { name: 'project_brief.pdf', kind: 'doc', x: 66, y: 7, depth: 1.0, mobile: false },
  { name: 'screenshot_118.png', kind: 'image', x: 36, y: 50, depth: 0.9, mobile: false },
  { name: 'fonts.zip', kind: 'archive', x: 86, y: 72, depth: 0.7, mobile: false },
];
