import { randomBytes } from 'node:crypto';
import { hashPassword } from '../auth.js';
import { config } from '../config.js';
import { createPool, migrate } from '../db.js';
import { defaultSettings } from '../settings.js';

// Usage: npm run seed -- --name "Metro Motors" --slug metro --email you@example.com [--tz Asia/Karachi] [--currency PKR] [--wa 1234567890]
const args = Object.fromEntries(process.argv.slice(2).reduce<string[][]>((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const name = args.name ?? 'Metro Motors';
const slug = args.slug ?? 'metro';
const email = args.email ?? 'admin@example.com';
const password = args.password ?? randomBytes(9).toString('base64url');

const db = createPool(config.databaseUrl);
await migrate(db);
const settings = { ...defaultSettings(), ...(args.currency ? { currency: args.currency } : {}) };
const { rows: [d] } = await db.query(
  `insert into dealerships (slug, name, timezone, settings, whatsapp_phone_number_id) values ($1,$2,$3,$4,$5)
   on conflict (slug) do update set name = excluded.name returning id`,
  [slug, name, args.tz ?? 'UTC', JSON.stringify(settings), args.wa ?? null]);
await db.query(
  `insert into users (dealership_id, email, name, password_hash, role) values ($1,$2,$3,$4,'admin')
   on conflict (email) do update set password_hash = excluded.password_hash`,
  [d.id, email, 'Admin', await hashPassword(password)]);
console.log(`Dealership "${name}" (slug: ${slug}) is ready.\nLogin: ${email}\nPassword: ${password}`);
await db.end();
