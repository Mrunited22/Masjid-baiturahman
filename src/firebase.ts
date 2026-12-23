import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  addDoc, collection, doc, getDoc, getDocs, initializeFirestore, limit, query, where,
  serverTimestamp, type Firestore,
} from 'firebase/firestore';
import { fallbackData } from './fallback';
import type {
  Banner, DashboardSummary, FridayOfficer, FundId, MosqueConfig, MosqueContent,
  MosqueEvent, PortalData, PublicTransaction,
} from './types';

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

function safeUrl(value: unknown): string {
  const url = str(value).trim();
  return /^(https?:\/\/|tel:|mailto:)/i.test(url) ? url : '';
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
      .map((item, index) => ({
        id: str(item.id, `video-${index + 1}`),
        title: str(item.title),
        speaker: str(item.speaker),
        duration: str(item.duration),
        url: safeUrl(item.url),
        kind: item.kind === 'shorts' ? 'shorts' as const : 'full' as const,
      }))
      .filter((item) => item.title),
    services: list(value.services)
      .map((item, index) => ({
        id: str(item.id, `layanan-${index + 1}`),
        icon: str(item.icon),
        title: str(item.title),
        description: str(item.description),
        url: safeUrl(item.url),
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
    profile: { ...base.profile, ...((raw.profile as object) ?? {}) },
    location: { ...base.location, ...((raw.location as object) ?? {}) },
    prayer: {
      ...base.prayer,
      ...((raw.prayer as object) ?? {}),
      offsetsMinutes: {
        ...base.prayer.offsetsMinutes,
        ...(((raw.prayer as { offsetsMinutes?: object })?.offsetsMinutes) ?? {}),
      },
      iqamahMinutes: {
        ...base.prayer.iqamahMinutes,
        ...(((raw.prayer as { iqamahMinutes?: object })?.iqamahMinutes) ?? {}),
      },
    },
    finance: { ...base.finance, ...((raw.finance as object) ?? {}) },
    features: { ...base.features, ...((raw.features as object) ?? {}) },
    tv: { ...base.tv, ...((raw.tv as object) ?? {}) },
    theme: { ...base.theme, ...((raw.theme as object) ?? {}) },
  } as MosqueConfig;
  merged.mosqueId = MOSQUE_ID;
  // Config Firestore lama tanpa content tidak boleh mewarisi contoh fallback.
  merged.content = mergeContent(raw.content);
  if (!Array.isArray(merged.boardMembers)) merged.boardMembers = base.boardMembers;
  if (!Array.isArray(merged.facilities)) merged.facilities = base.facilities;
  if (!Array.isArray(merged.finance.funds) || merged.finance.funds.length === 0) {
    merged.finance.funds = base.finance.funds;
  }
  if (!Array.isArray(merged.finance.bankAccounts)) merged.finance.bankAccounts = [];
  return merged;
}

const CACHE_KEY = 'portal-masjid-data-v1';

function saveCache(data: PortalData) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // Abaikan bila storage penuh/diblokir.
  }
}

function loadCache(): PortalData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PortalData;
    parsed.loadedAt = new Date(parsed.loadedAt);
    parsed.banners = parsed.banners.map((b) => ({
      ...b,
      startsAt: b.startsAt ? new Date(b.startsAt) : null,
      endsAt: b.endsAt ? new Date(b.endsAt) : null,
    }));
    parsed.events = parsed.events.map((e) => ({
      ...e,
      startsAt: e.startsAt ? new Date(e.startsAt) : null,
      endsAt: e.endsAt ? new Date(e.endsAt) : null,
    }));
    return parsed;
  } catch {
    return null;
  }
}

export async function loadPortalData(): Promise<PortalData> {
  const fallback = fallbackData();
  const firestore = firestoreDb();
  if (!firestore) {
    return fallbackData('Konfigurasi Firebase belum lengkap. Menampilkan data contoh.');
  }

  try {
    const base = ['mosques', MOSQUE_ID] as const;
    const [configSnap, summarySnap, bannersSnap, eventsSnap, officersSnap, trxSnap] = await Promise.all([
      getDoc(doc(firestore, ...base, 'meta', 'config')),
      getDoc(doc(firestore, ...base, 'meta', 'dashboard_summary')),
      getDocs(query(collection(firestore, ...base, 'banners'), where('mosqueId', '==', MOSQUE_ID), where('isActive', '==', true), limit(20))),
      getDocs(query(collection(firestore, ...base, 'events'), where('mosqueId', '==', MOSQUE_ID), where('isActive', '==', true), limit(50))),
      getDocs(query(collection(firestore, ...base, 'friday_officers'), where('mosqueId', '==', MOSQUE_ID), limit(20))),
      getDocs(query(collection(firestore, ...base, 'public_transactions'), where('mosqueId', '==', MOSQUE_ID), where('status', 'in', ['posted', 'void']), limit(50))),
    ]);

    const config = mergeConfig(
      configSnap.exists() ? (configSnap.data() as Record<string, unknown>) : undefined,
      fallback.config,
    );

    const summaryRaw = summarySnap.exists() ? summarySnap.data() : null;
    const summary: DashboardSummary = summaryRaw
      ? {
          mosqueId: MOSQUE_ID,
          balances: {
            operasional: num((summaryRaw.balances as Record<string, unknown>)?.operasional),
            pembangunan: num((summaryRaw.balances as Record<string, unknown>)?.pembangunan),
            sosial: num((summaryRaw.balances as Record<string, unknown>)?.sosial),
          },
          totalBalance: num(summaryRaw.totalBalance),
          monthIncome: num(summaryRaw.monthIncome),
          monthExpense: num(summaryRaw.monthExpense),
          pendingInfaqCount: num(summaryRaw.pendingInfaqCount),
        }
      : fallback.summary;

    const now = new Date();
    const banners: Banner[] = bannersSnap.docs
      .map((d) => {
        const v = d.data();
        return {
          id: d.id,
          mosqueId: str(v.mosqueId, MOSQUE_ID),
          title: str(v.title),
          subtitle: str(v.subtitle),
          imageUrl: str(v.imageUrl),
          linkUrl: str(v.linkUrl),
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

    const events: MosqueEvent[] = eventsSnap.docs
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
          recurrence: str(v.recurrence, 'none'),
          category: str(v.category, 'kajian'),
          isActive: v.isActive !== false,
        };
      })
      .filter((e) => e.mosqueId === MOSQUE_ID && e.isActive && e.title)
      .sort((a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0));

    const fridayOfficers: FridayOfficer[] = officersSnap.docs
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
          notes: str(v.notes),
        };
      })
      .filter((o) => o.mosqueId === MOSQUE_ID && o.date)
      .sort((a, b) => a.date.localeCompare(b.date));

    const transactions: PublicTransaction[] = trxSnap.docs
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
          status: v.status === 'void' ? 'void' as const : 'posted' as const,
        };
      })
      .filter((t) => t.mosqueId === MOSQUE_ID && t.status === 'posted')
      .sort((a, b) => b.date.localeCompare(a.date));

    const hasRemote = configSnap.exists() || summarySnap.exists()
      || banners.length > 0 || events.length > 0 || fridayOfficers.length > 0 || transactions.length > 0;

    if (!hasRemote) {
      return fallbackData('Database masih kosong. Menampilkan data contoh sampai admin mengisi data.');
    }

    const data: PortalData = {
      config,
      summary,
      banners: configSnap.exists() ? banners : (banners.length ? banners : fallback.banners),
      events: configSnap.exists() ? events : (events.length ? events : fallback.events),
      fridayOfficers: configSnap.exists()
        ? fridayOfficers
        : (fridayOfficers.length ? fridayOfficers : fallback.fridayOfficers),
      transactions,
      source: 'firestore',
      notice: config.isExampleData
        ? 'Data masih contoh. Ganti melalui aplikasi admin.'
        : 'Data terhubung dari database masjid.',
      loadedAt: new Date(),
    };
    saveCache(data);
    return data;
  } catch (error) {
    const cached = loadCache();
    if (cached) {
      return {
        ...cached,
        notice: 'Tidak dapat memuat data terbaru. Menampilkan data terakhir yang tersimpan.',
      };
    }
    const code = (error as { code?: string })?.code ?? '';
    if (code.includes('permission-denied')) {
      return fallbackData('Akses data publik belum dibuka Rules Firestore. Menampilkan data contoh.');
    }
    return fallbackData('Sedang offline atau database belum terjangkau. Menampilkan data contoh.');
  }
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
    throw new Error('Konfigurasi Firebase belum lengkap, konfirmasi belum dapat dikirim.');
  }
  const ref = await addDoc(collection(firestore, 'mosques', MOSQUE_ID, 'pending_infaq'), {
    mosqueId: MOSQUE_ID,
    donorName: input.donorName.trim(),
    amount: input.amount,
    fundId: input.fundId,
    method: input.method,
    transferDate: input.transferDate,
    proofUrl: input.proofUrl.trim(),
    note: input.note.trim(),
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}
