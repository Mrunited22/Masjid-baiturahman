import type { MosqueConfig } from './types';

export const FEATURE_KEYS = [
  'poster', 'cashReport', 'fridayOfficers', 'studySchedule', 'infaq',
  'tvMode', 'youtube', 'dailyHadith', 'services', 'lostAndFound', 'feedback',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

/**
 * Migrasi flag fitur (kompatibilitas config lama):
 * - Config contoh lama menyimpan youtube/dailyHadith/services/lostAndFound/
 *   feedback = false dan poster/cashReport/fridayOfficers/studySchedule/
 *   infaq/tvMode = true, padahal portal dulu menampilkan semuanya.
 * - Config lama (tanpa featuresVersion): flag contoh-false dianggap HIDUP
 *   (false di sana ambigu: contoh atau pilihan admin), sedangkan flag
 *   contoh-true yang false pasti pilihan admin sehingga tetap dihormati.
 *   Flag yang tidak ada dianggap hidup.
 * - Config baru: admin menyimpan featuresVersion >= 1 bersama semua flag
 *   eksplisit; sejak itu false apa pun dihormati persis.
 */
const LEGACY_EXAMPLE_FALSE: ReadonlySet<string> = new Set([
  'youtube', 'dailyHadith', 'services', 'lostAndFound', 'feedback',
]);

export function resolveFeatures(
  raw: Record<string, unknown> | undefined,
  featuresVersion: unknown,
): Record<string, boolean> {
  const explicit = typeof featuresVersion === 'number' && featuresVersion >= 1;
  const resolved: Record<string, boolean> = {};
  for (const key of FEATURE_KEYS) {
    const value = raw?.[key];
    if (value === true) resolved[key] = true;
    else if (value === false) resolved[key] = !explicit && LEGACY_EXAMPLE_FALSE.has(key);
    else resolved[key] = true;
  }
  return resolved;
}

export function featureOn(config: MosqueConfig, key: FeatureKey): boolean {
  return resolveFeatures(config.features, config.featuresVersion)[key];
}
