import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  addDoc, collection, doc, getDoc, getDocs, initializeFirestore, limit, orderBy, query, where,
  serverTimestamp, type Firestore,
} from 'firebase/firestore';
import { loadPortalCache, savePortalCache } from './cache';
import { fallbackData } from './fallback';
import { resolveFeatures } from './features';
import { GALLERY_LIMIT, selectGallery } from './gallery';
import { dateKeyInTz } from './prayer';
import { resolveThemePreset } from './theme';
import type { LibraryLink } from './library';
import type {
  Banner, DashboardSummary, FridayOfficer, FundId, GalleryItem, MosqueConfig,
  MosqueContent, MosqueEvent, PortalData, PublicTransaction,
} from './types';
import { safeHttpsUrl, safeImageUrl, safeServiceUrl } from './urls';
import { parseYoutubeUrl } from './youtube';

const MOSQUE_ID = (import.meta.env.VITE_MOSQUE_ID as string | undefined) || 'masjid-pilot';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

let app: FirebaseApp | null = null;
let db: Firestore | null = null;

export function firestoreDb(): Firestore | null {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) return null;
  if (!app) app = initializeApp(firebaseConfig);
  if (!db) db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  return db;
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const v = value as { toDate?: () => Date; seconds?: number };
  if (typeof v.toDate === 'function') return v.toDate();
  if (typeof v.seconds === 'number') return new Date(v.seconds * 1000);
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function validTimeZone(value: unknown, fallback: string): string {
  const tz = str(value);
  if (!tz) return fallback;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return tz;
  } catch {
    return fallback;
  }
}

function mergeContent(raw: unknown): MosqueContent | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const value = raw as Record<string, unknown>;
  const hadith = record(value.hadith);
  const renovation = record(value.renovation);
  const list = (input: unknown): Record<string, unknown>[] => (
    Array.isArray(input) ? input.map(record).filter((item) => Object.keys(item).length > 0) : []
  );

  return {
    announcement: str(value.announcement),
    hadith: (str(hadith.arabic) || str(hadith.text) || str(hadith.source))
      ? { arabic: str(hadith.arabic), text: str(hadith.text), source: str(hadith.source) }
      : undefined,
    youtubeVideos: list(value.youtubeVideos)
      .map((item, index) => {
        const parsed = parseYoutubeUrl(str(item.url), str(item.kind));
        return {
          id: str(item.id, `video-${index + 1}`),
          title: str(item.title),
          speaker: str(item.speaker),
          duration: str(item.duration),
          url: parsed?.url ?? '',
          kind: parsed?.kind ?? (item.kind === 'shorts' ? 'shorts' as const : 'full' as const),
        };
      })
      .filter((item) => item.title),
    services: list(value.services)
      .map((item, index) => ({
        id: str(item.id, `layanan-${index + 1}`),
        icon: str(item.icon),
        title: str(item.title),
        description: str(item.description),
        url: safeServiceUrl(item.url),
      }))
      .filter((item) => item.title),
    lostItems: list(value.lostItems)
      .map((item, index) => ({
        id: str(item.id, `barang-${index + 1}`),
        title: str(item.title),
        detail: str(item.detail),
        date: str(item.date),
      }))
      .filter((item) => item.title),
    donationItems: list(value.donationItems)
      .map((item, index) => ({
        id: str(item.id, `donasi-${index + 1}`),
        name: str(item.name),
        qty: str(item.qty),
      }))
      .filter((item) => item.name),
    renovation: str(renovation.title)
      ? {
          title: str(renovation.title),
          current: Math.max(0, num(renovation.current)),
          target: Math.max(0, num(renovation.target)),
        }
      : undefined,
    ambulancePhone: str(value.ambulancePhone),
  };
}

function mergeConfig(raw: Record<string, unknown> | undefined, base: MosqueConfig): MosqueConfig {
  if (!raw) return base;
  const merged = {
    ...base,
    ...raw,
    profile: { ...base.profile, ...record(raw.profile) },
    location: { ...base.location, ...record(raw.location) },
    prayer: {
      ...base.prayer,
      ...record(raw.prayer),
      offsetsMinutes: {
        ...base.prayer.offsetsMinutes,
        ...record(record(raw.prayer).offsetsMinutes),
      },
      iqamahMinutes: {
        ...base.prayer.iqamahMinutes,
        ...record(record(raw.prayer).iqamahMinutes),
      },
    },
    finance: { ...base.finance, ...record(raw.finance) },
    tv: { ...base.tv, ...record(raw.tv) },
    theme: { ...base.theme, ...record(raw.theme) },
  } as MosqueConfig;
  merged.mosqueId = MOSQUE_ID;
  merged.isExampleData = raw.isExampleData === true;
  // Config Firestore lama tanpa content tidak boleh mewarisi contoh fallback.
  merged.content = mergeContent(raw.content);
  merged.features = resolveFeatures(record(raw.features), raw.featuresVersion);
  merged.featuresVersion = typeof raw.featuresVersion === 'number'
    ? raw.featuresVersion
    : undefined;
  merged.profile = {
    name: str(merged.profile.name, base.profile.name),
    tagline: str(merged.profile.tagline),
    address: str(merged.profile.address),
    city: str(merged.profile.city),
    province: str(merged.profile.province),
    mapsUrl: safeHttpsUrl(merged.profile.mapsUrl),
    logoUrl: safeImageUrl(merged.profile.logoUrl),
    photoUrl: safeImageUrl(merged.profile.photoUrl),
    whatsappHumas: str(merged.profile.whatsappHumas),
    history: str(merged.profile.history),
  };
  merged.location = {
    latitude: Math.min(90, Math.max(-90, num(merged.location.latitude, base.location.latitude))),
    longitude: Math.min(180, Math.max(-180, num(merged.location.longitude, base.location.longitude))),
    timezone: validTimeZone(merged.location.timezone, base.location.timezone),
    prayerCityId: merged.location.prayerCityId ?? null,
  };
  merged.finance = {
    funds: Array.isArray(merged.finance.funds) && merged.finance.funds.length > 0
      ? merged.finance.funds
        .map((fund) => record(fund))
        .filter((fund) => ['operasional', 'pembangunan', 'sosial'].includes(str(fund.id)))
        .map((fund) => ({
          id: str(fund.id) as FundId,
          name: str(fund.name, str(fund.id)),
          openingBalance: num(fund.openingBalance),
        }))
      : base.finance.funds,
    bankAccounts: Array.isArray(merged.finance.bankAccounts)
      ? merged.finance.bankAccounts
        .map((account) => record(account))
        .filter((account) => str(account.accountNumber))
        .map((account, index) => ({
          id: str(account.id, `rekening-${index + 1}`),
          bank: str(account.bank),
          accountNumber: str(account.accountNumber),
          accountName: str(account.accountName),
        }))
      : [],
    qrisImageUrl: safeImageUrl(merged.finance.qrisImageUrl),
    qrisMerchantName: str(merged.finance.qrisMerchantName),
  };
  if (merged.finance.funds.length === 0) merged.finance.funds = base.finance.funds;
  merged.tv = {
    runningText: str(merged.tv.runningText),
    posterDurationSeconds: Math.min(60, Math.max(3, num(merged.tv.posterDurationSeconds, 8))),
    showCashBalance: merged.tv.showCashBalance !== false,
    showQrPortal: merged.tv.showQrPortal !== false,
  };
  merged.boardMembers = Array.isArray(raw.boardMembers)
    ? raw.boardMembers
      .map((member) => record(member))
      .filter((member) => str(member.name))
      .map((member, index) => ({
        id: str(member.id, `pengurus-${index + 1}`),
        name: str(member.name),
        role: str(member.role),
      }))
    : [];
  merged.facilities = Array.isArray(raw.facilities)
    ? raw.facilities.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    : [];
  // Preset tema dinormalkan: config lama 'emerald-gold'/asing -> zamrud.
  merged.theme = {
    preset: resolveThemePreset(record(raw.theme).preset),
    defaultMode: str(record(raw.theme).defaultMode, base.theme.defaultMode),
  };
  return merged;
}

/** Total bulan lama tidak ditampilkan sebagai bulan berjalan (monthKey admin). */
function summaryForMonth(summary: DashboardSummary, currentMonth: string): DashboardSummary {
  if (!summary.monthKey || summary.monthKey === currentMonth) return summary;
  return { ...summary, monthIncome: 0, monthExpense: 0, monthKey: currentMonth };
}

function zeroSummary(): DashboardSummary {
  return {
    mosqueId: MOSQUE_ID,
    balances: { operasional: 0, pembangunan: 0, sosial: 0 },
    totalBalance: 0,
    monthIncome: 0,
    monthExpense: 0,
    pendingInfaqCount: 0,
  };
}

export async function loadPortalData(): Promise<PortalData> {
  const fallback = fallbackData();
  const cached = loadPortalCache();
  const firestore = firestoreDb();
  if (!firestore) {
    return cached
      ? { ...cached, notice: 'Data terakhir.' }
      : fallbackData('Konfigurasi Firebase belum lengkap. Menampilkan data contoh.');
  }

  const base = ['mosques', MOSQUE_ID] as const;
  const failedSections: string[] = [];

  // Config dulu: zona waktu masjid menentukan batas tanggal petugas Jumat.
  const [configResult, summaryResult] = await Promise.allSettled([
    getDoc(doc(firestore, ...base, 'meta', 'config')),
    getDoc(doc(firestore, ...base, 'meta', 'dashboard_summary')),
  ]);

  const configExists = configResult.status === 'fulfilled' && configResult.value.exists();
  if (configResult.status === 'rejected') failedSections.push('pengaturan');
  const config = configExists
    ? mergeConfig(configResult.value.data() as Record<string, unknown>, fallback.config)
    : (cached?.config ?? fallback.config);

  const summaryExists = summaryResult.status === 'fulfilled' && summaryResult.value.exists();
  if (summaryResult.status === 'rejected') failedSections.push('saldo');
  let summary: DashboardSummary;
  if (summaryExists) {
    const summaryRaw = record(summaryResult.status === 'fulfilled' ? summaryResult.value.data() : {});
    summary = {
      mosqueId: MOSQUE_ID,
      balances: {
        operasional: num(record(summaryRaw.balances).operasional),
        pembangunan: num(record(summaryRaw.balances).pembangunan),
        sosial: num(record(summaryRaw.balances).sosial),
      },
      totalBalance: num(summaryRaw.totalBalance),
      monthIncome: num(summaryRaw.monthIncome),
      monthExpense: num(summaryRaw.monthExpense),
      pendingInfaqCount: num(summaryRaw.pendingInfaqCount),
      monthKey: typeof summaryRaw.monthKey === 'string' ? summaryRaw.monthKey : undefined,
      version: typeof summaryRaw.version === 'number' ? summaryRaw.version : undefined,
    };
    summary = summaryForMonth(
      summary, dateKeyInTz(new Date(), config.location.timezone).slice(0, 7),
    );
  } else if (summaryResult.status === 'rejected' && cached) {
    summary = summaryForMonth(
      cached.summary, dateKeyInTz(new Date(), config.location.timezone).slice(0, 7),
    );
  } else if (!config.isExampleData) {
    // Config asli tanpa summary: saldo nol jujur, bukan angka contoh.
    summary = zeroSummary();
    if (summaryResult.status === 'fulfilled' && configExists) failedSections.push('saldo');
  } else {
    summary = fallback.summary;
  }

  const todayKey = dateKeyInTz(new Date(), config.location.timezone);
  const [bannersResult, eventsResult, officersResult, trxResult, galleryResult] = await Promise.allSettled([
    getDocs(query(
      collection(firestore, ...base, 'banners'),
      where('mosqueId', '==', MOSQUE_ID),
      where('isActive', '==', true),
      orderBy('sortOrder', 'asc'),
      limit(10),
    )),
    getDocs(query(
      collection(firestore, ...base, 'events'),
      where('mosqueId', '==', MOSQUE_ID),
      where('isActive', '==', true),
      orderBy('startsAt', 'asc'),
      limit(50),
    )),
    getDocs(query(
      collection(firestore, ...base, 'friday_officers'),
      where('mosqueId', '==', MOSQUE_ID),
      where('date', '>=', todayKey),
      orderBy('date', 'asc'),
      limit(8),
    )),
    getDocs(query(
      collection(firestore, ...base, 'public_transactions'),
      where('mosqueId', '==', MOSQUE_ID),
      where('status', '==', 'posted'),
      orderBy('date', 'desc'),
      limit(50),
    )),
    // Galeri Kegiatan: hanya approved + aktif, terbaru dulu, maks 30.
    // Butuh indeks komposit gallery(mosqueId, status, isActive, date desc);
    // sebelum indeks siap query gagal dan galeri disembunyikan diam-diam.
    getDocs(query(
      collection(firestore, ...base, 'gallery'),
      where('mosqueId', '==', MOSQUE_ID),
      where('status', '==', 'approved'),
      where('isActive', '==', true),
      orderBy('date', 'desc'),
      limit(GALLERY_LIMIT),
    )),
  ]);

  const now = new Date();
  let banners: Banner[];
  if (bannersResult.status === 'fulfilled') {
    banners = bannersResult.value.docs
      .map((d) => {
        const v = d.data();
        return {
          id: d.id,
          mosqueId: str(v.mosqueId, MOSQUE_ID),
          title: str(v.title),
          subtitle: str(v.subtitle),
          imageUrl: safeImageUrl(v.imageUrl),
          linkUrl: safeHttpsUrl(v.linkUrl),
          startsAt: toDate(v.startsAt),
          endsAt: toDate(v.endsAt),
          sortOrder: num(v.sortOrder),
          isActive: v.isActive !== false,
        };
      })
      .filter((b) => b.mosqueId === MOSQUE_ID && b.isActive && b.title)
      .filter((b) => (!b.startsAt || b.startsAt <= now) && (!b.endsAt || b.endsAt >= now))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 5);
  } else {
    failedSections.push('poster');
    banners = cached?.banners ?? [];
  }

  let events: MosqueEvent[];
  if (eventsResult.status === 'fulfilled') {
    events = eventsResult.value.docs
      .map((d) => {
        const v = d.data();
        return {
          id: d.id,
          mosqueId: str(v.mosqueId, MOSQUE_ID),
          title: str(v.title),
          speaker: str(v.speaker),
          description: str(v.description),
          location: str(v.location),
          startsAt: toDate(v.startsAt),
          endsAt: toDate(v.endsAt),
          recurrence: ['weekly', 'monthly'].includes(str(v.recurrence))
            ? str(v.recurrence)
            : 'none',
          category: str(v.category, 'kajian'),
          isActive: v.isActive !== false,
        };
      })
      .filter((e) => e.mosqueId === MOSQUE_ID && e.isActive && e.title && e.startsAt)
      .sort((a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0));
  } else {
    failedSections.push('agenda');
    events = cached?.events ?? [];
  }

  let fridayOfficers: FridayOfficer[];
  if (officersResult.status === 'fulfilled') {
    fridayOfficers = officersResult.value.docs
      .map((d) => {
        const v = d.data();
        return {
          id: d.id,
          mosqueId: str(v.mosqueId, MOSQUE_ID),
          date: str(v.date),
          khatib: str(v.khatib),
          imam: str(v.imam),
          muadzin: str(v.muadzin),
          bilal: str(v.bilal),
          // Catatan petugas tidak ditampilkan portal; jangan ikut ke cache.
          notes: '',
        };
      })
      .filter((o) => o.mosqueId === MOSQUE_ID && o.date >= todayKey)
      .sort((a, b) => a.date.localeCompare(b.date));
  } else {
    failedSections.push('petugas Jumat');
    fridayOfficers = (cached?.fridayOfficers ?? []).filter((o) => o.date >= todayKey);
  }

  let transactions: PublicTransaction[];
  if (trxResult.status === 'fulfilled') {
    // Whitelist field publik saja: donorName/proofUrl/createdBy tidak pernah dibaca.
    transactions = trxResult.value.docs
      .map((d) => {
        const v = d.data();
        return {
          id: d.id,
          mosqueId: str(v.mosqueId, MOSQUE_ID),
          type: v.type === 'expense' ? 'expense' as const : 'income' as const,
          fundId: (['operasional', 'pembangunan', 'sosial'].includes(str(v.fundId))
            ? str(v.fundId) : 'operasional') as FundId,
          amount: num(v.amount),
          category: str(v.category),
          description: str(v.description),
          date: str(v.date),
          status: 'posted' as const,
        };
      })
      .filter((t) => t.mosqueId === MOSQUE_ID)
      .sort((a, b) => b.date.localeCompare(a.date));
  } else {
    failedSections.push('kas');
    transactions = cached?.transactions ?? [];
  }

  let gallery: GalleryItem[];
  if (galleryResult.status === 'fulfilled') {
    // Whitelist field publik saja: createdBy tidak pernah dibaca/dicache.
    gallery = selectGallery(galleryResult.value.docs.map((d) => {
      const v = d.data();
      return {
        id: d.id,
        mosqueId: str(v.mosqueId, MOSQUE_ID),
        title: str(v.title),
        date: str(v.date),
        thumbUrl: safeImageUrl(v.thumbUrl),
        photoUrl: safeImageUrl(v.photoUrl),
        isActive: v.isActive === true,
        showOnTv: v.showOnTv === true,
        status: v.status === 'approved' ? 'approved' as const : 'draft' as const,
      };
    }).filter((item) => item.mosqueId === MOSQUE_ID));
  } else {
    // Galeri kosong/gagal muat disembunyikan total: jangan masuk
    // failedSections agar tidak ada kotak kosong/peringatan mengganggu.
    gallery = cached?.gallery ?? [];
  }

  const remoteCount = [bannersResult, eventsResult, officersResult, trxResult, galleryResult]
    .reduce((sum, result) => sum + (result.status === 'fulfilled' ? result.value.size : 0), 0);
  const hasRemote = configExists || summaryExists || remoteCount > 0;

  if (!hasRemote) {
    if (cached && failedSections.length > 0) {
      return { ...cached, notice: 'Data terakhir.', failedSections };
    }
    return fallbackData('Data contoh.');
  }

  const data: PortalData = {
    config,
    summary,
    banners,
    events,
    fridayOfficers,
    transactions,
    gallery,
    source: 'firestore',
    notice: failedSections.length > 0
      ? `Sebagian belum termuat: ${failedSections.join(', ')}.`
      : config.isExampleData
        ? 'Data contoh.'
        : 'Data terbaru.',
    failedSections: failedSections.length > 0 ? failedSections : undefined,
    loadedAt: new Date(),
  };
  savePortalCache(data);
  return data;
}

export interface InfaqSubmission {
  donorName: string;
  amount: number;
  fundId: FundId;
  method: 'transfer' | 'qris' | 'cash' | 'other';
  transferDate: string;
  proofUrl: string;
  note: string;
}

export async function submitInfaq(input: InfaqSubmission): Promise<string> {
  const firestore = firestoreDb();
  if (!firestore) {
    throw new Error('Belum dapat dikirim.');
  }
  const proofUrl = input.proofUrl.trim();
  if (proofUrl && !safeHttpsUrl(proofUrl)) {
    throw new Error('Link bukti harus diawali https://.');
  }
  // Batas sama dengan rules pending_infaq agar tidak ditolak server diam-diam.
  if (!input.donorName.trim() || input.donorName.trim().length > 80) {
    throw new Error('Nama maksimal 80 huruf.');
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > 500000000) {
    throw new Error('Nominal tidak benar.');
  }
  if (proofUrl.length > 1000) throw new Error('Link bukti terlalu panjang.');
  if (input.note.trim().length > 500) throw new Error('Catatan maksimal 500 huruf.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.transferDate)) {
    throw new Error('Tanggal belum benar.');
  }
  const ref = await addDoc(collection(firestore, 'mosques', MOSQUE_ID, 'pending_infaq'), {
    mosqueId: MOSQUE_ID,
    donorName: input.donorName.trim(),
    amount: input.amount,
    fundId: input.fundId,
    method: input.method,
    transferDate: input.transferDate,
    proofUrl,
    note: input.note.trim(),
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Tautan perpustakaan tambahan dari humas (library_items aktif saja). */
export async function loadLibraryLinks(): Promise<LibraryLink[]> {
  const db = firestoreDb();
  if (!db) return [];
  try {
    const snap = await getDocs(query(
      collection(db, `mosques/${MOSQUE_ID}/library_items`),
      where('mosqueId', '==', MOSQUE_ID), where('isActive', '==', true), limit(50),
    ));
    return snap.docs.map((d) => {
      const v = d.data() as Record<string, unknown>;
      return {
        id: d.id, title: str(v.title), category: str(v.category, 'Lainnya'),
        url: safeHttpsUrl(str(v.url)), note: str(v.note),
      };
    }).filter((l) => l.title && l.url);
  } catch { return []; }
}

/** Simpan subscription push jamaah. ID dokumen = hash endpoint agar tidak dobel. */
export async function savePushSubscription(sub: PushSubscriptionJSON): Promise<void> {
  const db = firestoreDb();
  if (!db || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    throw new Error('Notifikasi belum bisa didaftarkan.');
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint));
  const id = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  const { setDoc } = await import('firebase/firestore');
  await setDoc(doc(db, `mosques/${MOSQUE_ID}/push_subscriptions`, id), {
    mosqueId: MOSQUE_ID,
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
