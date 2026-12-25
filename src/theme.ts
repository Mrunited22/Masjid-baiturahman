/**
 * Preset warna tema portal + TV. Id persis yang disimpan admin di
 * config.theme.preset. Warna tiap preset didefinisikan sebagai CSS
 * variables di styles.css (html[data-preset="..."]).
 */
export const THEME_PRESETS = [
  'zamrud', 'navy-emas', 'teal', 'coklat-hangat', 'ungu-lembut',
] as const;

export type ThemePreset = (typeof THEME_PRESETS)[number];

export const DEFAULT_THEME_PRESET: ThemePreset = 'zamrud';

/**
 * Config lama ('emerald-gold'), kosong, atau nilai asing apa pun jatuh
 * aman ke zamrud. Nilai yang dikenal diterima apa adanya (huruf besar /
 * spasi tepi dari admin dinormalkan, hasil akhir selalu id persis).
 */
export function resolveThemePreset(value: unknown): ThemePreset {
  if (typeof value !== 'string') return DEFAULT_THEME_PRESET;
  const normalized = value.trim().toLowerCase();
  return (THEME_PRESETS as readonly string[]).includes(normalized)
    ? (normalized as ThemePreset)
    : DEFAULT_THEME_PRESET;
}

/** Warna bilah browser (meta theme-color) mengikuti warna utama preset. */
export const THEME_META_COLOR: Record<ThemePreset, string> = {
  zamrud: '#073d2e',
  'navy-emas': '#12263f',
  teal: '#0a4f4a',
  'coklat-hangat': '#57330f',
  'ungu-lembut': '#3f3266',
};
