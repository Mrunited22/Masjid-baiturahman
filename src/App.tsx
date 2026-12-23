import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Copy, HandHeart, Home, Info,
  MapPin, MessageCircle, Moon, Monitor, Sun, Type, Wallet,
} from 'lucide-react';

import { fallbackData } from './fallback';
import {
  countdownText, currentPrayerPhase, formatClock, formatGregorian,
  formatHijri, formatTime, nextPrayer, prayerTimesFor, type PrayerTime,
} from './prayer';
import type { FundId, PortalData } from './types';

type Tab = 'beranda' | 'kas' | 'jadwal' | 'infaq' | 'profil';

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

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          {data.config.profile.logoUrl
            ? <img src={data.config.profile.logoUrl} alt="" className="brand-logo" />
            : <span className="brand-mark" aria-hidden="true">۞</span>}
          <div>
            <strong>{data.config.profile.name}</strong>
            <span>{data.config.profile.city}</span>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button" className="icon-btn" aria-pressed={largeText}
            aria-label={largeText ? 'Matikan huruf besar' : 'Nyalakan huruf besar'}
            title="Huruf besar" onClick={() => setLargeText((v) => !v)}
          >
            <Type size={20} />
          </button>
          <button
            type="button" className="icon-btn" aria-pressed={dark}
            aria-label={dark ? 'Mode terang' : 'Mode gelap'}
            title={dark ? 'Mode terang' : 'Mode gelap'} onClick={() => setDark((v) => !v)}
          >
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <a className="icon-btn" href="#/tv" aria-label="Buka mode TV" title="Mode TV">
            <Monitor size={20} />
          </a>
        </div>
      </header>

      <div className={`notice ${data.source === 'firestore' ? 'notice-ok' : ''}`} role="status">
        <Info size={16} aria-hidden="true" />
        <span>{loading ? 'Memuat data masjid…' : data.notice}</span>
      </div>

      <main className="content">
        {tab === 'beranda' && <HomePage data={data} go={setTab} />}
        {tab === 'kas' && <CashPage data={data} />}
        {tab === 'jadwal' && <SchedulePage data={data} />}
        {tab === 'infaq' && <InfaqPage data={data} />}
        {tab === 'profil' && <ProfilePage data={data} />}
      </main>

      <nav className="bottom-nav" aria-label="Navigasi utama">
        {([
          ['beranda', 'Beranda', Home],
          ['kas', 'Kas', Wallet],
          ['jadwal', 'Jadwal', CalendarDays],
          ['infaq', 'Infaq', HandHeart],
          ['profil', 'Profil', MapPin],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key} type="button"
            className={tab === key ? 'nav-item active' : 'nav-item'}
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => setTab(key)}
          >
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function PrayerStrip({ data, compact = false }: { data: PortalData; compact?: boolean }) {
  const now = useNow();
  const tz = data.config.location.timezone;
  const times = useMemo(() => prayerTimesFor(data.config, now), [data.config, now]);
  const next = nextPrayer(times, now);
  const tomorrow = useMemo(
    () => prayerTimesFor(data.config, new Date(now.getTime() + 86400000)),
    [data.config, now],
  );
  const nextEffective = next ?? tomorrow.find((t) => t.key === 'fajr') ?? null;

  return (
    <section className="card prayer-card" aria-label="Jadwal shalat">
      <div className="prayer-head">
        <div>
          <span className="eyebrow">Shalat berikutnya</span>
          <h2>{nextEffective ? nextEffective.label : '—'}</h2>
          <p>
            {nextEffective ? formatTime(nextEffective.date, tz) : ''}
            {nextEffective?.iqamah ? ` • Iqamah ${formatTime(nextEffective.iqamah, tz)}` : ''}
          </p>
        </div>
        <div className="countdown" aria-label="Hitung mundur shalat berikutnya">
          {nextEffective ? countdownText(nextEffective.date, now) : '--:--'}
        </div>
      </div>
      <div className={compact ? 'prayer-grid compact' : 'prayer-grid'}>
        {times.map((t) => (
          <div
            key={t.key}
            className={`prayer-item ${nextEffective?.key === t.key && next ? 'next' : ''} ${t.isPrayer ? '' : 'muted-item'}`}
          >
            <span>{t.label}</span>
            <strong>{formatTime(t.date, tz)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function PosterCarousel({ data }: { data: PortalData }) {
  const banners = data.banners.slice(0, 5);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length < 2) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % banners.length),
      Math.max(4, data.config.tv.posterDurationSeconds) * 1000,
    );
    return () => window.clearInterval(id);
  }, [banners.length, data.config.tv.posterDurationSeconds]);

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
    <section className="poster" aria-label="Poster pengumuman">
      {banner.linkUrl
        ? <a href={banner.linkUrl} target="_blank" rel="noreferrer">{poster}</a>
        : poster}
      {banners.length > 1 && (
        <>
          <button
            type="button" className="poster-arrow left" aria-label="Poster sebelumnya"
            onClick={() => setIndex((index - 1 + banners.length) % banners.length)}
          >
            <ChevronLeft size={22} />
          </button>
          <button
            type="button" className="poster-arrow right" aria-label="Poster berikutnya"
            onClick={() => setIndex((index + 1) % banners.length)}
          >
            <ChevronRight size={22} />
          </button>
          <div className="poster-dots" aria-hidden="true">
            {banners.map((b, i) => (
              <span key={b.id} className={i === index ? 'dot active' : 'dot'} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function HomePage({ data, go }: { data: PortalData; go: (tab: Tab) => void }) {
  const now = useNow(30000);
  const tz = data.config.location.timezone;
  const nextOfficer = data.fridayOfficers.find((o) => o.date >= now.toISOString().slice(0, 10))
    ?? data.fridayOfficers[0];
  const nextEvent = data.events.find((e) => !e.startsAt || e.startsAt >= now) ?? data.events[0];

  return (
    <>
      <section className="hero">
        {data.config.profile.photoUrl && (
          <img src={data.config.profile.photoUrl} alt="" className="hero-photo" />
        )}
        <div className="hero-inner">
          {data.config.isExampleData && <span className="badge">Data contoh</span>}
          <h1>{data.config.profile.name}</h1>
          <p>{data.config.profile.tagline}</p>
          <div className="hero-dates">
            <span>{formatGregorian(now, tz)}</span>
            <span>{formatHijri(now, data.config.prayer.hijriAdjustmentDays)}</span>
          </div>
        </div>
      </section>

      <PrayerStrip data={data} />
      <PosterCarousel data={data} />

      <button type="button" className="cash-strip" onClick={() => go('kas')}>
        <span>
          <Wallet size={20} aria-hidden="true" />
          Saldo kas masjid
        </span>
        <strong>{rupiah.format(data.summary.totalBalance)}</strong>
        <ChevronRight size={20} aria-hidden="true" />
      </button>

      {nextOfficer && (
        <section className="card" aria-label="Petugas Jumat terdekat">
          <div className="section-head">
            <h2>Petugas Jumat</h2>
            <span>{formatShortDate(nextOfficer.date)}</span>
          </div>
          <dl className="officer-grid">
            <div><dt>Khatib</dt><dd>{nextOfficer.khatib || '—'}</dd></div>
            <div><dt>Imam</dt><dd>{nextOfficer.imam || '—'}</dd></div>
            <div><dt>Muadzin</dt><dd>{nextOfficer.muadzin || '—'}</dd></div>
            <div><dt>Bilal</dt><dd>{nextOfficer.bilal || '—'}</dd></div>
          </dl>
        </section>
      )}

      {nextEvent && (
        <section className="card" aria-label="Kajian terdekat">
          <div className="section-head">
            <h2>Kajian terdekat</h2>
            <button type="button" className="text-btn" onClick={() => go('jadwal')}>Semua jadwal</button>
          </div>
          <h3 className="event-title">{nextEvent.title}</h3>
          <p className="muted">
            {nextEvent.speaker && <>{nextEvent.speaker} • </>}
            {formatEventDate(nextEvent.startsAt, tz)}
            {nextEvent.location && <> • {nextEvent.location}</>}
          </p>
          {nextEvent.description && <p>{nextEvent.description}</p>}
        </section>
      )}
    </>
  );
}

function CashPage({ data }: { data: PortalData }) {
  return (
    <>
      <h1 className="page-title">Kas Masjid</h1>
      {data.config.isExampleData && (
        <p className="inline-note">Angka di halaman ini masih data contoh untuk uji tampilan.</p>
      )}
      <section className="card total-card" aria-label="Total saldo">
        <span>Total saldo</span>
        <strong>{rupiah.format(data.summary.totalBalance)}</strong>
        <div className="month-row">
          <span>Pemasukan bulan ini<br /><b className="income">{rupiah.format(data.summary.monthIncome)}</b></span>
          <span>Pengeluaran bulan ini<br /><b className="expense">{rupiah.format(data.summary.monthExpense)}</b></span>
        </div>
      </section>

      <section className="fund-grid" aria-label="Saldo per pos dana">
        {data.config.finance.funds.map((fund) => (
          <article key={fund.id} className="card fund-card">
            <span>{fund.name}</span>
            <strong>{rupiah.format(data.summary.balances[fund.id] ?? 0)}</strong>
          </article>
        ))}
      </section>

      <section className="card" aria-label="Transaksi publik terakhir">
        <h2>Transaksi terakhir</h2>
        {data.transactions.length === 0 && <p className="muted">Belum ada transaksi publik.</p>}
        <ul className="trx-list">
          {data.transactions.map((trx) => (
            <li key={trx.id}>
              <div>
                <strong>{trx.description || trx.category || 'Transaksi'}</strong>
                <span>
                  {formatShortDate(trx.date)} • {fundName(data, trx.fundId)}
                  {trx.category ? ` • ${trx.category}` : ''}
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

function SchedulePage({ data }: { data: PortalData }) {
  const tz = data.config.location.timezone;
  return (
    <>
      <h1 className="page-title">Jadwal</h1>
      <PrayerStrip data={data} compact />

      <section className="card" aria-label="Daftar kajian dan agenda">
        <h2>Kajian & agenda</h2>
        {data.events.length === 0 && <p className="muted">Belum ada jadwal kajian.</p>}
        <ul className="event-list">
          {data.events.map((event) => (
            <li key={event.id}>
              <strong>{event.title}</strong>
              <span>
                {formatEventDate(event.startsAt, tz)}
                {event.speaker ? ` • ${event.speaker}` : ''}
                {event.location ? ` • ${event.location}` : ''}
                {event.recurrence === 'weekly' ? ' • Setiap pekan' : ''}
                {event.recurrence === 'monthly' ? ' • Setiap bulan' : ''}
              </span>
              {event.description && <p>{event.description}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-label="Petugas Jumat">
        <h2>Petugas Jumat</h2>
        {data.fridayOfficers.length === 0 && <p className="muted">Belum ada data petugas Jumat.</p>}
        {data.fridayOfficers.map((officer) => (
          <article key={officer.id} className="officer-block">
            <h3>{formatShortDate(officer.date)}</h3>
            <dl className="officer-grid">
              <div><dt>Khatib</dt><dd>{officer.khatib || '—'}</dd></div>
              <div><dt>Imam</dt><dd>{officer.imam || '—'}</dd></div>
              <div><dt>Muadzin</dt><dd>{officer.muadzin || '—'}</dd></div>
              <div><dt>Bilal</dt><dd>{officer.bilal || '—'}</dd></div>
            </dl>
            {officer.notes && <p className="muted">{officer.notes}</p>}
          </article>
        ))}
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

      <section className="card" aria-label="Tujuan infaq resmi">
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
            <span className="muted">Pindai dengan aplikasi pembayaran Anda, lalu isi konfirmasi di bawah.</span>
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

      <section className="card" aria-label="Form konfirmasi infaq">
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
    </>
  );
}

function ProfilePage({ data }: { data: PortalData }) {
  const { profile } = data.config;
  const waDigits = profile.whatsappHumas.replace(/[^\d]/g, '');
  const mapsHref = profile.mapsUrl
    || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${profile.name} ${profile.address}`)}`;

  return (
    <>
      <h1 className="page-title">Profil Masjid</h1>
      <section className="card">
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
                className="secondary-btn"
                href={`https://wa.me/${waDigits}`}
                target="_blank" rel="noreferrer"
              >
                <MessageCircle size={17} aria-hidden="true" /> WA Humas
              </a>
            )
            : <span className="muted">WhatsApp humas belum diatur admin.</span>}
        </div>
      </section>

      <section className="card" aria-label="Sejarah masjid">
        <h2>Sejarah</h2>
        <p>{profile.history || 'Sejarah masjid akan diisi melalui aplikasi admin.'}</p>
      </section>

      <section className="card" aria-label="Struktur DKM">
        <h2>Struktur DKM</h2>
        {data.config.boardMembers.length === 0 && <p className="muted">Belum ada data pengurus.</p>}
        <ul className="board-list">
          {data.config.boardMembers.map((member) => (
            <li key={member.id}>
              <strong>{member.name}</strong>
              <span>{member.role}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-label="Fasilitas">
        <h2>Fasilitas</h2>
        {data.config.facilities.length === 0 && <p className="muted">Belum ada data fasilitas.</p>}
        <ul className="facility-list">
          {data.config.facilities.map((facility) => <li key={facility}>{facility}</li>)}
        </ul>
      </section>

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

  const banner = banners.length ? banners[Math.min(bannerIndex, banners.length - 1)] : null;

  return (
    <div className="tv" style={shiftStyle}>
      <header className="tv-head">
        <div>
          <h1>{data.config.profile.name}</h1>
          <span>
            {formatGregorian(now, tz)} • {formatHijri(now, data.config.prayer.hijriAdjustmentDays)}
            {data.config.isExampleData ? ' • Data contoh' : ''}
          </span>
        </div>
        <div className="tv-clock" aria-label="Jam sekarang">{formatClock(now, tz, true)}</div>
      </header>

      <div className="tv-main">
        <section className="tv-panel tv-schedule" aria-label="Jadwal shalat TV">
          <div className="tv-next">
            <span>
              {phase.phase === 'iqamah' && phase.prayer
                ? `Iqamah ${phase.prayer.label} dalam`
                : `Menuju ${nextEffective?.label ?? 'shalat berikutnya'}`}
            </span>
            <strong>
              {phase.phase === 'iqamah' && phase.prayer?.iqamah
                ? countdownText(phase.prayer.iqamah, now)
                : nextEffective ? countdownText(nextEffective.date, now) : '--:--'}
            </strong>
            {nextEffective && phase.phase !== 'iqamah' && (
              <span>
                Adzan {formatTime(nextEffective.date, tz)}
                {nextEffective.iqamah ? ` • Iqamah ${formatTime(nextEffective.iqamah, tz)}` : ''}
              </span>
            )}
          </div>
          <div className="tv-times">
            {times.map((t) => (
              <div
                key={t.key}
                className={`tv-time ${nextEffective?.key === t.key && next ? 'next' : ''} ${t.isPrayer ? '' : 'muted-item'}`}
              >
                <span>{t.label}</span>
                <strong>{formatTime(t.date, tz)}</strong>
              </div>
            ))}
          </div>
          {data.config.tv.showCashBalance && (
            <div className="tv-cash">
              <span>Saldo kas masjid</span>
              <strong>{rupiah.format(data.summary.totalBalance)}</strong>
            </div>
          )}
        </section>

        <section className="tv-panel tv-poster" aria-label="Poster TV">
          {banner?.imageUrl
            ? <img src={banner.imageUrl} alt={banner.title} />
            : (
              <div className="tv-poster-fallback">
                <span>Pengumuman</span>
                <strong>{banner?.title ?? 'Selamat datang di masjid'}</strong>
                <span>{banner?.subtitle ?? data.config.profile.tagline}</span>
              </div>
            )}
          {data.config.tv.showQrPortal && (
            <div className="tv-qr">
              {qrUrl
                ? <img src={qrUrl} alt="QR menuju portal jamaah" />
                : <div className="tv-qr-box">{window.location.origin}</div>}
              <span>Pindai untuk portal jamaah</span>
            </div>
          )}
        </section>
      </div>

      <footer className="tv-ticker" aria-label="Running text">
        <div className="tv-ticker-track">
          <span>{data.config.tv.runningText}</span>
          <span aria-hidden="true">{data.config.tv.runningText}</span>
        </div>
      </footer>
    </div>
  );
}
