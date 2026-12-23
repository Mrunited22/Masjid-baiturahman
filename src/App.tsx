import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, ChevronDown, ChevronRight, Copy, Download, HandHeart, Home, Info,
  MapPin, MessageCircle, Monitor, Moon, Play, Sun, Type, Users, Wallet,
} from 'lucide-react';

import { fallbackData } from './fallback';
import {
  countdownText, currentPrayerPhase, formatClock, formatGregorian,
  formatHijri, formatTime, nextPrayer, prayerTimesFor, type PrayerTime,
} from './prayer';
import type { FundId, PortalData } from './types';

type Tab = 'beranda' | 'kas' | 'media' | 'infaq' | 'profil';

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

function eventDateParts(date: Date | null, timeZone: string): { day: string; month: string } {
  if (!date) return { day: '—', month: 'menyusul' };
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone, day: 'numeric', month: 'short',
  }).formatToParts(date);
  return {
    day: parts.find((part) => part.type === 'day')?.value ?? '—',
    month: parts.find((part) => part.type === 'month')?.value ?? '',
  };
}

function formatShortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(date);
}

export default function App() {
  const [data, setData] = useState<PortalData>(() => fallbackData('Memuat data masjid…'));
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('beranda');
  const [dark, setDark] = useState(() => localStorage.getItem('portal-dark') === '1');
  const [largeText, setLargeText] = useState(() => localStorage.getItem('portal-large-text') === '1');
  const [tv, setTv] = useState(isTvRoute);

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

  const waDigits = data.config.profile.whatsappHumas.replace(/[^\d]/g, '');

  return (
    <div className="portal-wrap">
      <div className="mode-bar">
        <div className="mode-brand">
          <span className="bkm-badge">Papan Informasi</span>
          <span>{data.config.profile.name}</span>
        </div>
        <nav className="mode-switch" aria-label="Pindah mode">
          <span className="mode-btn active" aria-current="page">Jamaah</span>
          <a className="mode-btn" href="?tv=1">TV Masjid</a>
          <a className="mode-btn" href="https://admin-baiturrahman.pages.dev" target="_blank" rel="noreferrer">
Pengurus
          </a>
        </nav>
      </div>

      <div className="shell">
        <Hero data={data} go={setTab} />

        <div className={`notice ${data.source === 'firestore' ? 'notice-ok' : ''}`} role="status">
          <Info size={16} aria-hidden="true" />
          <span>{loading ? 'Memuat data masjid…' : data.notice}</span>
        </div>

        <main className="content">
          {tab === 'beranda' && <HomePage data={data} go={setTab} waDigits={waDigits} />}
          {tab === 'kas' && <CashPage data={data} />}
          {tab === 'media' && <MediaPage data={data} />}
          {tab === 'infaq' && <InfaqPage data={data} />}
          {tab === 'profil' && (
            <ProfilePage
              data={data} dark={dark} largeText={largeText}
              onDark={() => setDark((v) => !v)}
              onLargeText={() => setLargeText((v) => !v)}
            />
          )}
        </main>

        <nav className="bottom-nav" aria-label="Navigasi utama">
          {([
            ['beranda', 'Beranda', Home],
            ['kas', 'Kas', Wallet],
            ['media', 'Media', Play],
            ['infaq', 'Infaq', HandHeart],
            ['profil', 'Profil', Users],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key} type="button"
              className={tab === key ? 'nav-item active' : 'nav-item'}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => setTab(key)}
            >
              <Icon size={21} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function Hero({ data, go }: { data: PortalData; go: (tab: Tab) => void }) {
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
      setShowInstallHelp((v) => !v);
    }
  };

  return (
    <header className={`hero ${data.config.profile.photoUrl ? 'hero-has-photo' : 'hero-no-photo'}`}>
      {data.config.profile.photoUrl && (
        <img src={data.config.profile.photoUrl} alt="" className="hero-photo" />
      )}
      <div className="hero-arch" aria-hidden="true" />
      <div className="hero-shade" aria-hidden="true" />
      <div className="hero-inner">
        <div className="hero-top">
          <button type="button" className="hero-brand" onClick={() => go('profil')} aria-label="Buka profil masjid">
            {data.config.profile.logoUrl
              ? <img src={data.config.profile.logoUrl} alt="" className="hero-logo" />
              : <span className="hero-logo-fallback" aria-hidden="true">۞</span>}
            <span className="hero-brand-text">
              <strong>{data.config.profile.name}</strong>
              <small>
                {data.config.profile.city} • {formatHijri(now, data.config.prayer.hijriAdjustmentDays)}
              </small>
            </span>
          </button>
          {!standalone && (
            <button type="button" className="install-btn" onClick={install}>Pasang aplikasi</button>
          )}
        </div>

        {showInstallHelp && (
          <p className="install-help" role="status">
            Di Chrome Android: menu ⋮ → “Instal aplikasi”. Di Safari iPhone: Bagikan → “Tambah ke Layar Utama”.
          </p>
        )}
        {data.config.isExampleData && <span className="badge hero-badge">Data contoh</span>}

        <section className="np-card" aria-label="Shalat berikutnya">
          <div>
            <span className="np-label">Shalat berikutnya</span>
            <strong className="np-name">{nextEffective?.label ?? '—'}</strong>
            <small>{formatGregorian(now, tz)}</small>
          </div>
          <div className="np-right">
            <strong className="np-countdown">
              {nextEffective ? countdownText(nextEffective.date, now) : '--:--'}
            </strong>
            <small>
              {nextEffective ? `Adzan ${formatTime(nextEffective.date, tz)}` : ''}
              {nextEffective?.iqamah ? ` • Iqamah ${formatTime(nextEffective.iqamah, tz)}` : ''}
            </small>
          </div>
        </section>

        <div className="prayer-strip" aria-label="Lima waktu shalat">
          {five.map((t) => (
            <div key={t.key} className={`p-pill ${nextEffective?.key === t.key && next ? 'next' : ''}`}>
              <span>{t.label}</span>
              <strong>{formatTime(t.date, tz)}</strong>
              {nextEffective?.key === t.key && next && <small>berikutnya</small>}
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}

function PosterCarousel({ data }: { data: PortalData }) {
  const banners = data.banners.slice(0, 5);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (banners.length < 2 || paused) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % banners.length),
      Math.max(4, data.config.tv.posterDurationSeconds) * 1000,
    );
    return () => window.clearInterval(id);
  }, [banners.length, data.config.tv.posterDurationSeconds, paused]);

  if (!banners.length) return null;
  const banner = banners[Math.min(index, banners.length - 1)];

  const poster = (
    <>
      {banner.imageUrl
        ? <img src={banner.imageUrl} alt={banner.title} className="poster-img" />
        : (
          <div className="poster-fallback">
            <span className="poster-badge">Pengumuman</span>
            <strong>{banner.title}</strong>
            {banner.subtitle && <span>{banner.subtitle}</span>}
          </div>
        )}
      {banner.imageUrl && (banner.title || banner.subtitle) && (
        <div className="poster-caption">
          <strong>{banner.title}</strong>
          {banner.subtitle && <span>{banner.subtitle}</span>}
        </div>
      )}
    </>
  );

  return (
    <section
      className="poster" aria-label="Poster pengumuman"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => { setPaused(true); touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const startX = touchX.current;
        touchX.current = null;
        setPaused(false);
        if (startX === null || banners.length < 2) return;
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) < 42) return;
        setIndex((i) => (i + (dx < 0 ? 1 : -1) + banners.length) % banners.length);
      }}
    >
      {banner.linkUrl
        ? <a href={banner.linkUrl} target="_blank" rel="noreferrer">{poster}</a>
        : poster}
      {banners.length > 1 && (
        <div className="poster-dots" aria-hidden="true">
          {banners.map((b, i) => (
            <span key={b.id} className={i === index ? 'dot active' : 'dot'} />
          ))}
        </div>
      )}
    </section>
  );
}

function HomePage({ data, go, waDigits }: { data: PortalData; go: (tab: Tab) => void; waDigits: string }) {
  const now = useNow(30000);
  const tz = data.config.location.timezone;
  const nextOfficer = data.fridayOfficers.find((o) => o.date >= now.toISOString().slice(0, 10))
    ?? data.fridayOfficers[0];
  const upcoming = data.events.filter((e) => !e.startsAt || e.startsAt >= now).slice(0, 2);
  const shownEvents = upcoming.length ? upcoming : data.events.slice(0, 2);

  return (
    <>
      <div className="ticker-mini" aria-label="Info masjid">
        <span className="ticker-badge">INFO</span>
        <div className="marquee-wrap">
          <span className="marquee-text">{data.config.tv.runningText}</span>
        </div>
      </div>

      <nav className="quick-grid" aria-label="Pintasan">
        <button type="button" className="quick-btn" onClick={() => go('infaq')}>
          <span>Infaq &amp; sedekah</span><span aria-hidden="true">→</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => go('kas')}>
          <span>Laporan kas</span><span aria-hidden="true">→</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => go('media')}>
          <span>Kajian &amp; media</span><span aria-hidden="true">→</span>
        </button>
        {waDigits ? (
          <a className="quick-btn" href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer">
            <span>Hubungi humas</span><span aria-hidden="true">→</span>
          </a>
        ) : (
          <button type="button" className="quick-btn" onClick={() => go('profil')}>
            <span>Hubungi humas</span><span aria-hidden="true">→</span>
          </button>
        )}
      </nav>

      <PosterCarousel data={data} />

      <section className="card kas-highlight" aria-label="Saldo kas masjid">
        <div className="section-head">
          <span className="kas-label">Saldo Kas Masjid Saat Ini</span>
          <button type="button" className="text-btn gold-link" onClick={() => go('kas')}>Rincian →</button>
        </div>
        <strong className="kas-big">{rupiah.format(data.summary.totalBalance)}</strong>
        <div className="kas-row">
          <div className="kas-box">
            <small>Pemasukan bulan ini</small>
            <strong>{rupiah.format(data.summary.monthIncome)}</strong>
          </div>
          <div className="kas-box">
            <small>Pengeluaran bulan ini</small>
            <strong>{rupiah.format(data.summary.monthExpense)}</strong>
          </div>
        </div>
      </section>

      {nextOfficer && (
        <section className="card board-section" aria-label="Petugas Jumat terdekat">
          <div className="section-head">
            <h2>Petugas Shalat Jumat</h2>
            <span>{formatShortDate(nextOfficer.date)}</span>
          </div>
          <div className="info-rows">
            <div className="info-row"><span>Khatib</span><strong>{nextOfficer.khatib || '—'}</strong></div>
            <div className="info-row"><span>Imam</span><strong>{nextOfficer.imam || '—'}</strong></div>
            <div className="info-row"><span>Muadzin</span><strong>{nextOfficer.muadzin || '—'}</strong></div>
            <div className="info-row"><span>Bilal</span><strong>{nextOfficer.bilal || '—'}</strong></div>
          </div>
        </section>
      )}

      {shownEvents.length > 0 && (
        <section className="card board-section" aria-label="Kajian terdekat">
          <div className="section-head">
            <h2>Kajian Terdekat</h2>
            <button type="button" className="text-btn" onClick={() => go('media')}>Lihat semua</button>
          </div>
          {shownEvents.map((event) => (
            <article key={event.id} className="event-item">
              <div className="event-date" aria-hidden="true">
                <strong>{eventDateParts(event.startsAt, tz).day}</strong>
                <span>{eventDateParts(event.startsAt, tz).month}</span>
              </div>
              <div className="event-body">
              {event.category && <span className="event-tag">{event.category}</span>}
              <h3 className="event-title">{event.title}</h3>
              <p className="muted">
                {event.speaker && <>{event.speaker} • </>}
                {formatEventDate(event.startsAt, tz)}
                {event.location && <> • {event.location}</>}
              </p>
              </div>
            </article>
          ))}
        </section>
      )}
    </>
  );
}

function CashPage({ data }: { data: PortalData }) {
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [fundFilter, setFundFilter] = useState<'all' | FundId>('all');
  const maxBalance = Math.max(1, ...data.config.finance.funds.map((f) => Math.abs(data.summary.balances[f.id] ?? 0)));
  const monthMax = Math.max(1, data.summary.monthIncome, data.summary.monthExpense);
  const shown = data.transactions.filter((t) =>
    (filter === 'all' || t.type === filter) && (fundFilter === 'all' || t.fundId === fundFilter));

  return (
    <>
      <h1 className="page-title">Kas Masjid</h1>
      {data.config.isExampleData && (
        <p className="inline-note">Angka di halaman ini masih data contoh untuk uji tampilan.</p>
      )}

      <section className="card kas-highlight" aria-label="Total saldo">
        <span className="kas-label">Total Saldo Terverifikasi</span>
        <strong className="kas-big">{rupiah.format(data.summary.totalBalance)}</strong>
        <div className="kas-row">
          <div className="kas-box">
            <small>Total masuk bulan ini</small>
            <strong>{rupiah.format(data.summary.monthIncome)}</strong>
          </div>
          <div className="kas-box">
            <small>Total keluar bulan ini</small>
            <strong>{rupiah.format(data.summary.monthExpense)}</strong>
          </div>
        </div>
      </section>

      <details className="door">
        <summary>
          <span>
            Lihat Grafik & Pos Dana
            <small>Komposisi saldo per pos dan arus bulan ini</small>
          </span>
          <ChevronDown size={20} aria-hidden="true" />
        </summary>
        <div className="door-body">
          <div className="fund-grid">
            {data.config.finance.funds.map((fund) => (
              <article key={fund.id} className="pos-mini">
                <span>{fund.name}</span>
                <strong>{rupiah.format(data.summary.balances[fund.id] ?? 0)}</strong>
              </article>
            ))}
          </div>
          <div className="bar-chart" aria-label="Grafik saldo per pos dana">
            {data.config.finance.funds.map((fund) => (
              <div key={fund.id} className="bar-row">
                <span>{fund.name}</span>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${Math.max(2, (Math.abs(data.summary.balances[fund.id] ?? 0) / maxBalance) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="bar-chart" aria-label="Grafik masuk dan keluar bulan ini">
            <div className="bar-row">
              <span>Masuk</span>
              <div className="bar-track">
                <div className="bar-fill income-fill" style={{ width: `${(data.summary.monthIncome / monthMax) * 100}%` }} />
              </div>
            </div>
            <div className="bar-row">
              <span>Keluar</span>
              <div className="bar-track">
                <div className="bar-fill expense-fill" style={{ width: `${(data.summary.monthExpense / monthMax) * 100}%` }} />
              </div>
            </div>
          </div>
        </div>
      </details>

      <section className="card board-section" aria-label="Transaksi publik terakhir">
        <h2>Riwayat Transaksi</h2>
        <div className="chips" role="group" aria-label="Filter jenis transaksi">
          {([['all', 'Semua'], ['income', 'Masuk'], ['expense', 'Keluar']] as const).map(([key, label]) => (
            <button
              key={key} type="button"
              className={filter === key ? 'chip active' : 'chip'}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
          <select
            className="fund-select" value={fundFilter} aria-label="Filter pos dana"
            onChange={(e) => setFundFilter(e.target.value as 'all' | FundId)}
          >
            <option value="all">Semua pos</option>
            {data.config.finance.funds.map((fund) => (
              <option key={fund.id} value={fund.id}>{fund.name}</option>
            ))}
          </select>
        </div>
        {shown.length === 0 && <p className="muted">Belum ada transaksi publik pada filter ini.</p>}
        <ul className="trx-list">
          {shown.map((trx) => (
            <li key={trx.id}>
              <span className={`tx-dot ${trx.type === 'income' ? 'in' : 'out'}`} aria-hidden="true">
                {trx.type === 'income' ? '↓' : '↑'}
              </span>
              <div className="tx-main">
                <strong>{trx.description || trx.category || 'Transaksi'}</strong>
                <span>
                  {formatShortDate(trx.date)} • {fundName(data, trx.fundId)}
                  {trx.category ? ` • ${trx.category}` : ''}
                  {trx.status === 'void' ? ' • Dibatalkan' : ''}
                </span>
              </div>
              <b className={trx.type === 'income' ? 'income' : 'expense'}>
                {trx.type === 'income' ? '+' : '−'}{rupiah.format(trx.amount)}
              </b>
            </li>
          ))}
        </ul>
        <p className="muted small">
          Halaman ini hanya menampilkan data publik yang aman. Nama donatur, bukti transfer,
          dan penerima bantuan tidak ditampilkan.
        </p>
      </section>
    </>
  );
}

function MediaPage({ data }: { data: PortalData }) {
  const tz = data.config.location.timezone;
  const videoEnabled = Boolean(data.config.features.youtube);
  const hadithEnabled = Boolean(data.config.features.dailyHadith);
  return (
    <>
      <h1 className="page-title">Media</h1>

      <PosterCarousel data={data} />

      <section className="card board-section" aria-label="Daftar kajian dan agenda">
        <div className="section-head">
          <h2><CalendarDays size={19} aria-hidden="true" /> Jadwal Kajian & Agenda</h2>
        </div>
        {data.events.length === 0 && <p className="muted">Belum ada jadwal kajian.</p>}
        {data.events.map((event) => (
          <article key={event.id} className="event-item">
            <div className="event-date" aria-hidden="true">
              <strong>{eventDateParts(event.startsAt, tz).day}</strong>
              <span>{eventDateParts(event.startsAt, tz).month}</span>
            </div>
            <div className="event-body">
            {event.category && <span className="event-tag">{event.category}</span>}
            <h3 className="event-title">{event.title}</h3>
            <p className="muted">
              {formatEventDate(event.startsAt, tz)}
              {event.speaker ? ` • ${event.speaker}` : ''}
              {event.location ? ` • ${event.location}` : ''}
              {event.recurrence === 'weekly' ? ' • Setiap pekan' : ''}
              {event.recurrence === 'monthly' ? ' • Setiap bulan' : ''}
            </p>
            {event.description && <p>{event.description}</p>}
            </div>
          </article>
        ))}
      </section>

      <details className="door">
        <summary>
          <span>
            Petugas Shalat Jumat
            <small>Jadwal khatib, imam, muadzin, dan bilal</small>
          </span>
          <ChevronDown size={20} aria-hidden="true" />
        </summary>
        <div className="door-body">
          {data.fridayOfficers.length === 0 && <p className="muted">Belum ada data petugas Jumat.</p>}
          {data.fridayOfficers.map((officer) => (
            <article key={officer.id} className="officer-block">
              <h3>{formatShortDate(officer.date)}</h3>
              <div className="info-rows">
                <div className="info-row"><span>Khatib</span><strong>{officer.khatib || '—'}</strong></div>
                <div className="info-row"><span>Imam</span><strong>{officer.imam || '—'}</strong></div>
                <div className="info-row"><span>Muadzin</span><strong>{officer.muadzin || '—'}</strong></div>
                <div className="info-row"><span>Bilal</span><strong>{officer.bilal || '—'}</strong></div>
              </div>
              {officer.notes && <p className="muted">{officer.notes}</p>}
            </article>
          ))}
        </div>
      </details>

      <section className="card media-placeholder" aria-label="Video dan renungan">
        <div>
          <h2>Video & Renungan</h2>
          <p className="muted">
            {videoEnabled || hadithEnabled
              ? 'Fitur sudah diaktifkan, tetapi kontennya belum diisi melalui aplikasi admin.'
              : 'Belum diaktifkan admin. Nanti video kajian dan renungan harian tampil di sini.'}
          </p>
        </div>
      </section>
    </>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [value]);
  return (
    <button type="button" className="secondary-btn" onClick={copy} aria-label={label}>
      <Copy size={17} aria-hidden="true" /> {copied ? 'Tersalin' : 'Salin'}
    </button>
  );
}

function InfaqPage({ data }: { data: PortalData }) {
  const { finance } = data.config;
  const hasQris = Boolean(finance.qrisImageUrl);
  const hasBank = finance.bankAccounts.length > 0;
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

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(form.amount.replace(/[^\d]/g, ''));
    if (!form.donorName.trim()) {
      setStatus({ kind: 'error', message: 'Nama pengirim wajib diisi. Boleh tulis “Hamba Allah”.' });
      return;
    }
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
        donorName: form.donorName,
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
      setForm((f) => ({ ...f, amount: '', proofUrl: '', note: '' }));
    } catch {
      setStatus({
        kind: 'error',
        message: 'Konfirmasi belum dapat dikirim. Kemungkinan Rules Firestore belum aktif atau sedang offline. Coba lagi nanti atau hubungi humas.',
      });
    }
  };

  return (
    <>
      <h1 className="page-title">Infaq</h1>

      <section className="card board-section infaq-board" aria-label="Tujuan infaq resmi">
        <h2>Tujuan resmi</h2>
        {!hasQris && !hasBank && (
          <p className="inline-note">
            QRIS dan rekening resmi <strong>belum diatur</strong>
            {data.config.isExampleData ? ' pada data contoh ini' : ''}.
            Jangan transfer ke tujuan lain yang mengatasnamakan masjid sebelum admin mengisi tujuan resmi di sini.
          </p>
        )}
        {hasQris && (
          <div className="qris-box">
            <img src={finance.qrisImageUrl} alt="QRIS resmi masjid" />
            {finance.qrisMerchantName && <strong>{finance.qrisMerchantName}</strong>}
            <span className="muted">Pindai dengan aplikasi pembayaran Anda, lalu isi konfirmasi di bawah. Periksa nama merchant resmi sebelum membayar.</span>
            <a className="secondary-btn" href={finance.qrisImageUrl} download target="_blank" rel="noreferrer">
              <Download size={17} aria-hidden="true" /> Unduh QRIS
            </a>
          </div>
        )}
        {finance.bankAccounts.map((account) => (
          <div key={account.id} className="bank-row">
            <div>
              <strong>{account.bank}</strong>
              <span>{account.accountNumber}</span>
              <span>a.n. {account.accountName}</span>
            </div>
            <CopyButton value={account.accountNumber} label={`Salin nomor rekening ${account.bank}`} />
          </div>
        ))}
      </section>

      <details className="door">
        <summary>
          <span>
            Sudah Transfer? Konfirmasi Infaq
            <small>Kirim catatan agar diperiksa bendahara</small>
          </span>
          <ChevronDown size={20} aria-hidden="true" />
        </summary>
        <section className="door-body" aria-label="Form konfirmasi infaq">
        <h2>Konfirmasi infaq</h2>
        <p className="muted">
          Isi setelah transfer. Konfirmasi masuk antrean pemeriksaan bendahara dan belum langsung
          tercatat sebagai kas.
        </p>
        <form className="form" onSubmit={submit}>
          <label>
            Nama pengirim
            <input
              value={form.donorName} autoComplete="name" placeholder="Nama atau Hamba Allah"
              onChange={(e) => setForm({ ...form, donorName: e.target.value })} required
            />
          </label>
          <label>
            Nominal (Rp)
            <input
              value={form.amount} inputMode="numeric" placeholder="50000"
              onChange={(e) => setForm({ ...form, amount: e.target.value })} required
            />
          </label>
          <div className="form-row">
            <label>
              Pos dana
              <select
                value={form.fundId}
                onChange={(e) => setForm({ ...form, fundId: e.target.value as FundId })}
              >
                {finance.funds.map((fund) => (
                  <option key={fund.id} value={fund.id}>{fund.name}</option>
                ))}
              </select>
            </label>
            <label>
              Cara bayar
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value as typeof form.method })}
              >
                <option value="transfer">Transfer</option>
                <option value="qris">QRIS</option>
                <option value="cash">Tunai</option>
                <option value="other">Lainnya</option>
              </select>
            </label>
          </div>
          <label>
            Tanggal transfer
            <input
              type="date" value={form.transferDate}
              onChange={(e) => setForm({ ...form, transferDate: e.target.value })} required
            />
          </label>
          <label>
            Link bukti transfer (opsional)
            <input
              value={form.proofUrl} inputMode="url" placeholder="https://…"
              onChange={(e) => setForm({ ...form, proofUrl: e.target.value })}
            />
            <small>
              Upload gambar bukti belum tersedia. Bila punya link bukti, tempel di sini;
              bila tidak, bendahara memeriksa dari mutasi/rekening.
            </small>
          </label>
          <label>
            Catatan (opsional)
            <textarea
              value={form.note} rows={3} placeholder="Mis. infaq untuk pembangunan"
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </label>
          <button type="submit" className="primary-btn" disabled={status.kind === 'sending'}>
            {status.kind === 'sending' ? 'Mengirim…' : 'Kirim konfirmasi'}
          </button>
          {status.message && (
            <p className={status.kind === 'error' ? 'form-status error' : 'form-status ok'} role="status">
              {status.message}
            </p>
          )}
        </form>
      </section>
      </details>
    </>
  );
}

function ProfilePage({
  data, dark, largeText, onDark, onLargeText,
}: {
  data: PortalData; dark: boolean; largeText: boolean;
  onDark: () => void; onLargeText: () => void;
}) {
  const { profile } = data.config;
  const waDigits = profile.whatsappHumas.replace(/[^\d]/g, '');
  const mapsHref = profile.mapsUrl
    || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${profile.name} ${profile.address}`)}`;

  return (
    <>
      <h1 className="page-title">Profil Masjid</h1>
      <section className="card board-section profile-head">
        {profile.photoUrl && <img src={profile.photoUrl} alt="" className="profile-photo" />}
        <h2>{profile.name}</h2>
        <p>{profile.tagline}</p>
        <p className="muted">
          <MapPin size={17} aria-hidden="true" /> {profile.address}, {profile.city}, {profile.province}
        </p>
        <div className="action-row">
          <a className="secondary-btn" href={mapsHref} target="_blank" rel="noreferrer">
            <MapPin size={17} aria-hidden="true" /> Buka Maps
          </a>
          {waDigits
            ? (
              <a
                className="primary-btn wa-btn"
                href={`https://wa.me/${waDigits}`}
                target="_blank" rel="noreferrer"
              >
                <MessageCircle size={17} aria-hidden="true" /> WA Humas
              </a>
            )
            : <span className="muted">WhatsApp humas belum diatur admin.</span>}
        </div>
      </section>

      <div className="menu-group">
        <details className="menu-door">
          <summary>
            <span>Alamat & Google Maps<small>{profile.address}</small></span>
            <ChevronDown size={19} aria-hidden="true" />
          </summary>
          <div className="menu-body">
            <p>{profile.address}, {profile.city}, {profile.province}</p>
            <a className="secondary-btn" href={mapsHref} target="_blank" rel="noreferrer">
              <MapPin size={17} aria-hidden="true" /> Buka Google Maps
            </a>
          </div>
        </details>

        <details className="menu-door">
          <summary>
            <span>Sejarah Masjid<small>Perjalanan dan cerita masjid</small></span>
            <ChevronDown size={19} aria-hidden="true" />
          </summary>
          <div className="menu-body">
            <p>{profile.history || 'Sejarah masjid akan diisi melalui aplikasi admin.'}</p>
          </div>
        </details>

        <details className="menu-door">
          <summary>
            <span>Struktur Pengurus DKM<small>Nama dan jabatan pengurus</small></span>
            <ChevronDown size={19} aria-hidden="true" />
          </summary>
          <div className="menu-body">
            {data.config.boardMembers.length === 0 && <p className="muted">Belum ada data pengurus.</p>}
            <ul className="board-list">
              {data.config.boardMembers.map((member) => (
                <li key={member.id}>
                  <strong>{member.name}</strong>
                  <span>{member.role}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>

        <details className="menu-door">
          <summary>
            <span>Fasilitas Ramah Jamaah<small>Ruang shalat, wudhu, parkir, dan lainnya</small></span>
            <ChevronDown size={19} aria-hidden="true" />
          </summary>
          <div className="menu-body">
            {data.config.facilities.length === 0 && <p className="muted">Belum ada data fasilitas.</p>}
            <ul className="facility-list">
              {data.config.facilities.map((facility) => <li key={facility}>{facility}</li>)}
            </ul>
          </div>
        </details>
      </div>

      <div className="menu-group" aria-label="Pengaturan tampilan">
        <button type="button" className="menu-item" aria-pressed={largeText} onClick={onLargeText}>
          <span className="menu-item-label">
            <Type size={19} aria-hidden="true" />
            <span>Ukuran Huruf Ramah Lansia (A+)<small>Huruf lebih besar dan mudah dibaca</small></span>
          </span>
          <span className={largeText ? 'toggle on' : 'toggle'} aria-hidden="true" />
        </button>
        <button type="button" className="menu-item" aria-pressed={dark} onClick={onDark}>
          <span className="menu-item-label">
            {dark ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
            <span>Mode Gelap<small>Nyaman untuk malam dan Subuh</small></span>
          </span>
          <span className={dark ? 'toggle on' : 'toggle'} aria-hidden="true" />
        </button>
        <a className="menu-item" href="?tv=1">
          <span className="menu-item-label">
            <Monitor size={19} aria-hidden="true" />
            <span>Mode TV Masjid<small>Tampilan layar besar di masjid</small></span>
          </span>
          <ChevronRight size={19} aria-hidden="true" />
        </a>
      </div>

      <p className="muted small center">
        Data terakhir dimuat {formatClock(data.loadedAt, data.config.location.timezone)} WITA
        {data.source === 'fallback' ? ' • mode data contoh/offline' : ' • terhubung database'}
      </p>
    </>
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
      <div className="tv-arch" aria-hidden="true" />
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
              {banners.map((b, i) => (
                <span key={b.id} className="tv-pbar">
                  {i < bannerIndex && <span className="tv-pbar-fill done" />}
                  {i === bannerIndex && (
                    <span
                      key={`${bannerIndex}-${b.id}`}
                      className="tv-pbar-fill running"
                      style={{ animationDuration: `${slideSeconds}s` }}
                    />
                  )}
                </span>
              ))}
            </div>
          )}
          {banner?.imageUrl
            ? <img src={banner.imageUrl} alt={banner.title} className="tv-slide-img" />
            : (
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
            <strong className="tv-countdown">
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
              <strong>{rupiah.format(data.summary.totalBalance)}</strong>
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
        {five.map((t) => (
          <div
            key={t.key}
            className={`tv-time ${nextEffective?.key === t.key && next ? 'next' : ''}`}
          >
            <span>{t.label}</span>
            <strong>{formatTime(t.date, tz)}</strong>
          </div>
        ))}
      </div>

      <footer className="tv-ticker" aria-label="Running text">
        <span className="ticker-badge">INFO</span>
        <div className="tv-ticker-wrap">
          <div className="tv-ticker-track">
            <span>{data.config.tv.runningText}</span>
            <span aria-hidden="true">{data.config.tv.runningText}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
