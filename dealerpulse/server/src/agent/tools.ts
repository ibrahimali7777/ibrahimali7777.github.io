import type Anthropic from '@anthropic-ai/sdk';
import { DateTime } from 'luxon';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import type { Db } from '../db.js';
import { availability, isBookable, localTime, parseLocalDate, type Dealer } from '../scheduling.js';

export interface ToolContext {
  db: Db;
  dealer: Dealer & { name: string };
  conversationId: string;
  customer: { id: string; phone: string; name: string | null };
  channel: 'whatsapp' | 'web' | 'voice';
  now: DateTime;
}

export type AgentEvent =
  | { type: 'booked'; appointmentId: string; ref: string; summary: string }
  | { type: 'lead'; leadId: string; summary: string }
  | { type: 'handoff'; reason: string; summary: string }
  | { type: 'status'; summary: string };

/** Per-turn facts sent with the customer's message (kept out of the cached system prompt). */
export function turnHeader(ctx: ToolContext): string {
  const now = ctx.now.setZone(ctx.dealer.timezone);
  return `[${now.toFormat('cccc d LLLL yyyy, HH:mm')} ${ctx.dealer.timezone} · channel: ${ctx.channel} · customer phone: ${ctx.customer.phone}${ctx.customer.name ? ` · name on file: ${ctx.customer.name}` : ''}]`;
}

export interface ToolOutcome { content: string; isError?: boolean; event?: AgentEvent }

const nullableString = { type: ['string', 'null'] } as const;

export const TOOL_DEFS: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: 'check_availability',
    description: 'List the open appointment start times (local time, HH:MM) for one service on one day. Call this before offering any times. Returns status "closed" if the workshop is closed that day, or "past" for past dates.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Day to check, YYYY-MM-DD, in the dealership timezone' },
        service_id: { type: 'string', description: 'Service id from the service menu' }
      },
      required: ['date', 'service_id'],
      additionalProperties: false
    }
  },
  {
    name: 'book_appointment',
    description: 'Book a service appointment after the customer has confirmed the service, car, day and time. The time must be one returned by check_availability. Returns the booking reference.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        service_id: { type: 'string', description: 'Service id from the service menu' },
        vehicle: { type: 'string', description: 'Car make/model and year if known, e.g. "Toyota Corolla 2021"' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        time: { type: 'string', description: 'HH:MM, 24-hour local time' },
        customer_name: { type: 'string', description: 'Name for the booking' }
      },
      required: ['service_id', 'vehicle', 'date', 'time', 'customer_name'],
      additionalProperties: false
    }
  },
  {
    name: 'lookup_job_status',
    description: "Check the workshop status of the customer's car (in service, waiting for parts, ready). Pass the booking reference or number plate if the customer gave one; pass null to look up by the customer's phone number.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: { reference_or_plate: { ...nullableString, description: 'Booking reference (e.g. DP-48213) or number plate, or null' } },
      required: ['reference_or_plate'],
      additionalProperties: false
    }
  },
  {
    name: 'create_sales_lead',
    description: 'Send a sales enquiry (new car, test drive, trade-in, finance) to the sales team. Use null for anything the customer did not say.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'Car model of interest' },
        customer_name: { ...nullableString },
        test_drive_date: { ...nullableString, description: 'YYYY-MM-DD if they want a test drive' },
        test_drive_time: { ...nullableString, description: 'HH:MM 24-hour if they gave a time' },
        budget: { type: ['number', 'null'], description: 'Budget in the dealership currency' },
        trade_in: { type: ['boolean', 'null'], description: 'Whether they have a car to trade in' },
        notes: { ...nullableString, description: 'Anything else useful for the sales consultant' }
      },
      required: ['model', 'customer_name', 'test_drive_date', 'test_drive_time', 'budget', 'trade_in', 'notes'],
      additionalProperties: false
    }
  },
  {
    name: 'handoff_to_staff',
    description: 'Hand the conversation to a human service advisor, who will call the customer back. The AI stops replying in this conversation until staff release it.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { reason: { type: 'string', description: 'Short reason for the advisor, e.g. "warranty claim on gearbox"' } },
      required: ['reason'],
      additionalProperties: false
    }
  }
];

const CheckInput = z.object({ date: z.string(), service_id: z.string() });
const BookInput = z.object({ service_id: z.string(), vehicle: z.string().min(1).max(80), date: z.string(), time: z.string(), customer_name: z.string().min(1).max(80) });
const StatusInput = z.object({ reference_or_plate: z.string().max(40).nullable() });
const LeadInput = z.object({
  model: z.string().min(1).max(80), customer_name: z.string().max(80).nullable(), test_drive_date: z.string().nullable(),
  test_drive_time: z.string().nullable(), budget: z.number().nonnegative().nullable(), trade_in: z.boolean().nullable(), notes: z.string().max(500).nullable()
});
const HandoffInput = z.object({ reason: z.string().min(1).max(300) });

const json = (v: unknown): ToolOutcome => ({ content: JSON.stringify(v) });
const fail = (message: string): ToolOutcome => ({ content: JSON.stringify({ error: message }), isError: true });

async function newRef(db: Db): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const ref = 'DP-' + randomInt(10000, 99999);
    const { rowCount } = await db.query('select 1 from appointments where ref = $1', [ref]);
    if (!rowCount) return ref;
  }
  return 'DP-' + randomInt(100000, 999999);
}

export async function runTool(name: string, input: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const { db, dealer } = ctx;
  const services = dealer.settings.services;
  switch (name) {
    case 'check_availability': {
      const p = CheckInput.safeParse(input);
      if (!p.success) return fail('Invalid input: ' + p.error.message);
      const svc = services.find((s) => s.id === p.data.service_id);
      if (!svc) return fail(`Unknown service_id "${p.data.service_id}". Valid ids: ${services.map((s) => s.id).join(', ')}`);
      const a = await availability(db, dealer, p.data.date, svc.minutes, ctx.now);
      if (!a) return fail('Date must be YYYY-MM-DD');
      if (a.status === 'open' && a.slots.length === 0) return json({ ...a, status: 'fully_booked' });
      return json(a);
    }
    case 'book_appointment': {
      const p = BookInput.safeParse(input);
      if (!p.success) return fail('Invalid input: ' + p.error.message);
      const { service_id, vehicle, date, time, customer_name } = p.data;
      const svc = services.find((s) => s.id === service_id);
      if (!svc) return fail(`Unknown service_id "${service_id}"`);
      const start = localTime(date, time, dealer.timezone);
      if (!start) return fail('Invalid date or time');
      // Serialise bookings per dealership so two customers can't take the last bay at once.
      const client = await db.connect();
      try {
        await client.query('begin');
        await client.query('select pg_advisory_xact_lock(hashtext($1))', ['book:' + dealer.id]);
        if (!(await isBookable(client as unknown as Db, dealer, date, time, svc.minutes, ctx.now))) {
          await client.query('rollback');
          const a = await availability(db, dealer, date, svc.minutes, ctx.now);
          return fail(`That slot is no longer available. Open slots that day: ${a && a.status === 'open' ? a.slots.join(', ') || 'none' : 'none'}`);
        }
        const ref = await newRef(client as unknown as Db);
        const { rows } = await client.query<{ id: string }>(
          `insert into appointments (dealership_id, customer_id, conversation_id, ref, service_id, service_name, vehicle, customer_name, starts_at, duration_min, price_estimate, source)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ai') returning id`,
          [dealer.id, ctx.customer.id, ctx.conversationId, ref, svc.id, svc.name, vehicle, customer_name, start.toJSDate(), svc.minutes, svc.price]
        );
        await client.query('update customers set name = coalesce(name, $2) where id = $1', [ctx.customer.id, customer_name]);
        await client.query('update conversations set vehicle = $2 where id = $1', [ctx.conversationId, vehicle]);
        await client.query('commit');
        const when = start.toFormat("ccc d LLL yyyy, h:mm a");
        return {
          content: JSON.stringify({ booked: true, reference: ref, service: svc.name, vehicle, when, price_estimate: svc.price, currency: dealer.settings.currency, duration_min: svc.minutes, address: `${dealer.settings.address}, ${dealer.settings.city}` }),
          event: { type: 'booked', appointmentId: rows[0].id, ref, summary: `Booked ${svc.name} for ${vehicle}, ${when} (ref ${ref}).` }
        };
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    }
    case 'lookup_job_status': {
      const p = StatusInput.safeParse(input);
      if (!p.success) return fail('Invalid input: ' + p.error.message);
      const key = p.data.reference_or_plate?.trim().toUpperCase().replace(/\s+/g, '');
      const { rows } = key
        ? await db.query(
            `select j.*, (j.customer_phone = $3) as owner from jobs j
              where j.dealership_id = $1 and (upper(replace(j.plate, ' ', '')) = $2 or upper(j.ref) = $2) and j.stage <> 'delivered'
              order by updated_at desc limit 1`, [dealer.id, key, ctx.customer.phone])
        : await db.query(
            `select j.*, true as owner from jobs j where j.dealership_id = $1 and j.customer_phone = $2 and j.stage <> 'delivered'
              order by updated_at desc limit 1`, [dealer.id, ctx.customer.phone]);
      const job = rows[0];
      if (!job) return json({ found: false, note: 'No open job found. Offer to have an advisor check.' });
      const eta = job.eta ? DateTime.fromJSDate(job.eta).setZone(dealer.timezone).toFormat('ccc h:mm a') : null;
      // Only the car's owner (matching phone) sees the bill amount.
      return {
        content: JSON.stringify({ found: true, vehicle: job.vehicle, stage: job.stage, ready_by: eta, amount: job.owner ? job.amount : undefined, currency: dealer.settings.currency, note: job.note ?? undefined }),
        event: { type: 'status', summary: `Status check: ${job.vehicle ?? 'car'} is ${String(job.stage).replace('_', ' ')}.` }
      };
    }
    case 'create_sales_lead': {
      const p = LeadInput.safeParse(input);
      if (!p.success) return fail('Invalid input: ' + p.error.message);
      const d = p.data;
      let testDriveAt: DateTime | null = null;
      if (d.test_drive_date) {
        if (!parseLocalDate(d.test_drive_date, dealer.timezone)) return fail('test_drive_date must be YYYY-MM-DD');
        testDriveAt = localTime(d.test_drive_date, d.test_drive_time ?? '10:00', dealer.timezone);
        if (!testDriveAt) return fail('test_drive_time must be HH:MM');
        if (testDriveAt < ctx.now) return fail('The test drive time is in the past');
      }
      const { rows: first } = await db.query<{ created_at: Date }>(
        `select created_at from messages where conversation_id = $1 and role = 'customer' order by seq limit 1`, [ctx.conversationId]);
      const responseSec = first[0] ? Math.max(1, Math.round((ctx.now.toMillis() - first[0].created_at.getTime()) / 1000)) : null;
      const { rows } = await db.query<{ id: string }>(
        `insert into leads (dealership_id, customer_id, conversation_id, customer_name, model, stage, budget, trade_in, test_drive_at, notes, source, first_response_sec)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
        [dealer.id, ctx.customer.id, ctx.conversationId, d.customer_name, d.model, testDriveAt ? 'test_drive' : 'new', d.budget, d.trade_in ?? false,
         testDriveAt?.toJSDate() ?? null, d.notes, ctx.channel, responseSec]
      );
      if (d.customer_name) await db.query('update customers set name = coalesce(name, $2) where id = $1', [ctx.customer.id, d.customer_name]);
      const when = testDriveAt ? testDriveAt.toFormat("ccc d LLL, h:mm a") : null;
      return {
        content: JSON.stringify({ created: true, test_drive: when, next_step: 'A sales consultant will call the customer shortly.' }),
        event: { type: 'lead', leadId: rows[0].id, summary: `Sales lead: ${d.model}${when ? `, test drive ${when}` : ''}.` }
      };
    }
    case 'handoff_to_staff': {
      const p = HandoffInput.safeParse(input);
      if (!p.success) return fail('Invalid input: ' + p.error.message);
      await db.query(`update conversations set status = 'staff' where id = $1`, [ctx.conversationId]);
      return {
        content: JSON.stringify({ handed_off: true, callback: 'An advisor will call back within 15 minutes during opening hours.', phone: dealer.settings.handoffNumber }),
        event: { type: 'handoff', reason: p.data.reason, summary: `Escalated to staff: ${p.data.reason}.` }
      };
    }
    default:
      return fail(`Unknown tool ${name}`);
  }
}
