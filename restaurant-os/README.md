# 🍽️ RestaurantOS

> New here? Read **[GUIDE.md](GUIDE.md)** for a plain-language tour, or open **[RestaurantOS-Guide.pdf](RestaurantOS-Guide.pdf)** — a polished, illustrated guide to hand to clients.

A complete, multi-restaurant management platform: point of sale, kitchen display, floor plan, QR table ordering, reservations, recipe-based inventory, CRM and loyalty, staff and payroll, promotions, expenses, profit analytics, and a **platform admin console** where you can create accounts and **give people free access**.

Built with **Node.js + Express + SQLite** (the SQLite engine built into Node, so there is nothing native to compile) and a fast single-page frontend in plain JavaScript with no build step.

---

## 🚀 Quick start

```bash
# Requires Node.js 22.13 or newer
npm install
npm start
```

Open **http://localhost:3000**

| What | URL | Login |
|---|---|---|
| Landing page | `/` | — |
| Restaurant app (staff) | `/login` | `owner@demo.com` / `demo1234` |
| Staff PIN login | `/login` → *Staff PIN* | code `demo`, PIN `1111`–`5555` |
| **Platform admin console** | `/admin` | `admin@restaurantos.app` / `Admin@12345` |
| Guest QR menu | `/m/demo?table=1` | — |
| Online booking | `/r/demo?book=1` | — |

Demo staff accounts (password `demo1234`): `owner@`, `manager@`, `cashier@`, `waiter@`, `chef@demo.com`.

> ⚠️ **Change the admin password right after your first login** (Admin console → Admins → *Change my password*), or set `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD` before the first start.

---

## 🎁 Giving someone free access (admin login)

1. Go to **`/admin`** and sign in as the platform admin.
2. Click **Grant free access** (or **New restaurant**).
3. Enter the restaurant name and the owner's name, email and password, then pick the **Complimentary (Free)** plan and a duration: 1 month, 3 months, 6 months, 1 year, or **Lifetime**.
4. Click **Create free account**. You get an invite with the login details to copy and send them.

They can sign in at `/login` right away, with full features.

From **Restaurants → Manage** you can also:
- switch any restaurant (for example a trial sign-up) to **Free**, or click **Make free for life**
- extend access (+30 days or +1 year), or set a staff limit
- **suspend or reactivate** an account
- **reset the owner's password**
- **open the restaurant as its owner** for support. This is shown with a banner and recorded in the audit log.
- permanently delete a restaurant (you have to type its code to confirm)
- add more platform admins

Restaurants can also sign up themselves (`/login` → *Create account*) for a 14-day trial. Set `ALLOW_SIGNUP=false` to turn this off.

---

## ✨ Features

**Operations**
- **POS**: dine-in, takeaway and delivery; category tabs and search; modifiers with server-side pricing; kitchen notes; appending to a running table tab; voids; manual discounts (by role), coupons and loyalty points; split bill by items; tips; split tender (cash, card, UPI, wallet) with change calculation; printable bills and receipts
- **Kitchen Display (KDS)**: live tickets via Server-Sent Events, station filters (kitchen, bar, dessert), item-level Queued → Cooking → Ready, colour timers (amber at 10 min, red at 20 min), bump, sound alerts, fullscreen, "86" items
- **Floor plan**: areas, drag-and-drop layout editor, live status (free, occupied, reserved, cleaning), open tab value and time, ready-dish and waiter-call badges, move a tab between tables, per-table QR codes
- **Reservations**: day and week views, table assignment, confirm and seat workflow, public online booking page

**Management**
- **Menu**: categories with stations, items, modifiers, availability, veg/spicy/featured flags, margin per item
- **Recipes and inventory**: every sale deducts ingredients automatically; low and out-of-stock alerts; dishes are flagged out-of-stock; purchase, waste, stock-count and adjustment entries with a full movement log; suppliers; printable purchase list; purchases can be recorded as expenses
- **Customers and loyalty**: profiles, tiers, segments (VIP, regulars, new, lapsed, birthdays), favourite dishes, order history, points earning and redemption
- **Staff**: owner, manager, cashier, waiter and chef roles with enforced permissions; PIN quick login; time clock; timesheets; labour cost
- **Promotions**: percentage or fixed coupons with minimum order, usage limit and expiry
- **Expenses**: by category, included in the P&L

**Insights**
- **Dashboard**: today vs yesterday, 14-day revenue and cost, live kitchen, top sellers, channels, peak hours, reservations, low stock, team on shift
- **Reports**: P&L (net sales, COGS, labour, expenses, net profit, food/labour/prime cost %), **menu engineering** (Stars, Plowhorses, Puzzles, Dogs), staff leaderboard, payment methods, weekday × hour heatmap, CSV export, print
- **Guest feedback**: overall, food, service and ambience ratings, plus a promoter-style score
- **Activity log**: every void, refund, discount, price change and login

**Guest experience** (`/m/<code>`): a mobile menu, cart, ordering from the table, live order tracking, call waiter / request bill / water, table booking and feedback.

**Platform**: multi-tenant data isolation, plans (Trial, Free, Starter, Pro, Enterprise), expiry enforcement, staff limits, MRR and signup stats.

**Security**: scrypt password hashing; HMAC-signed sessions in HttpOnly SameSite cookies (sessions are revoked when a password or role changes); login rate limiting; CSRF protection (state-changing requests must be JSON); a strict Content Security Policy; tenant scoping on every query; server-side price calculation (clients can't set prices); signed guest tracking tokens.

---

## 🎨 Design

The interface follows a small, deliberate design system (`public/css/app.css`):
- **Palette:** light grey canvas, white cards with soft shadows, and one brand blue (`#3468F0`). Green, amber and red are reserved for service status: free or paid, cooking or due soon, late.
- **Type:** Plus Jakarta Sans throughout, with tabular numbers so prices and totals line up. The guest menu uses Libre Caslon for headings, like a printed menu.
- **Photos:** demo dish photos in `public/img/menu/` are from [Unsplash](https://unsplash.com/license), free for commercial use. Add your own photo to any dish under Menu → edit item → Image URL.
- **Layout:** slim icon rail, rounded cards, a POS with category tiles, photo dish cards and an invoice panel, KPIs in one connected strip, and a live **service bar** in the header on every screen showing open checks, items in the kitchen, dishes ready, late tickets and covers seated.
- **Navigation:** press `Ctrl K` (or `⌘K` on a Mac) for a command palette that jumps to any page or action.

The project includes Anthropic's open-source [`frontend-design`](https://github.com/anthropics/skills/tree/main/skills/frontend-design) skill (Apache-2.0) in `.claude/skills/`, so Claude Code applies the same design guidance to future UI work in this repo.

## ⚙️ Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DATA_DIR` | `./data` | Where the SQLite database and secret key live |
| `JWT_SECRET` | auto-generated in `data/secret.key` | Session signing key |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` | `admin@restaurantos.app` / `Admin@12345` | First platform admin (created on first run only) |
| `SEED_DEMO` | `true` | Seed the "La Maison Bistro" demo restaurant on first run |
| `ALLOW_SIGNUP` | `true` | Allow restaurants to sign up for a trial themselves |
| `COOKIE_SECURE` | `false` | Set to `true` when serving over HTTPS |
| `TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy or load balancer |

## 🧪 Scripts

```bash
npm start        # run the server
npm run dev      # run with auto-reload
npm test         # end-to-end API smoke test (36 checks) on a temporary database
npm run test:security # security test (44 checks: auth, tenant isolation, injection, price tampering, CSRF)
npm run reset-admin # reset the platform admin password
npm run reset       # delete the local database (demo data is re-seeded on the next start)
```

## ☁️ Deploying

This is a full-stack app with a server and a database, so it needs a Node host. **GitHub Pages only serves static files and cannot run it.** Good options:
- **Render / Railway / Fly.io**: create a web service from this repo, build command `npm install`, start command `npm start`, and attach a persistent disk mounted at `/app/data` (set `DATA_DIR` to it).
- **Any VPS**: `npm install && npm start` behind nginx or Caddy (set `COOKIE_SECURE=true` and `TRUST_PROXY=true`).
- **Docker**: `docker build -t restaurant-os . && docker run -p 3000:3000 -v ros-data:/app/data restaurant-os`

## 📁 Project structure

```
server.js              Express app: security headers, routes, errors
src/db.js              SQLite schema and query helpers
src/auth.js            Passwords, signed tokens, roles and permissions, plans, middleware
src/orders.js          Order engine: totals, tax/service, coupons, stock deduction, payments, loyalty
src/seed.js            Super admin, new-restaurant defaults, rich demo data
src/routes/            auth · app (restaurant API) · reports · platform (admin) · public (guest)
public/                Landing, login, app SPA, admin console, guest menu
public/js/views/       One module per screen
scripts/               Smoke test, database reset
```

## License

MIT
