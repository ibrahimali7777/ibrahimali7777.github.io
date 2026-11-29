# RestaurantOS — Simple Guide

This explains, in plain words, what the system is, who uses it, and what each screen does.
No technical knowledge needed.

---

## What is it?

RestaurantOS is an all-in-one program for running a restaurant. One restaurant's
staff use it to take orders, send them to the kitchen, seat guests, track stock and
see how the business is doing. It also has a separate **admin console** for the owner
of the software to create restaurant accounts and give people access (including for free).

There are three kinds of people who use it:

1. **Restaurant staff** — owner, manager, cashier, server, chef. They sign in at `/login`.
2. **Guests** — diners who scan a QR code at their table. They don't sign in.
3. **The platform admin** — you, the person who runs the software. You sign in at `/admin`.

---

## Getting started

1. Open a terminal in the `restaurant-os` folder.
2. Run `npm install` once, then `npm start`.
3. Open **http://localhost:3000** in a browser.

| Who | Where | How to sign in |
|-----|-------|----------------|
| Staff | `/login` | `owner@demo.com` / `demo1234` (also manager@, cashier@, waiter@, chef@) |
| Staff on a shared till | `/login` → **Staff PIN** | restaurant code `demo`, PIN `1111`–`5555` |
| Platform admin | `/admin` | `admin@restaurantos.app` / `Admin@12345` |
| Guest menu | `/m/demo?table=1` | no sign-in |

**Change the admin password straight away** under Admins. If you ever get locked out,
stop the server (Ctrl + C) and run `npm run reset-admin`.

---

## The five staff roles

Each role only sees what it needs. The system enforces this on the server, so it can't
be bypassed by the browser.

- **Owner** — everything, including settings and billing.
- **Manager** — runs the floor: menu, stock, staff, reports, discounts, voids.
- **Cashier** — till, payments, discounts, reservations, expenses.
- **Server (waiter)** — takes orders, manages tables and reservations.
- **Chef** — kitchen display, marking dishes unavailable, inventory.

---

## The staff screens (left icon bar)

- **Dashboard** — today at a glance: revenue, orders, average spend, tables in use, a
  revenue graph, live kitchen status, top sellers, and today's bookings.
- **Point of Sale (POS)** — take an order. Pick a category, tap dishes (with photos) to
  add them, choose dine-in / takeaway / delivery, attach a loyalty customer, then
  **Send** to the kitchen and **Place order** to take payment. Supports modifiers,
  notes, discounts, coupons, loyalty points, split bills, tips and mixed payments.
- **Orders** — every check: open, completed, cancelled, refunded. Open one to view it,
  take payment, reprint, cancel or refund.
- **Floor & Tables** — a live floor plan. Colours show free, seated, reserved or needs
  cleaning. Tap a table to start or open its order, move it, or print its QR code.
- **Kitchen Display** — a board with three lanes: **New → Cooking → Ready**. The oldest
  ticket shows first. Each ticket shows how long it's waited and turns amber at 10
  minutes, red at 20. Tap an item or use the button to move it along.
- **Reservations** — day and week views, confirm and seat guests, plus a public booking page.
- **Menu** — add and edit dishes, prices, photos, modifiers, and recipes (which link a
  dish to its ingredients).
- **Inventory** — stock levels that drop automatically as dishes sell, with low-stock
  alerts, deliveries, waste, stock counts, suppliers and a suggested purchase list.
- **Customers & Loyalty** — guest profiles, tiers, visit history, favourite dishes and points.
- **Staff & Shifts** — team accounts, roles, PINs, the time clock and payroll hours.
- **Promotions** — coupon codes (percentage or fixed, with limits and expiry).
- **Expenses** — running costs, which feed into the profit report.
- **Reports** — sales, profit & loss, menu engineering (which dishes earn their place),
  staff performance, payment methods and busy-hour heatmaps. Exports to CSV.
- **Guest Feedback** — ratings left by diners after their meal.
- **Activity Log** — a record of sensitive actions (voids, refunds, discounts, logins).
- **Settings** — restaurant details, tax and service rates, loyalty rules, QR links, backup.

Handy: press **Ctrl + K** (or ⌘K on a Mac) anywhere to jump to a page or action.

---

## The guest experience (QR code)

Each table has its own QR code (print them from Settings or the Floor screen). A guest
scans it and can:

- browse the menu with photos,
- order from their table,
- track the order as the kitchen works on it,
- call a server, ask for the bill, or ask for water,
- book a table, and leave a review afterwards.

Orders placed this way appear instantly on the kitchen display and in Orders, marked "QR".

---

## The admin console (`/admin`)

This is for you, the software owner — not restaurant staff.

- **Overview** — how many restaurants, how many active, estimated monthly revenue,
  orders across the whole platform, and new sign-ups.
- **Restaurants** — every restaurant account. Open **Manage** to change its plan, extend
  its time, set a staff limit, suspend or reactivate it, reset the owner's password,
  open it yourself to help (recorded as support mode), or delete it.
- **Grant free access** — create a complete restaurant plus an owner login on the house.
  Choose 1 month up to **Lifetime**. You get the login details to send them.
- **Admins** — add or remove other platform admins and change passwords.
- **Audit log** — a record of admin actions.

---

## Is it safe?

Yes — and there's a test that proves it. Run `npm run test:security` and it tries 38
common attacks (fake logins, tampered sign-in tokens, SQL injection, one restaurant
reading another's data, price tampering, over-redeeming points, cross-site tricks,
brute-force) and confirms the system blocks every one. In short:

- Passwords are stored scrambled (scrypt hashing), never in plain text.
- Sign-in sessions are signed, so they can't be forged or edited.
- Prices are always worked out on the server, so a tampered browser can't change them.
- Each restaurant can only ever see its own data.
- Too many wrong passwords locks sign-in for a few minutes.
- Sensitive actions are written to the activity log.

Two routine test commands:

- `npm test` — checks the features work (36 checks).
- `npm run test:security` — checks the defences hold (38 checks).

---

## Everyday commands

| Command | What it does |
|---------|--------------|
| `npm start` | Start the system |
| `npm test` | Check the features work |
| `npm run test:security` | Check the security defences |
| `npm run reset` | Wipe the data and reload the demo (erases anything you added) |
| `npm run reset-admin` | Reset the platform admin password |

---

## Where things live (for a developer)

- `server.js` — starts the web server.
- `src/` — the behind-the-scenes logic (database, sign-in, orders, seed data).
- `src/routes/` — the different parts of the API (staff app, reports, admin, guest).
- `public/` — everything you see: the pages, styles and screen code.
- `scripts/` — the test and reset commands.

Full technical detail is in `README.md`.
