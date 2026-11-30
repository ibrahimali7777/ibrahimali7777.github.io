# Al Rahmat Restaurant: setup guide

How to put RestaurantOS into a real restaurant, give it free access, and test it with real staff and real orders.

---

## 1. First, understand the two versions

| | **Website demo** (rslimited.me/ros) | **Real system** (the `restaurant-os` folder) |
|---|---|---|
| Where data is saved | Only inside one browser on one phone | In a database on the restaurant's computer |
| Waiter's phone sees the cashier's orders? | **No** | **Yes, live** |
| Kitchen screen gets orders? | **No** (only on the same device) | **Yes, instantly, with sound** |
| Use it for | Showing people what it looks like | Running Al Rahmat |

**So for your friend's restaurant you must run the real system.** The website demo is only for showing.

---

## 2. What you need at the restaurant

- **One computer that stays on during opening hours**: the counter PC or a laptop (Windows 10/11 is fine). This is the "server". All data lives here.
- **The restaurant's Wi-Fi router.** Every phone/tablet must be on this Wi-Fi.
- **Phones or tablets** for waiters and one for the kitchen (an old Android phone or tablet works).
- Optional: a receipt printer connected to the counter PC.

The internet can go down and the system keeps working, because everything runs over the restaurant's own Wi-Fi.

---

## 3. Install it on the restaurant computer (one time, about 15 minutes)

1. Install **Node.js 22 LTS** from **nodejs.org** (choose "LTS", click Next on every screen).
2. Download the code:
    `https://github.com/ibrahimali7777/ibrahimali7777.github.io/archive/refs/heads/ccr-69f5b049-th11nf.zip`
    Unzip it and move the **`restaurant-os`** folder to `C:\RestaurantOS`.
3. Open the folder, click the address bar, type `powershell`, press Enter.
4. Type these, one at a time:
    ```
    npm install
    npm start
    ```
5. If Windows Firewall asks, tick **Private networks** and click **Allow**.
6. The window prints something like:
    ```
    📱 On phones/tablets connected to the same Wi-Fi, open:
        http://192.168.1.5:3000/login
    ```
    **Write that address down.** That is what waiters and the kitchen open on their phones.
7. Keep this PowerShell window open. Closing it turns the system off.

**Make it reliable:**

- Windows **Settings → System → Power → Sleep: Never** (when plugged in).
- In the Wi-Fi router's settings, give this PC a **fixed IP / DHCP reservation**, so the address does not change tomorrow.
- Each morning: open PowerShell in the folder and run `npm start`.

---

## 4. Lock down YOUR admin account first (important)

The default admin password `Admin@12345` is public (it is printed in the guide and on the demo). Before anything else, close the server window (Ctrl + C) and run:

```
npm run reset-admin -- YourOwnStrongPassword your@email.com
npm start
```

Now only you can open the **Admin console** (`/admin`), where you control all restaurants.

---

## 5. Create Al Rahmat's account with free access

1. On the PC open **http://localhost:3000/admin** and sign in with your new admin login.
2. Click **New restaurant** (or **Grant free access**) and fill in:

| Field | What to type |
|---|---|
| Restaurant name | **Al Rahmat Restaurant** |
| Owner name | Your friend's name |
| Owner email | Your friend's email (this is his login) |
| Password | At least 8 characters; give it to him privately |
| Plan | **Free** |
| Access duration | **Lifetime** (or 3 months if you want a fixed test period) |
| Currency | **PKR** |
| Pre-fill sample menu | **Untick** (you will enter his real menu) |

3. Save. The system creates:

    - Restaurant code **`al-rahmat-restaurant`** (staff type this when signing in with a PIN)
    - 18 starter tables and 5 starter categories, which you rename or delete in step 6.

Later you can change his plan, extend or pause access from **Admin → Restaurants → Manage**.

---

## 6. Set up the restaurant (do it with your friend, about 1 to 2 hours)

Sign in at `http://localhost:3000/login` with **his** owner email and password. Go in this order:

### a) Settings

- Phone, address, **tax rate** and **service charge** as your friend actually charges (ask his accountant which sales tax applies; put 0 if he does not charge one).
- **Delivery fee** in rupees, **receipt footer** (e.g. "Shukriya! Phir tashreef layein"), Wi-Fi name for guests.

### b) Menu → Categories
Delete the starter ones and make his real ones, for example: *Karahi, Handi, BBQ, Rice, Naan & Roti, Salads & Raita, Drinks, Desserts.*

### c) Menu → Add item (one per dish)

- **Name** (e.g. Chicken Karahi), **Category**, **Price** in PKR.
- **Dish photo → Upload photo**: take the picture with your phone and upload it directly. It is shrunk automatically.
- **Modifiers & add-ons** for Half / Full, extra raita, extra naan, and so on, each with its own price.
- **Food cost** (optional) shows profit margin per dish in Reports.

Tip: entering the menu is quicker on a laptop. Do it once and you are done.

### d) Floor & Tables
Rename the starter tables to his real ones (e.g. *Family Hall 1-10, Roof 1-6, Outdoor 1-4*), delete the extras, then **Edit layout** to drag them where they really are.

### e) Staff & Shifts → Add team member
Add each person with the right **role**:

| Role | Can do |
|---|---|
| Owner | Everything |
| Manager | Menu, stock, staff, reports, discounts, cancel orders |
| Cashier | Billing, payments, discounts, expenses |
| Waiter | Take orders, tables, reservations |
| Chef | Kitchen screen, mark items finished, stock |

Give each one a **4-digit PIN** (each PIN must be different; the system blocks duplicates).

### f) Inventory (optional, after the first week)
Add stock items (chicken kg, mutton kg, rice kg, oil L) and link them to dishes (**Recipe**). Stock then goes down automatically as orders are sold, and you get low-stock alerts.

### g) Guest QR menu (optional)
Floor & Tables → a table → **Table QR code**. Print and stick it on the table. Guests scan and order to the kitchen. With the PC setup, guests must be connected to the restaurant Wi-Fi.

---

## 7. Daily use: which device does what

| Who | Device | Opens | Signs in with |
|---|---|---|---|
| Cashier | Counter PC | `http://localhost:3000/login` → **Point of Sale** | Email, or **Staff PIN** |
| Waiters | Their phones | `http://<PC address>:3000/login` → **Staff PIN** tab | Code `al-rahmat-restaurant` + their PIN |
| Kitchen | Tablet / old phone on the wall | Same address → **Kitchen Display**, tap **Sound on** | Chef PIN |
| Owner | His phone (on the Wi-Fi) | Same address → **Dashboard / Reports** | His email |

**One order, start to finish:**
waiter picks the table → adds dishes → **Send** → it appears on the kitchen screen with a sound → chef taps **Start cooking**, then **Mark ready** → waiter serves → cashier opens the table's check → **Take payment** (cash / card / JazzCash or Easypaisa via "UPI / QR") → print the bill.

Staff tap **Clock in** when they arrive and **Clock out** when they leave; hours appear under Staff → Timesheets.

---

## 8. How to test it properly (first 2 weeks)

**Week 1: run it alongside his current system** (paper or old POS). Don't remove the old way yet.
Every night compare **Reports → today's total** with the cash in the drawer.

Test these on purpose, and note anything wrong:

- [ ] Order from a waiter's phone reaches the kitchen in under 2 seconds
- [ ] Adding items to a table that already has an open order
- [ ] Discount and coupon; cancelling an item (needs manager/owner)
- [ ] Takeaway and delivery orders
- [ ] Bill print from the counter PC
- [ ] End-of-day report matches the cash
- [ ] **Power cut test:** switch the PC off and on, run `npm start`. All orders must still be there.
- [ ] A waiter tries to open Reports: it must be blocked

**Activity Log** shows who did what and when, which helps a lot when something looks wrong.

Write down each problem as: *what you did → what you expected → what happened* (a screenshot helps), then send it to me and I'll fix it.

**Week 2:** if totals match every night, switch fully to RestaurantOS.

---

## 9. Backups: do not skip this

All of Al Rahmat's data is in **`C:\RestaurantOS\data`** (`restaurant.db`, `secret.key`, `uploads` photos).

- **Every night after closing:** close the server window, copy the whole `data` folder to a USB stick or Google Drive (name it with the date).
- **Never run `npm run reset`**. It deletes everything and loads the demo again.
- Never delete `secret.key`, or everyone gets signed out and cannot log in.

---

## 10. Updating the software later

1. Close the server window and back up the `data` folder.
2. Download the new ZIP and replace every file **except the `data` folder**.
3. Run `npm install`, then `npm start`.

---

## 11. Later: put it online (when you are ready)

Once testing goes well and the owner wants to see sales from home, or guests should order on mobile data, move it from the PC to a small cloud server with a web address (for example `alrahmat.rslimited.me`) and HTTPS. The project already includes a `Dockerfile` for this. Ask me when you get there and I'll set it up step by step.

---

## 12. Quick fixes

| Problem | Fix |
|---|---|
| Phones can't open the address | Same Wi-Fi as the PC? Server window still open? Firewall allowed? Did the PC's IP change? (see step 3) |
| "Can't reach the server" on login | The PowerShell window was closed: run `npm start` again |
| Kitchen gets no sound | Tap **Sound on** on the kitchen screen once after opening it |
| Forgot owner password | Admin console → Restaurants → **Manage** → **Open restaurant as owner (support)** → Staff & Shifts → edit the owner → **New password** |
| Change admin password | Admin console → **Admins** → **Change my password** |
| Forgot admin password | Close the server window, run `npm run reset-admin -- NewPassword`, then `npm start` |
| Staff PIN "ambiguous" or refused | Every staff member needs a different PIN |
