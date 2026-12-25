import type { MosqueEvent } from './types';

const DAY_MS = 86400000;
const MAX_OCCURRENCES = 60;

function shifted(event: MosqueEvent, start: Date): MosqueEvent {
  const delta = event.startsAt ? start.getTime() - event.startsAt.getTime() : 0;
  return {
    ...event,
    startsAt: start,
    endsAt: event.endsAt ? new Date(event.endsAt.getTime() + delta) : null,
  };
}

function monthlyStart(base: Date, monthsToAdd: number): Date {
  const result = new Date(base);
  const day = base.getDate();
  result.setDate(1);
  result.setMonth(base.getMonth() + monthsToAdd);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

/**
 * Kembangkan agenda berulang (weekly/monthly) menjadi kemunculan nyata
 * di dalam rentang [rangeStart, rangeEnd]. Agenda sekali tampil apa adanya
 * bila masuk rentang. Hasil terurut waktu mulai.
 */
export function expandOccurrences(
  events: MosqueEvent[],
  rangeStart: Date,
  rangeEnd: Date,
): MosqueEvent[] {
  const occurrences: MosqueEvent[] = [];
  for (const event of events) {
    if (!event.startsAt) continue;
    const base = event.startsAt;
    if (event.recurrence === 'weekly') {
      const firstStep = Math.max(
        0,
        Math.ceil((rangeStart.getTime() - base.getTime()) / (7 * DAY_MS)),
      );
      for (let step = firstStep; step < firstStep + MAX_OCCURRENCES; step += 1) {
        const start = new Date(base.getTime() + step * 7 * DAY_MS);
        if (start > rangeEnd) break;
        if (start >= rangeStart) occurrences.push(shifted(event, start));
      }
    } else if (event.recurrence === 'monthly') {
      const approxMonths = Math.max(
        0,
        (rangeStart.getFullYear() - base.getFullYear()) * 12
          + (rangeStart.getMonth() - base.getMonth()) - 1,
      );
      for (let step = approxMonths; step < approxMonths + MAX_OCCURRENCES; step += 1) {
        const start = monthlyStart(base, step);
        if (start > rangeEnd) break;
        if (start >= rangeStart) occurrences.push(shifted(event, start));
      }
    } else if (base >= rangeStart && base <= rangeEnd) {
      occurrences.push(event);
    }
  }
  return occurrences.sort(
    (a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0),
  );
}

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function icsFold(line: string): string {
  if (line.length <= 73) return line;
  const chunks: string[] = [];
  let rest = line;
  chunks.push(rest.slice(0, 73));
  rest = rest.slice(73);
  while (rest.length > 72) {
    chunks.push(` ${rest.slice(0, 72)}`);
    rest = rest.slice(72);
  }
  if (rest) chunks.push(` ${rest}`);
  return chunks.join('\r\n');
}

export function buildIcs(event: MosqueEvent, mosqueName: string, now = new Date()): string {
  if (!event.startsAt) return '';
  const end = event.endsAt ?? new Date(event.startsAt.getTime() + 3600000);
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const rrule = event.recurrence === 'weekly'
    ? 'RRULE:FREQ=WEEKLY'
    : event.recurrence === 'monthly'
      ? 'RRULE:FREQ=MONTHLY'
      : null;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Aplikasi Masjid//ID',
    'BEGIN:VEVENT',
    `UID:${icsEscape(event.id)}@aplikasi-masjid`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(event.startsAt)}`,
    `DTEND:${stamp(end)}`,
    ...(rrule ? [rrule] : []),
    `SUMMARY:${icsEscape(event.title)}`,
    `DESCRIPTION:${icsEscape([event.speaker, event.description].filter(Boolean).join('\n'))}`,
    `LOCATION:${icsEscape(event.location || mosqueName)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(icsFold).join('\r\n');
}
