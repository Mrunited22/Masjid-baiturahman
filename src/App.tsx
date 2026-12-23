import {
  useCallback, useEffect, useMemo, useRef, useState,
  type FormEvent, type ReactNode,
} from 'react';
import {
  CalendarDays, ChevronDown, Copy, Download, Heart, Home,
  MapPin, Menu, MessageCircle, Moon, Play, Type, Wallet, X,
} from 'lucide-react';

import { fallbackData } from './fallback';
import {
  countdownText, currentPrayerPhase, formatClock, formatGregorian,
  formatHijri, formatTime, nextPrayer, prayerTimesFor, type PrayerTime,
} from './prayer';
import type {
  FundId, MosqueEvent, PortalData, PublicTransaction,
} from './types';

type Tab = 'beranda' | 'kas' | 'media' | 'infaq' | 'profil';
type Notify = (message: string) => void;

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
});

function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function isTvRoute(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('tv') === '1' || window.location.hash.replace('#', '') === '/tv';
}

function fundName(data: PortalData, fundId: FundId): string {
  return data.config.finance.funds.find((f) => f.id === fundId)?.name ?? fundId;
}

function formatEventDate(date: Date | null, timeZone: string): string {
  if (!date) return 'Waktu menyusul';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone, weekday: 'long', day: 'numeric', month: 'long',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date).replace(/\./g, ':');
}

function formatShortDate(iso: string, withWeekday = false): string {
  if (!iso) return '';
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    ...(withWeekday ? { weekday: 'long' as const } : {}),
    day: 'numeric', month: withWeekday ? 'long' as const : 'short' as const, year: 'numeric',
  }).format(date);
}

function phoneDigits(value: string): string {
  const digits = value.replace(/[^\d]/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

function youtubeId(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) return parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    const fromQuery = parsed.searchParams.get('v');
    if (fromQuery) return fromQuery;
    const parts = parsed.pathname.split('/').filter(Boolean);
    const marker = parts.findIndex((part) => ['shorts', 'embed', 'live'].includes(part));
    return marker >= 0 ? (parts[marker + 1] ?? '') : '';
  } catch {
    return '';
  }
}

function compactRupiah(value: number): string {
  if (Math.abs(value) >= 1000000) return `${(value / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt`;
  if (Math.abs(value) >= 1000) return `${Math.round(value / 1000)}rb`;
  return String(value);
}

function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [data, setData] = useState<PortalData>(() => {
    const initial = fallbackData('Memuat data masjid…');
    return { ...initial, config: { ...initial.config, content: undefined } };
  });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('beranda');
  const [dark, setDark] = useState(() => localStorage.getItem('portal-dark') === '1');
  const [largeText, setLargeText] = useState(() => localStorage.getItem('portal-large-text') === '1');
  const [tv, setTv] = useState(isTvRoute);
  const [toast, setToast] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<MosqueEvent | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback<Notify>((message) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  useEffect(() => {
    let alive = true;
    import('./firebase')
      .then(({ loadPortalData }) => loadPortalData())
      .then((loaded) => {
        if (alive) setData(loaded);
      })
      .catch(() => {
        if (alive) setData(fallbackData('Data terbaru belum dapat dimuat. Menampilkan data contoh.'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    const onHash = () => setTv(isTvRoute());
    window.addEventListener('hashchange', onHash);
    return () => {
      alive = false;
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('portal-dark', dark ? '1' : '0');
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('portal-large-text', largeText ? '1' : '0');
    document.documentElement.dataset.text = largeText ? 'large' : 'normal';
  }, [largeText]);

  if (tv) return <TvScreen data={data} />;

  return (
    <div className="app-wrap">
      <div className="app-shell">
        <div className="app-body">
          <Hero data={data} loading={loading} />
          <main className="content">
            {tab === 'beranda' && (
              <HomePage data={data} go={setTab} notify={notify} onEvent={setSelectedEvent} />
            )}
            {tab === 'kas' && <CashPage data={data} notify={notify} />}
            {tab === 'media' && <MediaPage data={data} onEvent={setSelectedEvent} />}
            {tab === 'infaq' && <InfaqPage data={data} notify={notify} />}
            {tab === 'profil' && (
              <ProfilePage
                data={data} dark={dark} largeText={largeText} notify={notify}
                onDark={() => setDark((v) => !v)}
                onLargeText={() => setLargeText((v) => !v)}
              />
            )}
          </main>
        </div>

        <nav className="bottom-nav" aria-label="Navigasi utama">
          {([
            ['beranda', 'Beranda', Home],
            ['kas', 'Kas', Wallet],
            ['media', 'Media', Play],
            ['infaq', 'Infaq', Heart],
            ['profil', 'Profil', Menu],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key} type="button"
              className={tab === key ? 'nav-btn active' : 'nav-btn'}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => setTab(key)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {selectedEvent && (
        <EventModal
          event={selectedEvent} data={data}
          onClose={() => setSelectedEvent(null)} notify={notify}
        />
      )}
      <div className={toast ? 'toast show' : 'toast'} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}

function Modal({
  title, onClose, children,
}: {
  title: string; onClose: () => void; children: ReactNode;
}) {
  return (
    <div className="modal-bg open" role="presentation" onClick={onClose}>
      <div
        className="modal-box" role="dialog" aria-modal="true" aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function Hero({ data, loading }: { data: PortalData; loading: boolean }) {
  const now = useNow();
  const tz = data.config.location.timezone;
  const times = useMemo(() => prayerTimesFor(data.config, now), [data.config, now]);
  const next = nextPrayer(times, now);
  const tomorrow = useMemo(
    () => prayerTimesFor(data.config, new Date(now.getTime() + 86400000)),
    [data.config, now],
  );
  const nextEffective = next ?? tomorrow.find((t) => t.key === 'fajr') ?? null;
  const five = times.filter((t) => t.isPrayer);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const { profile } = data.config;

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const install = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } else {
      setShowInstallHelp(true);
    }
  };

  return (
    <>
      <header className={`hero ${profile.photoUrl ? 'hero-has-photo' : ''}`}>
        {profile.photoUrl && <img src={profile.photoUrl} alt="" className="hero-photo" />}
        <div className="hero-shade" aria-hidden="true" />
        <div className="hero-top">
          <div className="hero-brand">
            {profile.logoUrl && <img src={profile.logoUrl} alt="" className="hero-logo" />}
            <div>
              <div className="mosque-title">{profile.name}</div>
              <div className="mosque-sub">
                {profile.city} • {formatHijri(now, data.config.prayer.hijriAdjustmentDays)}
              </div>
              {(loading || data.config.isExampleData) && (
                <span className="hero-example">{loading ? 'Memuat data…' : 'Data contoh'}</span>
              )}
            </div>
          </div>
          {!standalone && (
            <button type="button" className="install-btn" onClick={install}>+ Pasang App</button>
          )}
        </div>

        <section className="np-card" aria-label="Shalat berikutnya">
          <div>
            <div className="np-label">Menuju Waktu Shalat</div>
            <div className="np-name">{nextEffective?.label ?? '—'}</div>
            <div className="mosque-sub">{formatGregorian(now, tz)}</div>
          </div>
          <div className="np-right">
            <div className="np-countdown num">
              {nextEffective ? countdownText(nextEffective.date, now) : '00:00:00'}
            </div>
            <div className="mosque-sub">
              {nextEffective ? `Pukul ${formatTime(nextEffective.date, tz)}` : '—'}
              {nextEffective?.iqamah ? ` • Iqomah ${formatTime(nextEffective.iqamah, tz)}` : ''}
            </div>
          </div>
        </section>

        <div className="prayer-strip" aria-label="Lima waktu shalat">
          {five.map((time) => (
            <div
              key={time.key}
              className={`p-pill ${nextEffective?.key === time.key ? 'next' : ''}`}
            >
              <div className="pn">{time.label}</div>
              <div className="pv num">{formatTime(time.date, tz)}</div>
            </div>
          ))}
        </div>
      </header>

      {showInstallHelp && (
        <Modal title="📲 Pasang Aplikasi di HP" onClose={() => setShowInstallHelp(false)}>
          <p className="muted modal-copy">
            Pilih <strong>“Tambahkan ke Layar Utama”</strong> di browser HP agar ikon{' '}
            {profile.name} tampil seperti aplikasi asli.
          </p>
          <p className="muted modal-copy">
            Chrome Android: menu ⋮ → “Instal aplikasi”. Safari iPhone: Bagikan →
            “Tambah ke Layar Utama”.
          </p>
          <button type="button" className="btn-primary" onClick={() => setShowInstallHelp(false)}>
            Mengerti
          </button>
        </Modal>
      )}
    </>
  );
}

function PosterCarousel({ data }: { data: PortalData }) {
  const banners = data.banners.slice(0, 5);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (index >= banners.length) setIndex(0);
  }, [banners.length, index]);

  useEffect(() => {
    if (banners.length < 2 || paused) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % banners.length),
      Math.max(4, data.config.tv.posterDurationSeconds) * 1000,
    );
    return () => window.clearInterval(id);
  }, [banners.length, data.config.tv.posterDurationSeconds, paused]);

  if (!banners.length) return null;

  return (
    <section className="poster-wrap" aria-label="Poster pengumuman">
      <div
        className="poster-viewport"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={(event) => {
          setPaused(true);
          touchX.current = event.touches[0].clientX;
        }}
        onTouchEnd={(event) => {
          const startX = touchX.current;
          touchX.current = null;
          setPaused(false);
          if (startX === null || banners.length < 2) return;
          const dx = event.changedTouches[0].clientX - startX;
          if (Math.abs(dx) > 40) {
            setIndex((i) => (i + (dx < 0 ? 1 : -1) + banners.length) % banners.length);
          }
        }}
      >
        <div className="poster-track" style={{ transform: `translateX(-${index * 100}%)` }}>
          {banners.map((banner, bannerIndex) => {
            const slide = banner.imageUrl ? (
              <>
                <img src={banner.imageUrl} alt={banner.title} className="poster-img" />
              </>
            ) : (
              <>
                <svg className="poster-deco" viewBox="0 0 180 140" fill="none" aria-hidden="true">
                  <path d="M90 10C55 34 32 62 32 100V140H148V100C148 62 125 34 90 10Z" fill="#fff" />
                </svg>
                <span className="poster-kicker">Pengumuman</span>
                <span className="poster-headline">{banner.title}</span>
                {banner.subtitle && <span className="poster-sub">{banner.subtitle}</span>}
                <span className="poster-brand">{data.config.profile.name}</span>
              </>
            );
            const className = `poster-slide poster-${(bannerIndex % 3) + 1}`;
            return banner.linkUrl ? (
              <a
                key={banner.id} className={className} href={banner.linkUrl}
                target="_blank" rel="noreferrer"
              >
                {slide}
              </a>
            ) : (
              <div key={banner.id} className={className}>{slide}</div>
            );
          })}
        </div>
      </div>
      {banners.length > 1 && (
        <div className="poster-dots">
          {banners.map((banner, dotIndex) => (
            <button
              key={banner.id} type="button"
              className={dotIndex === index ? 'p-dot active' : 'p-dot'}
              aria-label={`Poster ${dotIndex + 1}`}
              onClick={() => setIndex(dotIndex)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function EventCard({
  event, data, onEvent,
}: {
  event: MosqueEvent; data: PortalData; onEvent: (event: MosqueEvent) => void;
}) {
  return (
    <button type="button" className="event-item" onClick={() => onEvent(event)}>
      <span className="event-tag">{event.category || 'Kajian'}</span>
      <span className="event-title">{event.title}</span>
      <span className="muted">
        {event.speaker && <>{event.speaker} • </>}
        {formatEventDate(event.startsAt, data.config.location.timezone)}
        {event.location && <> • {event.location}</>}
      </span>
    </button>
  );
}

function HomePage({
  data, go, notify, onEvent,
}: {
  data: PortalData; go: (tab: Tab) => void; notify: Notify;
  onEvent: (event: MosqueEvent) => void;
}) {
  const now = useNow(30000);
  const content = data.config.content;
  const today = now.toISOString().slice(0, 10);
  const nextOfficer = data.fridayOfficers.find((officer) => officer.date >= today)
    ?? data.fridayOfficers[0];
  const upcoming = data.events.filter((event) => !event.startsAt || event.startsAt >= now).slice(0, 2);
  const shownEvents = upcoming.length ? upcoming : data.events.slice(0, 2);

  const copyHadith = async () => {
    if (!content?.hadith) return;
    try {
      await navigator.clipboard.writeText(
        `${content.hadith.text}${content.hadith.source ? ` — ${content.hadith.source}` : ''}`,
      );
      notify('Renungan disalin!');
    } catch {
      notify('Belum dapat menyalin renungan.');
    }
  };

  return (
    <>
      <PosterCarousel data={data} />

      {content?.announcement && (
        <section className="announcement-strip" aria-label="Pengumuman">
          <span>Pengumuman</span>
          <p>{content.announcement}</p>
        </section>
      )}

      <button type="button" className="kas-strip" onClick={() => go('kas')}>
        <span>
          <span className="kas-strip-lbl">Saldo Kas Masjid</span>
          <span className="kas-strip-val num">{rupiah.format(data.summary.totalBalance)}</span>
        </span>
        <span className="kas-strip-go">Rincian ›</span>
      </button>

      {nextOfficer && (
        <section className="card" aria-label="Petugas Jumat terdekat">
          <div className="card-head">
            <div className="card-title">🕌 Petugas Shalat Jumat</div>
            <span className="muted">{formatShortDate(nextOfficer.date)}</span>
          </div>
          <div className="info-row"><span>Khatib</span><strong>{nextOfficer.khatib || '—'}</strong></div>
          <div className="info-row"><span>Imam</span><strong>{nextOfficer.imam || '—'}</strong></div>
          <div className="info-row">
            <span>Muadzin / Bilal</span>
            <strong>
              {[nextOfficer.muadzin, nextOfficer.bilal].filter(Boolean).join(' / ') || '—'}
            </strong>
          </div>
        </section>
      )}

      {shownEvents.length > 0 && (
        <section className="card" aria-label="Kajian terdekat">
          <div className="card-head">
            <div className="card-title">📅 Kajian Terdekat</div>
            <button type="button" className="card-link" onClick={() => go('media')}>
              Lihat semua
            </button>
          </div>
          {shownEvents.map((event) => (
            <EventCard key={event.id} event={event} data={data} onEvent={onEvent} />
          ))}
        </section>
      )}

      {content?.hadith && (content.hadith.arabic || content.hadith.text) && (
        <section className="hadith-strip" aria-label="Renungan hari ini">
          <div className="hadith-head">
            <span>Renungan Hari Ini</span>
            <button type="button" className="card-link" onClick={copyHadith}>Salin</button>
          </div>
          {content.hadith.arabic && <div className="arab">{content.hadith.arabic}</div>}
          {content.hadith.text && <p className="hadith-text">“{content.hadith.text}”</p>}
          {content.hadith.source && <p className="muted hadith-source">— {content.hadith.source}</p>}
        </section>
      )}
    </>
  );
}

function CashPage({ data, notify }: { data: PortalData; notify: Notify }) {
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<PublicTransaction | null>(null);
  const shown = data.transactions.filter((trx) => filter === 'all' || trx.type === filter);
  const monthMax = Math.max(1, data.summary.monthIncome, data.summary.monthExpense);
  const balances = data.config.finance.funds.map((fund) => ({
    ...fund,
    balance: Math.max(0, data.summary.balances[fund.id] ?? 0),
  }));
  const balanceTotal = Math.max(1, balances.reduce((sum, fund) => sum + fund.balance, 0));
  const circumference = 2 * Math.PI * 34;
  let donutOffset = 0;
  const donutColors = ['#0d5c46', '#c9972c', '#175cd3'];
  const renovation = data.config.content?.renovation;
  const renovationPercent = renovation && renovation.target > 0
    ? Math.min(100, Math.max(0, (renovation.current / renovation.target) * 100))
    : 0;

  const exportCsv = () => {
    const rows = [
      ['Tanggal', 'Pos', 'Jenis', 'Kategori', 'Keterangan', 'Nominal', 'Status'],
      ...data.transactions.map((trx) => [
        trx.date, fundName(data, trx.fundId), trx.type === 'income' ? 'Masuk' : 'Keluar',
        trx.category, trx.description, trx.amount, trx.status,
      ]),
    ];
    const csv = `\ufeff${rows
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n')}`;
    downloadText('kas-masjid.csv', csv, 'text/csv;charset=utf-8');
    notify('Laporan CSV diunduh!');
  };

  return (
    <>
      <section className="card kas-highlight" aria-label="Total saldo kas">
        <div className="kas-highlight-label">Transparansi Kas (Terverifikasi)</div>
        <div className="kas-big num">{rupiah.format(data.summary.totalBalance)}</div>
        <div className="kas-row">
          <div className="kas-box">
            <small>Total Masuk</small>
            <strong className="num">{rupiah.format(data.summary.monthIncome)}</strong>
          </div>
          <div className="kas-box">
            <small>Total Keluar</small>
            <strong className="num">{rupiah.format(data.summary.monthExpense)}</strong>
          </div>
        </div>
        {data.config.isExampleData && <p className="kas-example">Angka masih data contoh.</p>}
      </section>

      <button
        type="button" className="door-btn" aria-expanded={drawerOpen}
        onClick={() => setDrawerOpen((value) => !value)}
      >
        <span>
          📊 Lihat Grafik, 3 Pos Dana{renovation ? ' & Target Renovasi' : ''}
          <span className="door-sub">Ketuk untuk membuka rincian visual</span>
        </span>
        <ChevronDown size={20} className={drawerOpen ? 'chevron open' : 'chevron'} aria-hidden="true" />
      </button>
      {drawerOpen && (
        <div className="drawer open">
          <section className="card" aria-label="Rincian pos dana">
            <div className="row-3 fund-row">
              {balances.map((fund) => (
                <div key={fund.id} className="pos-mini">
                  <small>{fund.name}</small>
                  <strong className="num">{rupiah.format(fund.balance)}</strong>
                </div>
              ))}
            </div>

            <div className="row-2 chart-row">
              <svg viewBox="0 0 140 100" className="bar-svg" role="img" aria-label="Grafik masuk dan keluar bulan ini">
                <rect
                  x="20" y={80 - (data.summary.monthIncome / monthMax) * 66}
                  width="36" height={(data.summary.monthIncome / monthMax) * 66}
                  rx="6" fill="#0d5c46"
                />
                <text x="38" y="10" textAnchor="middle" className="chart-value">
                  {compactRupiah(data.summary.monthIncome)}
                </text>
                <text x="38" y="94" textAnchor="middle" className="chart-label">Masuk</text>
                <rect
                  x="82" y={80 - (data.summary.monthExpense / monthMax) * 66}
                  width="36" height={(data.summary.monthExpense / monthMax) * 66}
                  rx="6" fill="#c9972c"
                />
                <text x="100" y="10" textAnchor="middle" className="chart-value">
                  {compactRupiah(data.summary.monthExpense)}
                </text>
                <text x="100" y="94" textAnchor="middle" className="chart-label">Keluar</text>
              </svg>
              <div className="donut-wrap">
                <svg viewBox="0 0 90 90" className="donut-svg" role="img" aria-label="Komposisi saldo per pos dana">
                  <circle cx="45" cy="45" r="34" fill="none" stroke="var(--border)" strokeWidth="12" />
                  {balances.map((fund, index) => {
                    const length = (fund.balance / balanceTotal) * circumference;
                    const segment = (
                      <circle
                        key={fund.id} cx="45" cy="45" r="34" fill="none"
                        stroke={donutColors[index % donutColors.length]} strokeWidth="12"
                        strokeDasharray={`${length} ${circumference}`}
                        strokeDashoffset={-donutOffset}
                        transform="rotate(-90 45 45)"
                      />
                    );
                    donutOffset += length;
                    return segment;
                  })}
                </svg>
                <div className="muted donut-legend">
                  {balances.map((fund) => fund.name).join(' • ')}
                </div>
              </div>
            </div>

            {renovation && (
              <>
                <hr className="dashed-separator" />
                <div className="renovation-title">{renovation.title}</div>
                <div className="prog-bg" aria-label={`Target renovasi ${Math.round(renovationPercent)} persen`}>
                  <div className="prog-fill" style={{ width: `${renovationPercent}%` }} />
                </div>
                <div className="renovation-values muted num">
                  <span>{rupiah.format(renovation.current)}</span>
                  <span>Target {rupiah.format(renovation.target)}</span>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <section className="card" aria-label="Riwayat transaksi publik">
        <div className="card-head">
          <div className="card-title">Riwayat Transaksi</div>
          <button type="button" className="card-link" onClick={exportCsv}>
            <Download size={15} aria-hidden="true" /> Unduh CSV
          </button>
        </div>
        <div className="chips" role="group" aria-label="Filter transaksi">
          {([['all', 'Semua'], ['income', 'Masuk'], ['expense', 'Keluar']] as const).map(([key, label]) => (
            <button
              key={key} type="button" aria-pressed={filter === key}
              className={filter === key ? 'chip active' : 'chip'}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {shown.length === 0 && <p className="muted">Belum ada transaksi publik pada filter ini.</p>}
        <div>
          {shown.map((trx) => (
            <button key={trx.id} type="button" className="tx-item" onClick={() => setSelected(trx)}>
              <span className="tx-left">
                <span className={`tx-dot ${trx.type === 'income' ? 'in' : 'out'}`} aria-hidden="true">
                  {trx.type === 'income' ? '↓' : '↑'}
                </span>
                <span className="tx-main">
                  <strong>{trx.description || trx.category || 'Transaksi'}</strong>
                  <span className="muted">
                    {formatShortDate(trx.date)} • {fundName(data, trx.fundId)}
                    {trx.category ? ` • ${trx.category}` : ''}
                  </span>
                </span>
              </span>
              <span className={`tx-amount num ${trx.type === 'income' ? 'in' : 'out'}`}>
                {trx.type === 'income' ? '+' : '-'} {rupiah.format(trx.amount)}
              </span>
            </button>
          ))}
        </div>
        <p className="muted privacy-note">
          Hanya data publik aman yang ditampilkan. Nama donatur, bukti transfer, dan penerima
          bantuan tidak ditampilkan.
        </p>
      </section>

      {selected && (
        <Modal title="🧾 Bukti Nota Transaksi" onClose={() => setSelected(null)}>
          <div className="nota-box">
            <strong>{data.config.profile.name.toUpperCase()}</strong><br />
            No. Nota: {selected.id.slice(0, 12)}<br />
            ----------------<br />
            Tanggal: {formatShortDate(selected.date, true)}<br />
            Pos: {fundName(data, selected.fundId)}<br />
            Jenis: {selected.type === 'income' ? 'Masuk' : 'Keluar'}<br />
            Kategori: {selected.category || '—'}<br />
            Ket.: {selected.description || '—'}<br />
            Jumlah: <strong>{rupiah.format(selected.amount)}</strong><br />
            Status: {selected.status === 'posted' ? 'TERVERIFIKASI' : 'DIBATALKAN'}
          </div>
          <button type="button" className="btn-primary" onClick={() => setSelected(null)}>
            Tutup
          </button>
        </Modal>
      )}
    </>
  );
}

function MediaPage({
  data, onEvent,
}: {
  data: PortalData; onEvent: (event: MosqueEvent) => void;
}) {
  const videos = data.config.content?.youtubeVideos ?? [];
  return (
    <>
      <section className="card" aria-label="Video YouTube">
        <div className="card-head"><div className="card-title">🎬 Video YouTube Terbaru</div></div>
        {videos.length === 0 && (
          <p className="muted">Belum ada video yang diisi melalui aplikasi admin.</p>
        )}
        {videos.map((video) => {
          const id = youtubeId(video.url);
          const card = (
            <>
              <span className={`video-thumb ${video.kind === 'shorts' ? 'alt' : ''}`}>
                {id && (
                  <img
                    src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
                    alt="" loading="lazy"
                  />
                )}
                <span className="yt-pill">
                  {video.kind === 'shorts' ? 'SHORTS' : 'YOUTUBE • FULL'}
                  {video.duration ? ` • ${video.duration}` : ''}
                </span>
                <span className="play-circle" aria-hidden="true">
                  <Play size={18} fill="currentColor" />
                </span>
              </span>
              <span className="video-copy">
                <strong>{video.title}</strong>
                <span className="muted">
                  {[video.speaker, video.duration].filter(Boolean).join(' • ')
                    || (video.url ? 'Buka di YouTube' : 'Tautan belum diisi admin')}
                </span>
              </span>
            </>
          );
          return video.url ? (
            <a
              key={video.id} className="video-card" href={video.url}
              target="_blank" rel="noreferrer"
            >
              {card}
            </a>
          ) : (
            <div key={video.id} className="video-card video-card-disabled">{card}</div>
          );
        })}
      </section>

      <section className="card" aria-label="Jadwal kajian">
        <div className="card-head">
          <div className="card-title">
            <CalendarDays size={18} aria-hidden="true" /> Jadwal Kajian
          </div>
        </div>
        {data.events.length === 0 && <p className="muted">Belum ada jadwal kajian.</p>}
        {data.events.map((event) => (
          <EventCard key={event.id} event={event} data={data} onEvent={onEvent} />
        ))}
      </section>
    </>
  );
}

function CopyButton({
  value, label, notify,
}: {
  value: string; label: string; notify: Notify;
}) {
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      notify('Nomor rekening disalin!');
    } catch {
      notify('Belum dapat menyalin nomor rekening.');
    }
  }, [notify, value]);
  return (
    <button type="button" className="btn-sm" onClick={copy} aria-label={label}>
      <Copy size={15} aria-hidden="true" /> Salin
    </button>
  );
}

function InfaqPage({ data, notify }: { data: PortalData; notify: Notify }) {
  const { finance } = data.config;
  const donationItems = data.config.content?.donationItems ?? [];
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [donationOpen, setDonationOpen] = useState(false);
  const [form, setForm] = useState({
    donorName: '',
    amount: '',
    fundId: 'operasional' as FundId,
    method: 'transfer' as 'transfer' | 'qris' | 'cash' | 'other',
    transferDate: new Date().toISOString().slice(0, 10),
    proofUrl: '',
    note: '',
  });
  const [status, setStatus] = useState<{ kind: 'idle' | 'sending' | 'ok' | 'error'; message: string }>({
    kind: 'idle', message: '',
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(form.amount.replace(/[^\d]/g, ''));
    if (!Number.isFinite(amount) || amount < 1000) {
      setStatus({ kind: 'error', message: 'Nominal minimal Rp1.000.' });
      return;
    }
    if (!form.transferDate) {
      setStatus({ kind: 'error', message: 'Tanggal transfer wajib diisi.' });
      return;
    }
    if (form.proofUrl && !/^https?:\/\//i.test(form.proofUrl.trim())) {
      setStatus({ kind: 'error', message: 'Link bukti harus diawali http:// atau https://.' });
      return;
    }
    setStatus({ kind: 'sending', message: 'Mengirim konfirmasi…' });
    try {
      const { submitInfaq } = await import('./firebase');
      await submitInfaq({
        donorName: form.donorName.trim() || 'Hamba Allah',
        amount,
        fundId: form.fundId,
        method: form.method,
        transferDate: form.transferDate,
        proofUrl: form.proofUrl,
        note: form.note,
      });
      setStatus({
        kind: 'ok',
        message: 'Konfirmasi terkirim. Bendahara akan memeriksa sebelum infaq dicatat ke kas.',
      });
      setForm((current) => ({ ...current, amount: '', proofUrl: '', note: '' }));
      notify('Konfirmasi infaq terkirim!');
    } catch {
      setStatus({
        kind: 'error',
        message: 'Konfirmasi belum dapat dikirim. Coba lagi nanti atau hubungi humas.',
      });
    }
  };

  return (
    <>
      <section className="card" aria-label="Tujuan infaq resmi">
        <div className="card-head"><div className="card-title">💛 Infaq & Sedekah Masjid</div></div>
        <div className="qris-box">
          <div className="qris-title">QRIS</div>
          <div className="qris-merchant">
            {finance.qrisMerchantName || data.config.profile.name}
          </div>
          {finance.qrisImageUrl ? (
            <>
              <img src={finance.qrisImageUrl} alt="QRIS resmi masjid" className="qris-img" />
              <a
                className="btn-sm outline" href={finance.qrisImageUrl}
                download target="_blank" rel="noreferrer"
              >
                <Download size={15} aria-hidden="true" /> Unduh QRIS
              </a>
            </>
          ) : (
            <div className="qris-empty">
              QRIS resmi belum diatur admin. Jangan membayar ke QR lain yang
              mengatasnamakan masjid.
            </div>
          )}
          <div className="muted">Pastikan nama merchant resmi BKM sebelum membayar.</div>
        </div>

        {finance.bankAccounts.map((account) => (
          <div key={account.id} className="rek-box">
            <div>
              <div className="rek-bank">{account.bank}</div>
              <div className="rek-number num">{account.accountNumber}</div>
              <div className="muted">a.n. {account.accountName}</div>
            </div>
            <CopyButton
              value={account.accountNumber}
              label={`Salin nomor rekening ${account.bank}`}
              notify={notify}
            />
          </div>
        ))}
        {!finance.qrisImageUrl && finance.bankAccounts.length === 0 && (
          <p className="inline-note">
            Tujuan infaq resmi belum diisi admin
            {data.config.isExampleData ? ' pada data contoh ini' : ''}.
          </p>
        )}
      </section>

      <button
        type="button" className="door-btn" aria-expanded={confirmOpen}
        onClick={() => setConfirmOpen((value) => !value)}
      >
        <span>
          ✅ Sudah Transfer? Konfirmasi Infaq
          <span className="door-sub">Agar tercatat oleh Bendahara di laporan kas</span>
        </span>
        <ChevronDown size={20} className={confirmOpen ? 'chevron open' : 'chevron'} aria-hidden="true" />
      </button>
      {confirmOpen && (
        <div className="drawer open">
          <section className="card" aria-label="Form konfirmasi infaq">
            <form className="form" onSubmit={submit}>
              <div className="fg">
                <label htmlFor="infaq-name">Nama Donatur</label>
                <input
                  id="infaq-name" value={form.donorName} autoComplete="name"
                  placeholder="Kosongkan untuk Hamba Allah"
                  onChange={(event) => setForm({ ...form, donorName: event.target.value })}
                />
              </div>
              <div className="row-2 form-row">
                <div className="fg">
                  <label htmlFor="infaq-fund">Pos Dana</label>
                  <select
                    id="infaq-fund" value={form.fundId}
                    onChange={(event) => setForm({ ...form, fundId: event.target.value as FundId })}
                  >
                    {finance.funds.map((fund) => (
                      <option key={fund.id} value={fund.id}>{fund.name}</option>
                    ))}
                  </select>
                </div>
                <div className="fg">
                  <label htmlFor="infaq-amount">Nominal (Rp)</label>
                  <input
                    id="infaq-amount" value={form.amount} inputMode="numeric" placeholder="50000"
                    onChange={(event) => setForm({ ...form, amount: event.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="row-2 form-row">
                <div className="fg">
                  <label htmlFor="infaq-method">Cara Bayar</label>
                  <select
                    id="infaq-method" value={form.method}
                    onChange={(event) => setForm({
                      ...form, method: event.target.value as typeof form.method,
                    })}
                  >
                    <option value="transfer">Transfer</option>
                    <option value="qris">QRIS</option>
                    <option value="cash">Tunai</option>
                    <option value="other">Lainnya</option>
                  </select>
                </div>
                <div className="fg">
                  <label htmlFor="infaq-date">Tanggal Transfer</label>
                  <input
                    id="infaq-date" type="date" value={form.transferDate}
                    onChange={(event) => setForm({ ...form, transferDate: event.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="fg">
                <label htmlFor="infaq-note">Catatan / Doa</label>
                <input
                  id="infaq-note" value={form.note} placeholder="Semoga berkah..."
                  onChange={(event) => setForm({ ...form, note: event.target.value })}
                />
              </div>
              <div className="fg">
                <label htmlFor="infaq-proof">Link Bukti Transfer (opsional)</label>
                <input
                  id="infaq-proof" value={form.proofUrl} inputMode="url" placeholder="https://…"
                  onChange={(event) => setForm({ ...form, proofUrl: event.target.value })}
                />
              </div>
              <button type="submit" className="btn-primary" disabled={status.kind === 'sending'}>
                {status.kind === 'sending' ? 'Mengirim…' : 'Kirim Konfirmasi'}
              </button>
              {status.message && (
                <p className={status.kind === 'error' ? 'form-status error' : 'form-status ok'} role="status">
                  {status.message}
                </p>
              )}
            </form>
          </section>
        </div>
      )}

      {donationItems.length > 0 && (
        <>
          <button
            type="button" className="door-btn" aria-expanded={donationOpen}
            onClick={() => setDonationOpen((value) => !value)}
          >
            <span>
              📦 Kebutuhan Donasi Barang
              <span className="door-sub">Sedekah non-tunai untuk kegiatan masjid</span>
            </span>
            <ChevronDown size={20} className={donationOpen ? 'chevron open' : 'chevron'} aria-hidden="true" />
          </button>
          {donationOpen && (
            <div className="drawer open">
              <section className="card" aria-label="Kebutuhan donasi barang">
                {donationItems.map((item) => (
                  <div key={item.id} className="info-row">
                    <span>{item.name}</span><strong>{item.qty}</strong>
                  </div>
                ))}
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}

type ProfileModal = 'maps' | 'board' | 'facilities' | 'lost' | 'feedback' | 'history' | null;

function ProfilePage({
  data, dark, largeText, onDark, onLargeText, notify,
}: {
  data: PortalData; dark: boolean; largeText: boolean;
  onDark: () => void; onLargeText: () => void; notify: Notify;
}) {
  const { profile } = data.config;
  const content = data.config.content;
  const services = content?.services ?? [];
  const lostItems = content?.lostItems ?? [];
  const waDigits = phoneDigits(profile.whatsappHumas);
  const ambulanceDigits = phoneDigits(content?.ambulancePhone ?? '');
  const mapsHref = profile.mapsUrl
    || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${profile.name} ${profile.address}`)}`;
  const [modal, setModal] = useState<ProfileModal>(null);
  const [feedback, setFeedback] = useState({ category: 'Fasilitas Rusak', name: '', message: '' });

  const sendFeedback = (event: FormEvent) => {
    event.preventDefault();
    if (!waDigits) {
      notify('Kotak saran belum aktif karena WhatsApp humas belum diatur.');
      return;
    }
    if (!feedback.message.trim()) {
      notify('Tulis pesan atau laporan terlebih dahulu.');
      return;
    }
    const text = [
      `Assalamu’alaikum, saya ingin menyampaikan ${feedback.category.toLowerCase()} untuk ${profile.name}.`,
      feedback.name.trim() ? `Nama: ${feedback.name.trim()}` : '',
      `Pesan: ${feedback.message.trim()}`,
    ].filter(Boolean).join('\n');
    window.open(`https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer');
    setModal(null);
    notify('Membuka WhatsApp Humas…');
  };

  return (
    <>
      <section className="card" aria-label="Layanan jamaah">
        <div className="card-head"><div className="card-title">🤝 Layanan Jamaah</div></div>
        {services.length > 0 ? (
          <div className="service-grid">
            {services.map((service) => {
              const body = (
                <>
                  <h5>{service.icon && <>{service.icon} </>}{service.title}</h5>
                  {service.description && <p className="muted">{service.description}</p>}
                </>
              );
              return service.url ? (
                <a
                  key={service.id} className="service-card service-link" href={service.url}
                  target="_blank" rel="noreferrer"
                >
                  {body}
                </a>
              ) : (
                <div key={service.id} className="service-card">{body}</div>
              );
            })}
          </div>
        ) : (
          <p className="muted">Layanan jamaah belum diisi melalui aplikasi admin.</p>
        )}

        {(waDigits || ambulanceDigits) && (
          <div className="row-2 profile-actions">
            {waDigits && (
              <a
                className="btn-primary profile-action" href={`https://wa.me/${waDigits}`}
                target="_blank" rel="noreferrer"
              >
                <MessageCircle size={17} aria-hidden="true" /> WA Humas
              </a>
            )}
            {ambulanceDigits && (
              <a className="btn-sm outline profile-action" href={`tel:+${ambulanceDigits}`}>
                🚑 Ambulans
              </a>
            )}
          </div>
        )}
      </section>

      <div className="menu-group">
        <button type="button" className="menu-item" onClick={() => setModal('maps')}>
          <span>📍 Alamat & Google Maps</span><small>›</small>
        </button>
        <button type="button" className="menu-item" onClick={() => setModal('board')}>
          <span>🏛️ Struktur Pengurus BKM</span><small>›</small>
        </button>
        <button type="button" className="menu-item" onClick={() => setModal('facilities')}>
          <span>♿ Fasilitas Ramah Jamaah & Musafir</span><small>›</small>
        </button>
        <button type="button" className="menu-item" onClick={() => setModal('lost')}>
          <span>🔎 Barang Tertinggal (Lost & Found)</span>
          <small>{lostItems.length ? `${lostItems.length} ›` : '›'}</small>
        </button>
        <button type="button" className="menu-item" onClick={() => setModal('feedback')}>
          <span>📮 Kotak Saran / Lapor Fasilitas</span><small>›</small>
        </button>
        <button type="button" className="menu-item" onClick={() => setModal('history')}>
          <span>📜 Sejarah Masjid</span><small>›</small>
        </button>
      </div>

      <div className="menu-group" aria-label="Pengaturan tampilan">
        <button type="button" className="menu-item" aria-pressed={largeText} onClick={onLargeText}>
          <span className="menu-label"><Type size={18} aria-hidden="true" /> Ukuran Huruf Ramah Lansia (A+)</span>
          <small>{largeText ? 'Besar' : 'Normal'}</small>
        </button>
        <button type="button" className="menu-item" aria-pressed={dark} onClick={onDark}>
          <span className="menu-label"><Moon size={18} aria-hidden="true" /> Mode Gelap (Malam / Subuh)</span>
          <small>{dark ? 'Hidup' : 'Mati'}</small>
        </button>
      </div>

      <p className="muted small center profile-footer">
        {data.notice} Data terakhir dimuat{' '}
        {formatClock(data.loadedAt, data.config.location.timezone)}.
      </p>

      {modal === 'maps' && (
        <Modal title="📍 Alamat & Lokasi" onClose={() => setModal(null)}>
          <p className="muted modal-copy">
            {profile.address}, {profile.city}, {profile.province}
          </p>
          <a className="btn-primary modal-action" href={mapsHref} target="_blank" rel="noreferrer">
            <MapPin size={17} aria-hidden="true" /> Buka Google Maps
          </a>
        </Modal>
      )}

      {modal === 'board' && (
        <Modal title="🏛️ Struktur Pengurus BKM" onClose={() => setModal(null)}>
          <div className="modal-list">
            {data.config.boardMembers.length === 0 && (
              <p className="muted">Belum ada data pengurus.</p>
            )}
            {data.config.boardMembers.map((member) => (
              <div key={member.id} className="info-row">
                <span>{member.role}</span><strong>{member.name}</strong>
              </div>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => setModal(null)}>Tutup</button>
        </Modal>
      )}

      {modal === 'facilities' && (
        <Modal title="♿ Fasilitas Ramah Jamaah" onClose={() => setModal(null)}>
          <div className="modal-list">
            {data.config.facilities.length === 0 && (
              <p className="muted">Belum ada data fasilitas.</p>
            )}
            {data.config.facilities.map((facility) => (
              <div key={facility} className="info-row">
                <span>{facility}</span><span className="badge">Tersedia</span>
              </div>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => setModal(null)}>Tutup</button>
        </Modal>
      )}

      {modal === 'lost' && (
        <Modal title="🔎 Barang Tertinggal" onClose={() => setModal(null)}>
          <div className="modal-list">
            {lostItems.length === 0 && <p className="muted">Belum ada barang tertinggal yang dicatat.</p>}
            {lostItems.map((item) => (
              <div key={item.id} className="info-row lost-row">
                <span>
                  <strong>{item.title}</strong>
                  {item.detail && <small>{item.detail}</small>}
                </span>
                {item.date && <small className="muted">{formatShortDate(item.date)}</small>}
              </div>
            ))}
          </div>
          <button type="button" className="btn-primary" onClick={() => setModal(null)}>Tutup</button>
        </Modal>
      )}

      {modal === 'feedback' && (
        <Modal title="📮 Kotak Saran / Lapor Fasilitas" onClose={() => setModal(null)}>
          {!waDigits && (
            <p className="inline-note">
              Kotak saran belum aktif karena nomor WhatsApp humas belum diatur admin.
            </p>
          )}
          <form className="form" onSubmit={sendFeedback}>
            <div className="fg">
              <label htmlFor="feedback-category">Kategori</label>
              <select
                id="feedback-category" value={feedback.category}
                onChange={(event) => setFeedback({ ...feedback, category: event.target.value })}
              >
                <option>Fasilitas Rusak</option>
                <option>Saran Kegiatan</option>
                <option>Pertanyaan</option>
              </select>
            </div>
            <div className="fg">
              <label htmlFor="feedback-name">Nama (opsional)</label>
              <input
                id="feedback-name" value={feedback.name} placeholder="Hamba Allah"
                onChange={(event) => setFeedback({ ...feedback, name: event.target.value })}
              />
            </div>
            <div className="fg">
              <label htmlFor="feedback-message">Pesan / Laporan</label>
              <textarea
                id="feedback-message" value={feedback.message}
                placeholder="Tulis pesan atau fasilitas rusak..."
                onChange={(event) => setFeedback({ ...feedback, message: event.target.value })}
                required
              />
            </div>
            <button type="submit" className="btn-primary" disabled={!waDigits}>
              Kirim ke Pengurus
            </button>
          </form>
        </Modal>
      )}

      {modal === 'history' && (
        <Modal title="📜 Sejarah Masjid" onClose={() => setModal(null)}>
          <p className="muted modal-copy">
            {profile.history || 'Sejarah masjid akan diisi melalui aplikasi admin.'}
          </p>
          <button type="button" className="btn-primary" onClick={() => setModal(null)}>Tutup</button>
        </Modal>
      )}
    </>
  );
}

function EventModal({
  event, data, onClose, notify,
}: {
  event: MosqueEvent; data: PortalData; onClose: () => void; notify: Notify;
}) {
  const saveCalendar = () => {
    if (!event.startsAt) {
      notify('Waktu kegiatan belum ditentukan.');
      return;
    }
    const end = event.endsAt ?? new Date(event.startsAt.getTime() + 3600000);
    const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aplikasi Masjid//Portal Jamaah//ID',
      'BEGIN:VEVENT', `UID:${event.id}@aplikasi-masjid`,
      `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(event.startsAt)}`,
      `DTEND:${stamp(end)}`, `SUMMARY:${escape(event.title)}`,
      `DESCRIPTION:${escape([event.speaker, event.description].filter(Boolean).join('\n'))}`,
      `LOCATION:${escape(event.location || data.config.profile.name)}`,
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    downloadText('jadwal-kajian.ics', ics, 'text/calendar;charset=utf-8');
    notify('Kalender kajian diunduh!');
  };

  return (
    <Modal title={event.title} onClose={onClose}>
      <div className="story-card">
        <span>{event.category || 'Kajian'}</span>
        <strong>{event.title}</strong>
        {event.speaker && <p>{event.speaker}</p>}
        <p>{formatEventDate(event.startsAt, data.config.location.timezone)}</p>
        {event.location && <p>{event.location}</p>}
      </div>
      {event.description && <p className="muted modal-copy">{event.description}</p>}
      <div className="row-2 modal-actions">
        <button type="button" className="btn-sm" onClick={saveCalendar} disabled={!event.startsAt}>
          Simpan Kalender
        </button>
        <button type="button" className="btn-sm outline" onClick={onClose}>Tutup</button>
      </div>
    </Modal>
  );
}

function TvScreen({ data }: { data: PortalData }) {
  const now = useNow();
  const tz = data.config.location.timezone;
  const times = useMemo(() => prayerTimesFor(data.config, now), [data.config, now]);
  const next = nextPrayer(times, now);
  const tomorrow = useMemo(
    () => prayerTimesFor(data.config, new Date(now.getTime() + 86400000)),
    [data.config, now],
  );
  const nextEffective: PrayerTime | null = next ?? tomorrow.find((t) => t.key === 'fajr') ?? null;
  const phase = currentPrayerPhase(times, data.config.prayer.quietScreenMinutes, now);
  const banners = data.banners.slice(0, 5);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [qrUrl, setQrUrl] = useState('');
  const [shift, setShift] = useState(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (banners.length < 2) return;
    const id = window.setInterval(
      () => setBannerIndex((i) => (i + 1) % banners.length),
      Math.max(4, data.config.tv.posterDurationSeconds) * 1000,
    );
    return () => window.clearInterval(id);
  }, [banners.length, data.config.tv.posterDurationSeconds]);

  useEffect(() => {
    const portalUrl = `${window.location.origin}${window.location.pathname}`;
    import('qrcode')
      .then((mod) => mod.default.toDataURL(portalUrl, { width: 320, margin: 1 }))
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setShift((s) => (s + 1) % 4), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && !cancelled) {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake lock tidak tersedia/ditolak; TV tetap berjalan.
      }
    };
    requestWakeLock();
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      wakeLockRef.current?.release().catch(() => undefined);
    };
  }, []);

  const shiftStyle = {
    transform: `translate(${[0, 3, 0, -3][shift]}px, ${[0, 2, -2, 0][shift]}px)`,
  };

  if (phase.phase === 'quiet' && phase.prayer) {
    return (
      <div className="tv tv-quiet" style={shiftStyle}>
        <span className="tv-quiet-label">Waktu {phase.prayer.label}</span>
        <strong>Mohon tenang, shalat sedang berlangsung</strong>
        <span>Matikan atau senyapkan telepon genggam</span>
        <span className="tv-quiet-clock">{formatClock(now, tz)}</span>
      </div>
    );
  }

  if (phase.phase === 'iqamah' && phase.prayer?.iqamah) {
    return (
      <div className="tv tv-iqamah" style={shiftStyle}>
        <span className="tv-iqamah-label">Menuju Iqomah {phase.prayer.label}</span>
        <strong className="tv-iqamah-clock">{countdownText(phase.prayer.iqamah, now)}</strong>
        <span>Mohon luruskan dan rapatkan shaf, serta nonaktifkan dering HP</span>
        <span className="tv-quiet-clock">{formatClock(now, tz)}</span>
      </div>
    );
  }

  const banner = banners.length ? banners[Math.min(bannerIndex, banners.length - 1)] : null;
  const five = times.filter((t) => t.isPrayer);
  const slideSeconds = Math.max(4, data.config.tv.posterDurationSeconds);

  return (
    <div className="tv" style={shiftStyle}>
      <header className="tv-head">
        <div className="tv-brand">
          {data.config.profile.logoUrl && (
            <img src={data.config.profile.logoUrl} alt="" className="tv-logo" />
          )}
          <div>
            <h1>{data.config.profile.name}</h1>
            <span>
              {formatGregorian(now, tz)} • {formatHijri(now, data.config.prayer.hijriAdjustmentDays)}
              {data.config.isExampleData ? ' • Data contoh' : ''}
            </span>
          </div>
        </div>
        <div className="tv-clock" aria-label="Jam sekarang">{formatClock(now, tz, true)}</div>
      </header>

      <div className="tv-main">
        <section className="tv-slide" aria-label="Poster dan pengumuman TV">
          {banners.length > 1 && (
            <div className="tv-pbars" aria-hidden="true">
              {banners.map((item, i) => (
                <span key={item.id} className="tv-pbar">
                  {i < bannerIndex && <span className="tv-pbar-fill done" />}
                  {i === bannerIndex && (
                    <span
                      key={`${bannerIndex}-${item.id}`}
                      className="tv-pbar-fill running"
                      style={{ animationDuration: `${slideSeconds}s` }}
                    />
                  )}
                </span>
              ))}
            </div>
          )}
          {banner?.imageUrl ? (
            <img src={banner.imageUrl} alt={banner.title} className="tv-slide-img" />
          ) : (
            <div className="tv-poster-fallback">
              <span className="tv-slide-badge">Pengumuman masjid</span>
              <strong>{banner?.title ?? 'Selamat datang di masjid'}</strong>
              <span>{banner?.subtitle ?? data.config.profile.tagline}</span>
            </div>
          )}
          {banner?.imageUrl && (banner.title || banner.subtitle) && (
            <div className="tv-slide-caption">
              <strong>{banner.title}</strong>
              {banner.subtitle && <span>{banner.subtitle}</span>}
            </div>
          )}
        </section>

        <aside className="tv-side">
          <section className="tv-panel tv-countdown-panel" aria-label="Hitung mundur shalat">
            <h2>Menuju {nextEffective?.label ?? 'Shalat Berikutnya'}</h2>
            <strong className="tv-countdown num">
              {nextEffective ? countdownText(nextEffective.date, now) : '--:--'}
            </strong>
            {nextEffective && (
              <span>
                Adzan {formatTime(nextEffective.date, tz)}
                {nextEffective.iqamah ? ` • Iqomah ${formatTime(nextEffective.iqamah, tz)}` : ''}
              </span>
            )}
          </section>

          {data.config.tv.showCashBalance && (
            <section className="tv-panel tv-cash" aria-label="Saldo kas masjid">
              <span>Saldo Kas Masjid</span>
              <strong className="num">{rupiah.format(data.summary.totalBalance)}</strong>
            </section>
          )}

          {data.config.tv.showQrPortal && (
            <section className="tv-panel tv-qr-panel" aria-label="QR portal jamaah">
              <div className="tv-qr">
                {qrUrl
                  ? <img src={qrUrl} alt="QR menuju portal jamaah" />
                  : <div className="tv-qr-box">{window.location.origin}</div>}
              </div>
              <span>Pindai untuk membuka<br />portal jamaah di HP</span>
            </section>
          )}
        </aside>
      </div>

      <div className="tv-times" aria-label="Lima waktu shalat">
        {five.map((time) => (
          <div
            key={time.key}
            className={`tv-time ${nextEffective?.key === time.key ? 'next' : ''}`}
          >
            <span>{time.label}</span>
            <strong className="num">{formatTime(time.date, tz)}</strong>
          </div>
        ))}
      </div>

      <footer className="tv-ticker" aria-label="Running text">
        <span className="ticker-badge">INFO</span>
        <div className="tv-ticker-wrap">
          <div className="tv-ticker-track">
            <span>{data.config.content?.announcement || data.config.tv.runningText}</span>
            <span aria-hidden="true">
              {data.config.content?.announcement || data.config.tv.runningText}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
