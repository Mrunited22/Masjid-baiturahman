/**
 * Navigasi portal: menu bawah tetap 4 (Beranda/Jadwal/Layanan/Profil).
 * Kas, Infaq, Video, dan Galeri adalah halaman turunan yang dicapai dari
 * ikon Beranda dan daftar Layanan; menu bawah menyorot Layanan saat di
 * sana, jadi tidak ada fitur yang hilang, hanya pintu masuknya dirapikan.
 */
export type BottomTab = 'beranda' | 'jadwal' | 'layanan' | 'profil';
export type View = BottomTab | 'kas' | 'infaq' | 'video' | 'galeri' | 'quran' | 'perpustakaan' | 'barzanji' | 'doa';

export const BOTTOM_TABS: readonly { key: BottomTab; label: string }[] = [
  { key: 'beranda', label: 'Beranda' },
  { key: 'jadwal', label: 'Jadwal' },
  { key: 'layanan', label: 'Layanan' },
  { key: 'profil', label: 'Profil' },
];

export function bottomTabForView(view: View): BottomTab {
  if (view !== 'beranda' && view !== 'jadwal' && view !== 'profil') return 'layanan';
  return view;
}

export interface ViewFlags {
  cashReport: boolean;
  infaq: boolean;
  youtube: boolean;
  /** Ada foto galeri publik; kosong/gagal muat = galeri disembunyikan total. */
  gallery: boolean;
}

/**
 * Halaman turunan yang fiturnya dimatikan admin tidak boleh tampil
 * (mis. config baru tiba saat jamaah sedang membuka Kas): jatuh ke
 * Layanan, tempat daftar yang tersisa berada.
 */
export function resolveView(view: View, flags: ViewFlags): View {
  if (view === 'kas' && !flags.cashReport) return 'layanan';
  if (view === 'infaq' && !flags.infaq) return 'layanan';
  if (view === 'video' && !flags.youtube) return 'layanan';
  if (view === 'galeri' && !flags.gallery) return 'layanan';
  return view;
}
