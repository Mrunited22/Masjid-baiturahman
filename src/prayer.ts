import type { MosqueConfig } from './types';

export interface PrayerTime {
  key: string;
  label: string;
  date: Date;
  iqamah: Date | null;
  isPrayer: boolean;
}

const DEG = Math.PI / 180;

function fixAngle(a: number): number {
  return ((a % 360) + 360) % 360;
}

function fixHour(a: number): number {
  return ((a % 24) + 24) % 24;
}

function julian(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

export function timezoneOffsetHours(timeZone: string, at = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
    return (asUTC - at.getTime()) / 3600000;
  } catch {
    return 8;
  }
}

export function zonedDateParts(timeZone: string, at = new Date()): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return { year: get('year'), month: get('month'), day: get('day') };
  } catch {
    return { year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate() };
  }
}

/**
 * Perhitungan lokal metode Kemenag:
 * Fajr 20°, Isha 18°, Ashar Syafi'i (faktor bayangan 1), Maghrib matahari terbenam.
 */
export function prayerTimesFor(config: MosqueConfig, at = new Date()): PrayerTime[] {
  const { latitude, longitude, timezone } = config.location;
  const tz = timezoneOffsetHours(timezone, at);
  const { year, month, day } = zonedDateParts(timezone, at);

  const d = julian(year, month, day) - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * Math.sin(g * DEG) + 0.02 * Math.sin(2 * g * DEG));
  const e = 23.439 - 0.00000036 * d;
  let ra = Math.atan2(Math.cos(e * DEG) * Math.sin(l * DEG), Math.cos(l * DEG)) / DEG / 15;
  ra = fixHour(ra);
  const decl = Math.asin(Math.sin(e * DEG) * Math.sin(l * DEG)) / DEG;
  const eqt = q / 15 - ra;

  const midDay = fixHour(12 - eqt);
  const adjust = tz - longitude / 15;

  const hourAngle = (altitudeDeg: number): number => {
    const cosH =
      (Math.sin(altitudeDeg * DEG) - Math.sin(decl * DEG) * Math.sin(latitude * DEG)) /
      (Math.cos(decl * DEG) * Math.cos(latitude * DEG));
    const clamped = Math.min(1, Math.max(-1, cosH));
    return Math.acos(clamped) / DEG / 15;
  };

  const asrAltitude = Math.atan(1 / (1 + Math.tan(Math.abs(latitude - decl) * DEG))) / DEG;

  const raw: Record<string, number> = {
    fajr: midDay - hourAngle(-20),
    sunrise: midDay - hourAngle(-0.833),
    dhuhr: midDay,
    asr: midDay + hourAngle(asrAltitude),
    maghrib: midDay + hourAngle(-0.833),
    isha: midDay + hourAngle(-18),
  };
  raw.imsak = raw.fajr - 10 / 60;

  const labels: [string, string, boolean][] = [
    ['imsak', 'Imsak', false],
    ['fajr', 'Subuh', true],
    ['sunrise', 'Syuruq', false],
    ['dhuhr', 'Dzuhur', true],
    ['asr', 'Ashar', true],
    ['maghrib', 'Maghrib', true],
    ['isha', 'Isya', true],
  ];

  const baseUtcMidnight = Date.UTC(year, month - 1, day) - tz * 3600000;

  return labels.map(([key, label, isPrayer]) => {
    const offsetMin = config.prayer.offsetsMinutes[key] ?? 0;
    const hours = fixHour(raw[key] + adjust) + offsetMin / 60;
    const date = new Date(baseUtcMidnight + hours * 3600000);
    const iqamahMin = config.prayer.iqamahMinutes[key];
    const iqamah = isPrayer && typeof iqamahMin === 'number'
      ? new Date(date.getTime() + iqamahMin * 60000)
      : null;
    return { key, label, date, iqamah, isPrayer };
  });
}

export function nextPrayer(times: PrayerTime[], now = new Date()): PrayerTime | null {
  return times.find((t) => t.isPrayer && t.date.getTime() > now.getTime()) ?? null;
}

export function currentPrayerPhase(
  times: PrayerTime[],
  quietMinutes: number,
  now = new Date(),
): { phase: 'normal' | 'iqamah' | 'quiet'; prayer: PrayerTime | null } {
  for (const t of times) {
    if (!t.isPrayer || !t.iqamah) continue;
    if (now >= t.date && now < t.iqamah) return { phase: 'iqamah', prayer: t };
    const quietEnd = new Date(t.iqamah.getTime() + quietMinutes * 60000);
    if (now >= t.iqamah && now < quietEnd) return { phase: 'quiet', prayer: t };
  }
  return { phase: 'normal', prayer: null };
}

export function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date).replace('.', ':');
}

export function formatClock(date: Date, timeZone: string, withSeconds = false): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone, hour: '2-digit', minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' as const } : {}),
    hour12: false,
  }).format(date).replace(/\./g, ':');
}

export function formatGregorian(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(date);
}

export function dateKeyInTz(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(date);
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}

export function formatHijri(date: Date, adjustmentDays = 0, timeZone?: string): string {
  const adjusted = new Date(date.getTime() + adjustmentDays * 86400000);
  const months = [
    'Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jumadilawal', 'Jumadilakhir',
    'Rajab', 'Syakban', 'Ramadan', 'Syawal', 'Zulkaidah', 'Zulhijah',
  ];
  try {
    const parts = new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
      ...(timeZone ? { timeZone } : {}),
      day: 'numeric', month: 'numeric', year: 'numeric',
    }).formatToParts(adjusted);
    const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    const month = months[Number(value('month')) - 1];
    if (!value('day') || !month || !value('year')) return '';
    return `${value('day')} ${month} ${value('year')} H`;
  } catch {
    return '';
  }
}

export function countdownText(target: Date, now = new Date()): string {
  const diff = Math.max(0, target.getTime() - now.getTime());
  const totalSeconds = Math.floor(diff / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
