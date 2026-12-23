import type { PortalData } from './types';

function nextWeekday(targetDay: number, hour: number, minute = 0): Date {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  let add = (targetDay - date.getDay() + 7) % 7;
  if (add === 0 && date.getTime() <= now.getTime()) add = 7;
  date.setDate(date.getDate() + add);
  return date;
}

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fallbackData(notice = 'Menampilkan data contoh. Data asli akan tampil setelah diisi admin dan Rules Firestore aktif.'): PortalData {
  const friday = nextWeekday(5, 12, 0);
  const kajian = nextWeekday(6, 19, 30);
  const kajian2 = nextWeekday(3, 19, 30);
  const today = new Date();
  const month = isoDate(today).slice(0, 7);

  return {
    config: {
      mosqueId: 'masjid-pilot',
      isExampleData: true,
      profile: {
        name: 'Masjid Contoh',
        tagline: 'Data contoh — ganti melalui aplikasi admin',
        address: 'Jl. Contoh No. 1, Makassar',
        city: 'Makassar',
        province: 'Sulawesi Selatan',
        mapsUrl: '',
        logoUrl: '',
        photoUrl: '',
        whatsappHumas: '',
        history: 'Sejarah masjid akan diisi melalui aplikasi admin.',
      },
      location: { latitude: -5.1477, longitude: 119.4327, timezone: 'Asia/Makassar', prayerCityId: null },
      prayer: {
        calculationMethod: 'kemenag',
        hijriAdjustmentDays: 0,
        offsetsMinutes: { imsak: 0, fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
        iqamahMinutes: { fajr: 15, dhuhr: 10, asr: 10, maghrib: 7, isha: 10 },
        quietScreenMinutes: 12,
      },
      finance: {
        funds: [
          { id: 'operasional', name: 'Operasional', openingBalance: 0 },
          { id: 'pembangunan', name: 'Pembangunan', openingBalance: 0 },
          { id: 'sosial', name: 'Sosial', openingBalance: 0 },
        ],
        bankAccounts: [],
        qrisImageUrl: '',
        qrisMerchantName: '',
      },
      features: {
        poster: true, cashReport: true, fridayOfficers: true, studySchedule: true,
        infaq: true, tvMode: true, youtube: false, dailyHadith: false,
        services: false, lostAndFound: false, feedback: false,
      },
      tv: {
        runningText: 'Selamat datang di masjid. Mohon jaga ketenangan dan kebersihan.',
        posterDurationSeconds: 8,
        showCashBalance: true,
        showQrPortal: true,
      },
      theme: { preset: 'emerald-gold', defaultMode: 'light' },
      boardMembers: [
        { id: 'contoh-1', name: 'Nama Ketua DKM (contoh)', role: 'Ketua DKM' },
        { id: 'contoh-2', name: 'Nama Bendahara (contoh)', role: 'Bendahara' },
        { id: 'contoh-3', name: 'Nama Humas (contoh)', role: 'Humas' },
      ],
      facilities: ['Ruang shalat utama', 'Tempat wudhu', 'Toilet', 'Parkir', 'Perpustakaan kecil'],
      content: {
        announcement: 'Contoh pengumuman — ganti melalui aplikasi admin.',
        hadith: {
          arabic: 'تَبَسُّمُكَ فِي وَجْهِ أَخِيكَ صَدَقَةٌ',
          text: 'Senyummu di hadapan saudaramu adalah sedekah.',
          source: 'HR. Tirmidzi',
        },
        youtubeVideos: [
          {
            id: 'contoh-video-1', title: 'Contoh Video Kajian', speaker: 'Pemateri Contoh',
            duration: '42 Menit', url: '', kind: 'full',
          },
          {
            id: 'contoh-video-2', title: 'Contoh Cuplikan Kajian', speaker: 'Cuplikan Contoh',
            duration: '58 Detik', url: '', kind: 'shorts',
          },
        ],
        services: [
          { id: 'contoh-layanan-1', icon: '🚑', title: 'Ambulans 24 Jam', description: 'Contoh layanan — atur melalui admin.', url: '' },
          { id: 'contoh-layanan-2', icon: '🕊️', title: 'Layanan Jenazah', description: 'Contoh layanan — atur melalui admin.', url: '' },
          { id: 'contoh-layanan-3', icon: '📖', title: 'TPA / TPQ', description: 'Contoh jadwal — atur melalui admin.', url: '' },
          { id: 'contoh-layanan-4', icon: '🏛️', title: 'Pinjam Aula', description: 'Contoh layanan — atur melalui admin.', url: '' },
        ],
        lostItems: [
          { id: 'contoh-barang-1', title: 'Contoh barang tertinggal', detail: 'Ganti melalui aplikasi admin.', date: '' },
        ],
        donationItems: [
          { id: 'contoh-donasi-1', name: 'Air mineral dus (contoh)', qty: '6 Dus' },
          { id: 'contoh-donasi-2', name: 'Mushaf Al-Qur’an tajwid (contoh)', qty: '15 Eks' },
        ],
        renovation: { title: 'Contoh target renovasi', current: 34500000, target: 50000000 },
        ambulancePhone: '',
      },
    },
    summary: {
      mosqueId: 'masjid-pilot',
      balances: { operasional: 4250000, pembangunan: 12800000, sosial: 1950000 },
      totalBalance: 19000000,
      monthIncome: 3750000,
      monthExpense: 1280000,
      pendingInfaqCount: 0,
    },
    banners: [
      {
        id: 'contoh-banner-1', mosqueId: 'masjid-pilot',
        title: 'Kajian Rutin Sabtu Malam', subtitle: 'Ba’da Isya • Ruang shalat utama',
        imageUrl: '', linkUrl: '', startsAt: null, endsAt: null, sortOrder: 1, isActive: true,
      },
      {
        id: 'contoh-banner-2', mosqueId: 'masjid-pilot',
        title: 'Jaga Kebersihan Masjid', subtitle: 'Kebersihan sebagian dari iman',
        imageUrl: '', linkUrl: '', startsAt: null, endsAt: null, sortOrder: 2, isActive: true,
      },
      {
        id: 'contoh-banner-3', mosqueId: 'masjid-pilot',
        title: 'Infaq Pembangunan', subtitle: 'QRIS resmi akan tampil setelah diatur admin',
        imageUrl: '', linkUrl: '', startsAt: null, endsAt: null, sortOrder: 3, isActive: true,
      },
    ],
    events: [
      {
        id: 'contoh-event-1', mosqueId: 'masjid-pilot',
        title: 'Kajian Rutin: Menjaga Hati', speaker: 'Ustaz Contoh',
        description: 'Kajian pekanan untuk jamaah. Bawa alat tulis bila perlu.',
        location: 'Ruang shalat utama', startsAt: kajian, endsAt: null,
        recurrence: 'weekly', category: 'kajian', isActive: true,
      },
      {
        id: 'contoh-event-2', mosqueId: 'masjid-pilot',
        title: 'Tahsin dan Tajwid', speaker: 'Pengajar Contoh',
        description: 'Belajar membaca Al-Qur’an dengan tartil.',
        location: 'Serambi masjid', startsAt: kajian2, endsAt: null,
        recurrence: 'weekly', category: 'kajian', isActive: true,
      },
    ],
    fridayOfficers: [
      {
        id: 'contoh-jumat-1', mosqueId: 'masjid-pilot', date: isoDate(friday),
        khatib: 'Khatib Contoh', imam: 'Imam Contoh', muadzin: 'Muadzin Contoh',
        bilal: 'Bilal Contoh', notes: 'Data contoh, diganti lewat admin.',
      },
    ],
    transactions: [
      {
        id: 'contoh-trx-1', mosqueId: 'masjid-pilot', type: 'income', fundId: 'operasional',
        amount: 1500000, category: 'Infaq Jumat', description: 'Infaq Jumat (contoh)',
        date: `${month}-05`, status: 'posted',
      },
      {
        id: 'contoh-trx-2', mosqueId: 'masjid-pilot', type: 'expense', fundId: 'operasional',
        amount: 450000, category: 'Kebersihan', description: 'Perlengkapan kebersihan (contoh)',
        date: `${month}-08`, status: 'posted',
      },
      {
        id: 'contoh-trx-3', mosqueId: 'masjid-pilot', type: 'income', fundId: 'pembangunan',
        amount: 2000000, category: 'Donasi pembangunan', description: 'Donasi pembangunan (contoh)',
        date: `${month}-12`, status: 'posted',
      },
      {
        id: 'contoh-trx-4', mosqueId: 'masjid-pilot', type: 'expense', fundId: 'sosial',
        amount: 830000, category: 'Santunan', description: 'Santunan jamaah (contoh)',
        date: `${month}-15`, status: 'posted',
      },
    ],
    source: 'fallback',
    notice,
    loadedAt: new Date(),
  };
}
