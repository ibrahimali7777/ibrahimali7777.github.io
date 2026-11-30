# RestaurantOS — Simple Guide

A plain-language tour of what this system does and how to use it. No technical
knowledge needed. For install and setup steps, see `README.md`.

---

## What is it?

RestaurantOS is software for running a restaurant. It replaces a till, a
paper order pad, a kitchen printer, a bookings diary, a stock sheet and a
spreadsheet of takings — all in one place, live on every screen at once.

There are **three ways in**:

| Who | Where | How they sign in |
|-----|-------|------------------|
| Restaurant staff | `/login` | email + password, or a 4-digit PIN on a shared till |
| You, the platform owner | `/admin` | the admin email + password |
| Your guests | `/m/<your code>` (from a QR code on the table) | no sign-in |

Try it with the demo restaurant: `owner@demo.com` / `demo1234`.

---

## The staff app — screen by screen

The icons down the left side switch between these screens. Hover any icon to
see its name. Press **Ctrl + K** (or ⌘K on a Mac) to jump to anything by
typing. The bar along the top always shows live service: open checks, how many
dishes are cooking, how many are ready, late tickets, and guests seated.

### Dashboard
Today at a glance: money taken, number of orders, average spend per order,
and how full the restaurant is. Below that: a 14-day sales graph, your best
sellers, where orders come from (dine-in, takeaway, delivery), the busiest
hours, today's bookings and anything running low on stock.

### Point of Sale (the till)
Where you take an order.
1. Pick a category tile (Starters, Mains, Pizza…), then tap **+** on each dish.
2. Dishes with options (how a steak is cooked, extra toppings) open a short pop-up.
3. On the right, the **invoice** builds up: choose dine-in / takeaway / delivery,
   pick a table or enter the customer's name, and optionally attach a loyalty
   customer.
4. **Send** fires the order to the kitchen. **Place order** sends it and opens
   payment.
5. You can add a discount, a coupon, redeem loyalty points, or split the bill.
6. Take payment by card, cash or UPI/QR. It works out change, handles tips and
   lets you split the payment across methods. A receipt prints at the end.

### Orders
Every order, past and present. Filter by status (open, completed, cancelled,
refunded) or type, or search by number, customer or table. Open one to see it
in full, reprint it, take payment, cancel it or refund it.

### Floor & Tables
A live map of your dining room. Each table is colour-coded: **free**,
**seated**, **reserved** or **needs cleaning**. Tap a table to start its order,
add to its running tab, move it to another table, or mark it clean. You can
drag tables around to match your real layout, and print a QR code for each one.

### Kitchen Display
The screen for the kitchen. Orders arrive as tickets in three lanes:
**New → Cooking → Ready**. The oldest ticket is always first. Each ticket shows
how long it's been waiting and turns amber at 10 minutes, red at 20. Tap a dish
to move it along, or use the button to start or finish a whole ticket. You can
filter by station (kitchen, bar, dessert) and mark a dish "unavailable" so it
disappears from the till and the guest menu instantly.

### Reservations
Bookings for today, this week, or any date. Add one yourself or let guests book
from your public page. Confirm a request, assign a table, and "seat" a party
when they arrive.

### Menu
Your dishes. Add or edit items — name, photo, price, description, options,
whether it's vegetarian or spicy. Each dish can have a **recipe** (which
ingredients and how much) so that selling it automatically takes stock off the
shelf. You also manage categories here.

### Inventory
Your stock. See what's running low, record deliveries, log waste, do a stock
count, and keep supplier details. A "purchase list" suggests what to reorder.
Every change is logged, and sales deduct ingredients automatically through
recipes.

### Customers & Loyalty
Your guests. Profiles with visit history, favourite dishes, birthdays and
loyalty points. Group them (VIP, regulars, new, lapsed) to know who's who.

### Staff & Shifts
Your team. Add people and give each a role (see below). Staff clock in and out,
and the timesheet totals their hours and wage cost.

### Promotions
Coupon codes — a percentage or a fixed amount off, with a minimum spend, a
usage limit and an expiry date.

### Expenses
Day-to-day costs (rent, supplies, utilities, wages…). These feed into the
profit report.

### Reports & Analytics
The numbers that matter:
- **Profit & Loss** — sales, food cost, labour cost and real profit.
- **Menu engineering** — which dishes are Stars, which are Dogs, and what to do.
- **Staff** — who sells the most.
- **Payments** — card vs cash vs UPI.
- **Busy times** — a weekday-by-hour heatmap.
Export any of it to a spreadsheet, or print it.

### Guest Feedback
Star ratings and comments guests leave after their meal.

### Activity Log
A record of every sensitive action — voids, refunds, discounts, price changes,
logins — so nothing happens without a trail.

### Settings
Your restaurant's details, tax and service rates, loyalty rules, receipt
footer, guest links and QR codes, and a full data backup.

---

## Who can do what (staff roles)

Each staff member has one role. The system enforces it — people only see what
their job needs.

| Role | Can do |
|------|--------|
| **Owner** | Everything, including settings. |
| **Manager** | Runs the floor: menu, stock, staff, reports, discounts, voids. |
| **Cashier** | Till, payments, discounts, reservations, expenses. |
| **Server / waiter** | Takes orders, tables, reservations. |
| **Chef** | Kitchen display, inventory, mark dishes unavailable. |

---

## The admin console (`/admin`)

This is for **you**, the owner of the platform — separate from any one
restaurant. From here you can:

- **Create a restaurant account** for someone and hand them the login.
- **Give free access** — set a restaurant to "Complimentary (Free)" for a
  month, a year, or for life.
- **Change plans**, extend access, set a staff limit.
- **Suspend or reactivate** a restaurant, or **reset the owner's password**.
- **Open a restaurant as its owner** to help with support (this is logged, and
  shown with a banner).
- See platform-wide numbers: how many restaurants, how active they are,
  estimated monthly revenue.
- Add more admins.

First-run admin login: `admin@restaurantos.app` / `Admin@12345`
(change it under **Admins** straight away). Forgot it? Run `npm run reset-admin`.

---

## The guest menu (QR ordering)

Put a table's QR code on the table. A guest scans it and, on their own phone,
can:
- browse the full menu with photos,
- order straight from the table,
- track their order as the kitchen cooks it,
- call a server, ask for the bill or ask for water,
- book a table or leave a review.

Orders from the table land on the kitchen display and the till like any other,
marked as a QR order.

---

## Is it secure?

Yes — and it's tested. Alongside 36 checks that confirm the features work,
there are **44 security checks** (`npm run test:security`) based on the OWASP
Web Security Testing Guide. They confirm, among other things, that:

- passwords are stored scrambled (hashed), never in plain text;
- one restaurant can never see or change another's data;
- staff can't do things above their role, and can't promote themselves;
- prices, discounts and loyalty points can't be faked from the browser — the
  server always decides the real total;
- sign-in is rate-limited against guessing, and sign-in errors don't reveal
  whether an email exists;
- changing a password signs out the old sessions;
- the usual web attacks (SQL injection, cross-site scripting, clickjacking,
  cross-site request forgery) are blocked.

Run everything yourself:

```
npm test              # 36 feature checks
npm run test:security # 44 security checks
```

---

## Quick start recap

```
cd restaurant-os
npm install
npm start
```
Then open http://localhost:3000 and sign in with `owner@demo.com` / `demo1234`.
To wipe the demo and start fresh: `npm run reset`.
