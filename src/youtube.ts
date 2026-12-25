export interface ParsedYoutube {
  id: string;
  url: string;
  kind: 'full' | 'shorts';
}

const ID_PATTERN = /^[A-Za-z0-9_-]{6,}$/;

/** Ambil src dari potongan iframe embed yang mungkin ditempel pengurus. */
export function extractIframeSrc(value: string): string {
  const match = /<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i.exec(value);
  return match ? match[1].trim() : value.trim();
}

export function youtubeId(rawUrl: string): string {
  const url = extractIframeSrc(rawUrl ?? '');
  if (!url) return '';
  try {
    const parsed = new URL(url.startsWith('//') ? `https:${url}` : url);
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split('/').filter(Boolean);
    let id = '';
    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      id = parts[0] ?? '';
    } else if (
      host === 'youtube.com' || host.endsWith('.youtube.com')
      || host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com')
    ) {
      id = parsed.searchParams.get('v') ?? '';
      if (!id) {
        const marker = parts.findIndex((part) => ['shorts', 'embed', 'live', 'v'].includes(part));
        id = marker >= 0 ? (parts[marker + 1] ?? '') : '';
      }
    }
    return ID_PATTERN.test(id) ? id : '';
  } catch {
    return '';
  }
}

export function isShortsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(extractIframeSrc(rawUrl ?? ''));
    return parsed.pathname.split('/').filter(Boolean)[0] === 'shorts';
  } catch {
    return false;
  }
}

/**
 * Normalisasi semua varian link YouTube (watch, youtu.be, shorts, live,
 * embed, music/m.youtube, nocookie, iframe) menjadi URL https kanonik.
 * Link bukan YouTube / tidak terbaca menghasilkan null.
 */
export function parseYoutubeUrl(rawUrl: string, storedKind?: string): ParsedYoutube | null {
  const id = youtubeId(rawUrl);
  if (!id) return null;
  const kind = isShortsUrl(rawUrl) || storedKind === 'shorts' ? 'shorts' : 'full';
  return {
    id,
    kind,
    url: kind === 'shorts'
      ? `https://www.youtube.com/shorts/${id}`
      : `https://www.youtube.com/watch?v=${id}`,
  };
}
