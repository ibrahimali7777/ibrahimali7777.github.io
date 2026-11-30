import { DateTime } from 'luxon';
import type { Db } from './db.js';
import { DAY_KEYS, type Settings } from './settings.js';

export const SLOT_STEP_MIN = 30;
/** Customers can't book a slot that starts sooner than this. */
export const MIN_LEAD_MIN = 30;

export interface Dealer { id: string; timezone: string; settings: Settings }

export type DayAvailability =
  | { status: 'closed'; date: string; weekday: string }
  | { status: 'past'; date: string }
  | { status: 'open'; date: string; weekday: string; open: string; close: string; slots: string[] };

function dayKey(dt: DateTime): (typeof DAY_KEYS)[number] {
  return DAY_KEYS[dt.weekday - 1];
}

/** Parses "YYYY-MM-DD" in the dealer's timezone. Returns null if invalid. */
export function parseLocalDate(date: string, tz: string): DateTime | null {
  const d = DateTime.fromISO(date, { zone: tz });
  return d.isValid && /^\d{4}-\d{2}-\d{2}$/.test(date) ? d.startOf('day') : null;
}

export function localTime(date: string, time: string, tz: string): DateTime | null {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const d = DateTime.fromISO(`${date}T${time}`, { zone: tz });
  return d.isValid ? d : null;
}

interface Busy { start: number; end: number }

async function busyBetween(db: Db, dealerId: string, from: DateTime, to: DateTime): Promise<Busy[]> {
  const { rows } = await db.query<{ starts_at: Date; duration_min: number }>(
    `select starts_at, duration_min from appointments
      where dealership_id = $1 and status not in ('cancelled', 'no_show')
        and starts_at < $3 and starts_at + make_interval(mins => duration_min) > $2`,
    [dealerId, from.toJSDate(), to.toJSDate()]
  );
  return rows.map((r) => ({ start: r.starts_at.getTime(), end: r.starts_at.getTime() + r.duration_min * 60000 }));
}

function fits(busy: Busy[], start: DateTime, minutes: number, bays: number): boolean {
  const s = start.toMillis();
  const e = s + minutes * 60000;
  // capacity must hold at every slot boundary the job spans
  for (let t = s; t < e; t += SLOT_STEP_MIN * 60000) {
    const tEnd = Math.min(e, t + SLOT_STEP_MIN * 60000);
    const overlapping = busy.filter((b) => b.start < tEnd && b.end > t).length;
    if (overlapping >= bays) return false;
  }
  return true;
}

export async function availability(db: Db, dealer: Dealer, date: string, minutes: number, now: DateTime = DateTime.now()): Promise<DayAvailability | null> {
  const tz = dealer.timezone;
  const day = parseLocalDate(date, tz);
  if (!day) return null;
  const today = now.setZone(tz).startOf('day');
  if (day < today) return { status: 'past', date };
  const key = dayKey(day);
  const hours = dealer.settings.hours[key];
  const weekday = day.toFormat('cccc');
  if (hours.closed) return { status: 'closed', date, weekday };
  const open = localTime(date, hours.open, tz)!;
  const close = localTime(date, hours.close, tz)!;
  const busy = await busyBetween(db, dealer.id, open, close);
  const earliest = now.plus({ minutes: MIN_LEAD_MIN });
  const slots: string[] = [];
  for (let t = open; t.plus({ minutes: Math.min(minutes, 120) }) <= close; t = t.plus({ minutes: SLOT_STEP_MIN })) {
    if (t < earliest) continue;
    if (fits(busy, t, minutes, dealer.settings.bays)) slots.push(t.toFormat('HH:mm'));
  }
  return { status: 'open', date, weekday, open: hours.open, close: hours.close, slots };
}

export async function isBookable(db: Db, dealer: Dealer, date: string, time: string, minutes: number, now: DateTime = DateTime.now()): Promise<boolean> {
  const a = await availability(db, dealer, date, minutes, now);
  return !!a && a.status === 'open' && a.slots.includes(time);
}
