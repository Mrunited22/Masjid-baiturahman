/** Logika poster pengumuman Beranda: geser otomatis ±5 detik, swipe manual. */
export const POSTER_INTERVAL_MS = 5000;
/** Sesudah disentuh/di-swipe, poster diam dulu sekian lama lalu lanjut. */
export const POSTER_RESUME_MS = 8000;

export function nextPosterIndex(index: number, count: number, direction: 1 | -1): number {
  if (count < 2) return 0;
  return (((index + direction) % count) + count) % count;
}

/** Satu poster tidak bergerak; gerak otomatis mati saat jeda / reduced-motion. */
export function shouldAutoSlide(
  count: number,
  paused: boolean,
  reducedMotion: boolean,
): boolean {
  return count > 1 && !paused && !reducedMotion;
}
