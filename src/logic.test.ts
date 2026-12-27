/**
 * Test logika murni tanpa runner tambahan:
 *   node --experimental-strip-types src/logic.test.ts
 * Gagal = throw (exit non-nol).
 */
import { nextPosterIndex, shouldAutoSlide } from './carousel.ts';
import { buildIcs, expandOccurrences } from './events.ts';
import { fallbackData } from './fallback.ts';
import { resolveFeatures } from './features.ts';
import { homeGallery, selectGallery, tvGallery } from './gallery.ts';
import { BOTTOM_TABS, bottomTabForView, resolveView } from './navigation.ts';
import { resolveThemePreset, THEME_PRESETS } from './theme.ts';
import { dateKeyInTz, formatHijri, prayerTimesFor } from './prayer.ts';
import type { GalleryItem, MosqueEvent } from './types.ts';
import { safeHttpsUrl, safeImageUrl } from './urls.ts';
import { parseYoutubeUrl, youtubeId } from './youtube.ts';

let passed = 0;
function check(name: string, condition: boolean) {
  if (!condition) throw new Error(`GAGAL: ${name}`);
  passed += 1;
}
function eq(name: string, actual: unknown, expected: unknown) {
  check(`${name} (dapat ${JSON.stringify(actual)}, mau ${JSON.stringify(expected)})`, actual === expected);
}

// --- Fitur: migrasi config lama ---
const legacy = resolveFeatures(
  { poster: true, cashReport: false, youtube: false, dailyHadith: false, services: false },
  undefined,
);
eq('legacy youtube contoh-false tetap hidup', legacy.youtube, true);
eq('legacy hadith contoh-false tetap hidup', legacy.dailyHadith, true);
eq('legacy cashReport false pilihan admin dihormati', legacy.cashReport, false);
eq('legacy flag hilang hidup', legacy.feedback, true);
const explicit = resolveFeatures({ youtube: false, poster: false }, 1);
eq('v1 youtube false dihormati', explicit.youtube, false);
eq('v1 poster false dihormati', explicit.poster, false);
eq('v1 flag hilang hidup', explicit.infaq, true);

// --- YouTube: semua varian ---
const id = 'dQw4w9WgXcQ';
for (const url of [
  `https://www.youtube.com/watch?v=${id}&t=10`,
  `https://youtu.be/${id}?si=abc`,
  `https://m.youtube.com/watch?v=${id}`,
  `https://music.youtube.com/watch?v=${id}`,
  `https://www.youtube.com/live/${id}`,
  `https://www.youtube.com/embed/${id}`,
  `https://www.youtube-nocookie.com/embed/${id}`,
  `<iframe src="https://www.youtube.com/embed/${id}" allowfullscreen></iframe>`,
]) {
  eq(`youtubeId ${url.slice(0, 45)}`, youtubeId(url), id);
}
eq('shorts kind', parseYoutubeUrl(`https://www.youtube.com/shorts/${id}`)?.kind, 'shorts');
eq(
  'shorts kanonik',
  parseYoutubeUrl(`https://youtu.be/${id}`, 'shorts')?.url,
  `https://www.youtube.com/shorts/${id}`,
);
eq(
  'watch kanonik https',
  parseYoutubeUrl(`https://www.youtube.com/embed/${id}`)?.url,
  `https://www.youtube.com/watch?v=${id}`,
);
eq('bukan youtube ditolak', parseYoutubeUrl('https://contoh.com/watch?v=abcdefghijk'), null);
eq('javascript ditolak', youtubeId('javascript:alert(1)'), '');

// --- URL aman ---
eq('https lolos', safeHttpsUrl('https://maps.example.com/x'), 'https://maps.example.com/x');
eq('http ditolak', safeHttpsUrl('http://maps.example.com/x'), '');
eq('javascript ditolak', safeHttpsUrl('javascript:alert(1)'), '');
eq('data gambar lolos', safeImageUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
eq('data html ditolak', safeImageUrl('data:text/html;base64,AAAA'), '');

// --- Hijriah + zona waktu (Rajab tidak regresi) ---
const noonMakassar = new Date('2026-12-24T04:00:00Z'); // 12.00 WITA
eq('hijriah Rajab', formatHijri(noonMakassar, 0, 'Asia/Makassar'), '15 Rajab 1448 H');
eq('hijriah koreksi +1', formatHijri(noonMakassar, 1, 'Asia/Makassar'), '16 Rajab 1448 H');
const afterMidnightMakassar = new Date('2026-12-24T16:30:00Z'); // 25 Des 00.30 WITA
eq('hijriah ikut zona masjid', formatHijri(afterMidnightMakassar, 0, 'Asia/Makassar'), '16 Rajab 1448 H');
eq('dateKey zona masjid', dateKeyInTz(afterMidnightMakassar, 'Asia/Makassar'), '2026-12-25');

// --- Shalat: urutan dan kewajaran Makassar ---
const config = fallbackData().config;
const times = prayerTimesFor(config, noonMakassar);
eq('tujuh waktu', times.length, 7);
check(
  'urutan waktu naik',
  times.every((t, i) => i === 0 || t.date.getTime() > times[i - 1].date.getTime()),
);
const fajr = times.find((t) => t.key === 'fajr');
check('subuh dini hari WITA', !!fajr && fajr.date.getUTCHours() >= 19 && fajr.date.getUTCHours() <= 22);

// --- Agenda berulang ---
const baseEvent: MosqueEvent = {
  id: 'kajian-1', mosqueId: 'masjid-pilot', title: 'Kajian; Rutin, Pekanan',
  speaker: 'Ustaz', description: 'Baris satu\nBaris dua', location: 'Aula; utama',
  startsAt: new Date('2026-12-05T12:00:00Z'), endsAt: new Date('2026-12-05T13:00:00Z'),
  recurrence: 'weekly', category: 'kajian', isActive: true,
};
const weekly = expandOccurrences(
  [baseEvent], new Date('2026-12-24T00:00:00Z'), new Date('2027-01-31T00:00:00Z'),
);
check('weekly muncul lagi', weekly.length >= 5);
eq('weekly pertama setelah 24 Des', weekly[0].startsAt?.toISOString(), '2026-12-26T12:00:00.000Z');
const monthly = expandOccurrences(
  [{ ...baseEvent, recurrence: 'monthly', startsAt: new Date('2026-01-31T12:00:00Z') }],
  new Date('2026-02-01T00:00:00Z'), new Date('2026-04-30T00:00:00Z'),
);
eq('monthly Jan31 -> Feb28', monthly[0].startsAt?.toISOString(), '2026-02-28T12:00:00.000Z');
eq('monthly kembali Mar31', monthly[1].startsAt?.toISOString(), '2026-03-31T12:00:00.000Z');
const once = expandOccurrences(
  [{ ...baseEvent, recurrence: 'none' }],
  new Date('2026-12-24T00:00:00Z'), new Date('2027-01-31T00:00:00Z'),
);
eq('sekali lampau tidak muncul', once.length, 0);

// --- ICS ---
const ics = buildIcs(baseEvent, 'Masjid Contoh', noonMakassar);
check('ics RRULE weekly', ics.includes('RRULE:FREQ=WEEKLY'));
check('ics escape titik koma', ics.includes('Kajian\\; Rutin\\, Pekanan'));
check('ics escape newline', ics.includes('Baris satu\\nBaris dua'));
check('ics escape lokasi', ics.includes('Aula\\; utama'));
check(
  'ics RRULE monthly',
  buildIcs({ ...baseEvent, recurrence: 'monthly' }, 'Masjid').includes('RRULE:FREQ=MONTHLY'),
);

// --- Tema: 5 preset persis, config lama/asing jatuh ke zamrud ---
eq('lima preset', THEME_PRESETS.join(','), 'zamrud,navy-emas,teal,coklat-hangat,ungu-lembut');
for (const preset of THEME_PRESETS) {
  eq(`preset ${preset} apa adanya`, resolveThemePreset(preset), preset);
}
eq('preset lama emerald-gold -> zamrud', resolveThemePreset('emerald-gold'), 'zamrud');
eq('preset kosong -> zamrud', resolveThemePreset(''), 'zamrud');
eq('preset hilang -> zamrud', resolveThemePreset(undefined), 'zamrud');
eq('preset null -> zamrud', resolveThemePreset(null), 'zamrud');
eq('preset asing -> zamrud', resolveThemePreset('merah-muda'), 'zamrud');
eq('preset bukan teks -> zamrud', resolveThemePreset(42), 'zamrud');
eq('preset huruf besar dinormalkan', resolveThemePreset(' Navy-Emas '), 'navy-emas');
eq('fallback memakai zamrud', fallbackData().config.theme.preset, 'zamrud');

// --- Navigasi: menu bawah 4, halaman turunan menyorot Layanan ---
eq(
  'menu bawah persis 4',
  BOTTOM_TABS.map((tab) => tab.label).join(','),
  'Beranda,Jadwal,Layanan,Profil',
);
eq('kas menyorot layanan', bottomTabForView('kas'), 'layanan');
eq('infaq menyorot layanan', bottomTabForView('infaq'), 'layanan');
eq('video menyorot layanan', bottomTabForView('video'), 'layanan');
eq('galeri menyorot layanan', bottomTabForView('galeri'), 'layanan');
eq('jadwal menyorot jadwal', bottomTabForView('jadwal'), 'jadwal');
eq('profil menyorot profil', bottomTabForView('profil'), 'profil');
const allOn = { cashReport: true, infaq: true, youtube: true, gallery: true };
eq('kas tampil saat fitur hidup', resolveView('kas', allOn), 'kas');
eq(
  'kas jatuh ke layanan saat fitur mati',
  resolveView('kas', { ...allOn, cashReport: false }),
  'layanan',
);
eq(
  'video jatuh ke layanan saat fitur mati',
  resolveView('video', { ...allOn, youtube: false }),
  'layanan',
);
eq('jadwal selalu tampil', resolveView('jadwal', { cashReport: false, infaq: false, youtube: false, gallery: false }), 'jadwal');
eq('galeri tampil saat ada foto', resolveView('galeri', allOn), 'galeri');
eq(
  'galeri jatuh ke layanan saat kosong',
  resolveView('galeri', { ...allOn, gallery: false }),
  'layanan',
);

// --- Poster: putaran, satu poster diam, jeda/reduced-motion ---
eq('poster maju', nextPosterIndex(0, 3, 1), 1);
eq('poster maju memutar', nextPosterIndex(2, 3, 1), 0);
eq('poster mundur memutar', nextPosterIndex(0, 3, -1), 2);
eq('satu poster tidak bergerak', nextPosterIndex(0, 1, 1), 0);
eq('auto-slide hidup', shouldAutoSlide(3, false, false), true);
eq('auto-slide mati saat satu poster', shouldAutoSlide(1, false, false), false);
eq('auto-slide mati saat jeda', shouldAutoSlide(3, true, false), false);
eq('auto-slide mati saat reduced-motion', shouldAutoSlide(3, false, true), false);

// --- Galeri Kegiatan: approved+aktif saja, urut, batas 6/30, pilihan TV ---
const foto = (patch: Partial<GalleryItem>): GalleryItem => ({
  id: 'foto-1', mosqueId: 'masjid-pilot', title: 'Kegiatan', date: '2026-12-01',
  thumbUrl: 'data:image/jpeg;base64,AAAA', photoUrl: 'data:image/jpeg;base64,BBBB',
  isActive: true, showOnTv: false, status: 'approved', ...patch,
});
const campuran = [
  foto({ id: 'lama', date: '2026-11-01' }),
  foto({ id: 'draft', date: '2026-12-20', status: 'draft', showOnTv: true }),
  foto({ id: 'nonaktif', date: '2026-12-19', isActive: false, showOnTv: true }),
  foto({ id: 'baru', date: '2026-12-18', showOnTv: true }),
  foto({ id: 'tengah', date: '2026-12-10' }),
  foto({ id: 'tanpa-foto', date: '2026-12-21', thumbUrl: '', photoUrl: '' }),
  foto({ id: 'tanggal-rusak', date: '18-12-2026' }),
];
eq(
  'galeri hanya approved+aktif urut terbaru',
  selectGallery(campuran).map((item) => item.id).join(','),
  'baru,tengah,lama',
);
eq('galeri kosong tetap kosong', selectGallery([]).length, 0);
eq('draft saja = kosong (disembunyikan)', selectGallery([foto({ status: 'draft' })]).length, 0);
const banyak = Array.from({ length: 40 }, (_, i) => foto({
  id: `foto-${String(i).padStart(2, '0')}`,
  date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
  showOnTv: i % 2 === 0,
}));
eq('galeri penuh maks 30', selectGallery(banyak).length, 30);
eq('galeri beranda maks 6', homeGallery(banyak).length, 6);
eq(
  'galeri beranda = 6 terbaru dari galeri penuh',
  homeGallery(banyak).map((item) => item.id).join(','),
  selectGallery(banyak).slice(0, 6).map((item) => item.id).join(','),
);
eq(
  'tv hanya approved+aktif+showOnTv',
  tvGallery(campuran).map((item) => item.id).join(','),
  'baru',
);
check(
  'tv semua showOnTv dan approved+aktif',
  tvGallery(banyak).every((item) => item.showOnTv && item.isActive && item.status === 'approved'),
);
eq('fallback galeri kosong', fallbackData().gallery.length, 0);

console.log(`OK ${passed} pemeriksaan lolos.`);
