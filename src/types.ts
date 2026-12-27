export type FundId = 'operasional' | 'pembangunan' | 'sosial';

export interface MosqueContent {
  announcement?: string;
  hadith?: { arabic: string; text: string; source: string };
  youtubeVideos?: {
    id: string; title: string; speaker: string; duration: string;
    url: string; kind: 'full' | 'shorts';
  }[];
  services?: { id: string; icon: string; title: string; description: string; url: string }[];
  lostItems?: { id: string; title: string; detail: string; date: string }[];
  donationItems?: { id: string; name: string; qty: string }[];
  renovation?: { title: string; current: number; target: number };
  ambulancePhone?: string;
}

export interface MosqueConfig {
  mosqueId: string;
  isExampleData: boolean;
  profile: {
    name: string;
    tagline: string;
    address: string;
    city: string;
    province: string;
    mapsUrl: string;
    logoUrl: string;
    photoUrl: string;
    whatsappHumas: string;
    history: string;
  };
  location: {
    latitude: number;
    longitude: number;
    timezone: string;
    prayerCityId: string | number | null;
  };
  prayer: {
    calculationMethod: string;
    hijriAdjustmentDays: number;
    offsetsMinutes: Record<string, number>;
    iqamahMinutes: Record<string, number>;
    quietScreenMinutes: number;
  };
  finance: {
    funds: { id: FundId; name: string; openingBalance: number }[];
    bankAccounts: { id: string; bank: string; accountNumber: string; accountName: string }[];
    qrisImageUrl: string;
    qrisMerchantName: string;
  };
  features: Record<string, boolean>;
  /** >=1: flag fitur eksplisit dari admin; kosong: config lama (lihat features.ts). */
  featuresVersion?: number;
  tv: {
    runningText: string;
    posterDurationSeconds: number;
    showCashBalance: boolean;
    showQrPortal: boolean;
  };
  /** preset: zamrud | navy-emas | teal | coklat-hangat | ungu-lembut (lihat theme.ts). */
  theme: { preset: string; defaultMode: string };
  boardMembers: { id: string; name: string; role: string }[];
  facilities: string[];
  content?: MosqueContent;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface DashboardSummary {
  mosqueId: string;
  balances: Record<FundId, number>;
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  pendingInfaqCount: number;
  /** Bulan (YYYY-MM) milik monthIncome/monthExpense; kosong pada data lama. */
  monthKey?: string;
  openingBalances?: Record<FundId, number>;
  version?: number;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface Banner {
  id: string;
  mosqueId: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  startsAt: Date | null;
  endsAt: Date | null;
  sortOrder: number;
  isActive: boolean;
}

export interface MosqueEvent {
  id: string;
  mosqueId: string;
  title: string;
  speaker: string;
  description: string;
  location: string;
  startsAt: Date | null;
  endsAt: Date | null;
  recurrence: string;
  category: string;
  isActive: boolean;
}

export interface FridayOfficer {
  id: string;
  mosqueId: string;
  date: string;
  khatib: string;
  imam: string;
  muadzin: string;
  bilal: string;
  notes: string;
}

export interface PublicTransaction {
  id: string;
  mosqueId: string;
  type: 'income' | 'expense';
  fundId: FundId;
  amount: number;
  category: string;
  description: string;
  date: string;
  status: 'posted' | 'void';
}

/**
 * Foto Galeri Kegiatan (mosques/{mosqueId}/gallery). thumbUrl kecil untuk
 * grid, photoUrl besar untuk lightbox/TV. createdBy tidak dibaca portal.
 */
export interface GalleryItem {
  id: string;
  mosqueId: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  thumbUrl: string;
  photoUrl: string;
  isActive: boolean;
  showOnTv: boolean;
  status: 'approved' | 'draft';
}

export interface PortalData {
  config: MosqueConfig;
  summary: DashboardSummary;
  banners: Banner[];
  events: MosqueEvent[];
  fridayOfficers: FridayOfficer[];
  transactions: PublicTransaction[];
  /** Foto galeri approved+aktif terurut terbaru (maks 30); kosong = disembunyikan. */
  gallery: GalleryItem[];
  source: 'firestore' | 'fallback';
  notice: string;
  /** Bagian yang gagal dimuat; sisanya tetap data asli/cache. */
  failedSections?: string[];
  loadedAt: Date;
}
