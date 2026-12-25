/** URL tersimpan yang dibuka jamaah wajib https (bukan http/javascript/data). */
export function safeHttpsUrl(value: unknown): string {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!/^https:\/\//i.test(url)) return '';
  try {
    return new URL(url).protocol === 'https:' ? url : '';
  } catch {
    return '';
  }
}

/** Gambar boleh https atau data URI gambar hasil upload admin. */
export function safeImageUrl(value: unknown): string {
  const url = typeof value === 'string' ? value.trim() : '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url)) return url;
  return safeHttpsUrl(url);
}

/** Layanan boleh https, tel:, atau mailto:. */
export function safeServiceUrl(value: unknown): string {
  const url = typeof value === 'string' ? value.trim() : '';
  if (/^(tel:\+?[\d\s-]+|mailto:[^\s@]+@[^\s@]+)$/i.test(url)) return url;
  return safeHttpsUrl(url);
}
