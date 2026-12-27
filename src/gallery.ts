import type { GalleryItem } from './types';

/**
 * Logika murni Galeri Kegiatan (koleksi mosques/{mosqueId}/gallery).
 * Portal hanya menampilkan foto status 'approved' + isActive; draft dan
 * nonaktif tidak pernah tampil publik. Urut tanggal terbaru dulu.
 */
export const GALLERY_LIMIT = 30;
export const GALLERY_HOME_LIMIT = 6;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPublic(item: GalleryItem): boolean {
  return item.status === 'approved'
    && item.isActive === true
    && DATE_RE.test(item.date)
    && Boolean(item.thumbUrl || item.photoUrl);
}

function newestFirst(a: GalleryItem, b: GalleryItem): number {
  // Tanggal YYYY-MM-DD urut leksikal = urut waktu; id jadi penentu stabil.
  return b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
}

/** Foto publik terurut terbaru, maks `limit` (bawaan 30 untuk halaman penuh). */
export function selectGallery(
  items: readonly GalleryItem[],
  limit: number = GALLERY_LIMIT,
): GalleryItem[] {
  return items.filter(isPublic).sort(newestFirst).slice(0, Math.max(0, limit));
}

/** Maks 6 foto terbaru untuk bagian Galeri Kegiatan di Beranda. */
export function homeGallery(items: readonly GalleryItem[]): GalleryItem[] {
  return selectGallery(items, GALLERY_HOME_LIMIT);
}

/** Foto publik yang ditandai showOnTv, ikut rotasi TV bersama poster. */
export function tvGallery(items: readonly GalleryItem[]): GalleryItem[] {
  return selectGallery(items).filter((item) => item.showOnTv === true);
}
