import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { availability, isBookable } from '../src/scheduling.js';
import { freshDb, NOW, seedDealer, TZ } from './helpers.js';

let db: Db;
let dealer: { id: string; timezone: string; settings: Awaited<ReturnType<typeof seedDealer>>['settings'] };

beforeAll(async () => {
  db = await freshDb();
  const d = await seedDealer(db, { settings: { bays: 1 } });
  dealer = { id: d.id, timezone: TZ, settings: d.settings };
});
afterAll(() => db.end());

describe('availability', () => {
  it('reports closed days and past dates', async () => {
    expect(await availability(db, dealer, '2026-12-06', 60, NOW)).toMatchObject({ status: 'closed', weekday: 'Sunday' });
    expect(await availability(db, dealer, '2026-11-29', 60, NOW)).toMatchObject({ status: 'past' });
    expect(await availability(db, dealer, 'tomorrow', 60, NOW)).toBeNull();
  });

  it('skips slots starting within 30 minutes and respects closing time', async () => {
    const a = await availability(db, dealer, '2026-11-30', 60, NOW);
    expect(a?.status).toBe('open');
    if (a?.status !== 'open') return;
    expect(a.slots[0]).toBe('09:30');
    expect(a.slots.at(-1)).toBe('17:00'); // 60-min job must finish by 18:00
  });

  it('blocks overlapping slots when all bays are taken', async () => {
    await db.query(`insert into appointments (dealership_id, ref, service_id, service_name, vehicle, customer_name, starts_at, duration_min)
      values ($1, 'DP-1', 'oil', 'Oil', 'Civic', 'A', '2026-12-01T10:00:00+05:00', 90)`, [dealer.id]);
    const a = await availability(db, dealer, '2026-12-01', 60, NOW);
    if (a?.status !== 'open') throw new Error('expected open');
    // 09:30 would overlap 10:00-11:30; 10:00, 10:30, 11:00 too. 08:30? 08:30-09:30 is free.
    expect(a.slots).toContain('08:30');
    for (const t of ['09:30', '10:00', '10:30', '11:00']) expect(a.slots).not.toContain(t);
    expect(a.slots).toContain('11:30');
    expect(await isBookable(db, dealer, '2026-12-01', '10:30', 60, NOW)).toBe(false);
    expect(await isBookable(db, { ...dealer, settings: { ...dealer.settings, bays: 2 } }, '2026-12-01', '10:30', 60, NOW)).toBe(true);
  });
});
