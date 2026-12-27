import type { PortalData } from './types';

const CACHE_KEY = 'portal-masjid-data-v1';
/** Batas aman JSON cache; foto/poster data URI besar dipangkas bertahap. */
const MAX_CACHE_CHARS = 1500000;

export function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage penuh/diblokir: abaikan, aplikasi tetap jalan.
  }
}

function isDataUri(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:');
}

/**
 * Salinan untuk cache: gambar data URI dipangkas bila JSON terlalu besar,
 * urutan poster -> QRIS/logo -> foto hero (hero dipertahankan paling lama).
 */
function cacheCopy(data: PortalData): PortalData {
  const copy = JSON.parse(JSON.stringify(data)) as PortalData;
  if (!Array.isArray(copy.gallery)) copy.gallery = [];
  const size = () => JSON.stringify(copy).length;
  if (size() <= MAX_CACHE_CHARS) return copy;
  // Foto besar galeri paling berat: buang dulu, thumb tetap untuk grid
  // (lightbox jatuh ke thumb). Lalu thumb galeri, baru poster dst.
  copy.gallery = copy.gallery.map((item) => (
    isDataUri(item.photoUrl) ? { ...item, photoUrl: '' } : item
  ));
  if (size() <= MAX_CACHE_CHARS) return copy;
  copy.gallery = copy.gallery.map((item) => (
    isDataUri(item.thumbUrl) ? { ...item, thumbUrl: '' } : item
  ));
  if (size() <= MAX_CACHE_CHARS) return copy;
  copy.banners = copy.banners.map((banner) => (
    isDataUri(banner.imageUrl) ? { ...banner, imageUrl: '' } : banner
  ));
  if (size() <= MAX_CACHE_CHARS) return copy;
  if (isDataUri(copy.config.finance.qrisImageUrl)) copy.config.finance.qrisImageUrl = '';
  if (isDataUri(copy.config.profile.logoUrl)) copy.config.profile.logoUrl = '';
  if (size() <= MAX_CACHE_CHARS) return copy;
  if (isDataUri(copy.config.profile.photoUrl)) copy.config.profile.photoUrl = '';
  return copy;
}

export function savePortalCache(data: PortalData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cacheCopy(data)));
  } catch {
    try {
      // Kuota tetap tidak cukup: buang cache lama agar tidak basi menyesatkan.
      localStorage.removeItem(CACHE_KEY);
    } catch {
      // Abaikan.
    }
  }
}

export function loadPortalCache(): PortalData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PortalData;
    if (
      !parsed || typeof parsed !== 'object'
      || !parsed.config || !parsed.config.profile || !parsed.summary
      || !Array.isArray(parsed.banners) || !Array.isArray(parsed.events)
      || !Array.isArray(parsed.fridayOfficers) || !Array.isArray(parsed.transactions)
    ) {
      return null;
    }
    const revive = (value: unknown): Date | null => {
      if (!value) return null;
      const date = new Date(value as string);
      return Number.isNaN(date.getTime()) ? null : date;
    };
    // Cache lama sebelum galeri ada: anggap kosong, jangan buang seluruh cache.
    if (!Array.isArray(parsed.gallery)) parsed.gallery = [];
    parsed.loadedAt = revive(parsed.loadedAt) ?? new Date();
    parsed.banners = parsed.banners.map((banner) => ({
      ...banner,
      startsAt: revive(banner.startsAt),
      endsAt: revive(banner.endsAt),
    }));
    parsed.events = parsed.events.map((event) => ({
      ...event,
      startsAt: revive(event.startsAt),
      endsAt: revive(event.endsAt),
    }));
    return parsed;
  } catch {
    return null;
  }
}
