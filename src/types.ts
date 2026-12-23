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
  tv: {
    runningText: string;
    posterDurationSeconds: number;
    showCashBalance: boolean;
    showQrPortal: boolean;
  };
  theme: { preset: string; defaultMode: string };
  boardMembers: { id: string; name: string; role: string }[];
  facilities: string[];
  content?: MosqueContent;
}

export interface DashboardSummary {
  mosqueId: string;
  balances: Record<FundId, number>;
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  pendingInfaqCount: number;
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

export interface PortalData {
  config: MosqueConfig;
  summary: DashboardSummary;
  banners: Banner[];
  events: MosqueEvent[];
  fridayOfficers: FridayOfficer[];
  transactions: PublicTransaction[];
  source: 'firestore' | 'fallback';
  notice: string;
  loadedAt: Date;
}
