'use strict';
// Seeds: platform super admin, defaults for new restaurants, and a rich demo restaurant.
const { all, get, run, insert, tx } = require('./db');

const MENU = [
  { cat: 'Starters', icon: 'salad', station: 'kitchen', items: [
    ['Burrata & Heirloom Tomato', 'Creamy burrata, heirloom tomatoes, basil oil, aged balsamic', 14, 4.5, 1, 0, 0, 'burrata'],
    ['Salmon Tartare', 'Hand-cut salmon, avocado, salmon roe, citrus dressing', 16, 6.1, 0, 0, 1, 'salmon-tartare'],
    ['Chicken Caesar Salad', 'Grilled chicken, cos lettuce, parmesan, sourdough croutons', 13, 3.9, 0, 0, 0, 'caesar-salad'],
    ['Steamed Dumplings', 'Pork and chive dumplings with black vinegar and chilli oil', 12, 3.2, 0, 0, 1, 'dumplings'],
    ['Crispy Samosas', 'Spiced potato and pea, mint and tamarind chutneys', 9, 2.1, 1, 1, 0, 'samosas'],
  ] },
  { cat: 'Mains', icon: 'cloche', station: 'kitchen', items: [
    ['Wagyu Steak Frites', 'Grilled wagyu sirloin, hand-cut fries, peppercorn butter', 48, 19, 0, 0, 1, 'steak-frites'],
    ['Pan-Seared Salmon', 'Atlantic salmon, crushed potatoes, salsa verde, greens', 29, 10.5, 0, 0, 1, 'salmon'],
    ['Tagliatelle Bolognese', 'Fresh egg pasta, slow-cooked beef and pork ragù, parmesan', 24, 6.4, 0, 0, 1, 'bolognese'],
    ['Seafood Linguine', 'Tiger prawns, cherry tomato, chilli, garlic, parsley', 34, 13.5, 0, 1, 0, 'seafood-linguine'],
    ['Spaghetti Carbonara', 'Guanciale, egg yolk, pecorino, black pepper', 22, 5.2, 0, 0, 0, 'carbonara'],
    ['Butter Chicken', 'Charred chicken thigh in tomato butter sauce, basmati rice', 23, 6.8, 0, 1, 0, 'butter-chicken'],
    ['Smoked Short Ribs', 'Twelve-hour smoked beef ribs, pickles, house barbecue sauce', 36, 14.2, 0, 0, 0, 'short-ribs'],
    ['Wagyu Burger', 'Double patty, aged cheddar, house sauce, brioche bun', 21, 7.4, 0, 0, 1, 'burger'],
  ] },
  { cat: 'Pizza', icon: 'pizza', station: 'kitchen', items: [
    ['Margherita', 'San Marzano tomato, fior di latte, basil', 16, 3.6, 1, 0, 1, 'margherita'],
    ['Pepperoni', 'Spicy pepperoni, mozzarella, chilli honey', 19, 4.8, 0, 1, 0, 'pepperoni'],
    ['Supreme', 'Salami, peppers, olives, mushrooms, red onion', 21, 5.6, 0, 0, 0, 'supreme'],
    ['Garden Pizza', 'Roasted peppers, courgette, red onion, rocket', 18, 4.1, 1, 0, 0, 'garden-pizza'],
  ] },
  { cat: 'Desserts', icon: 'cake', station: 'dessert', items: [
    ['Tiramisu', 'Mascarpone, espresso-soaked savoiardi, cocoa', 11, 2.4, 1, 0, 1, 'tiramisu'],
    ['Chocolate Brownie', 'Warm dark chocolate brownie, salted caramel', 10, 2.2, 1, 0, 0, 'brownie'],
    ['Raspberry Mousse Cake', 'Pistachio sponge, raspberry mousse, fresh berries', 12, 2.9, 1, 0, 0, 'mousse-cake'],
    ['Buttermilk Pancakes', 'Stack of three, maple syrup, whipped butter', 11, 1.8, 1, 0, 0, 'pancakes'],
  ] },
  { cat: 'Drinks', icon: 'cup', station: 'bar', items: [
    ['Old Fashioned', 'Bourbon, demerara, aromatic bitters, orange', 15, 3.5, 1, 0, 1, 'old-fashioned'],
    ['Negroni', 'Gin, Campari, sweet vermouth', 14, 3.3, 1, 0, 0, 'negroni'],
    ['Fresh Mojito', 'White rum, lime, mint, soda', 12, 2.6, 1, 0, 1, 'mojito'],
    ['Strawberry Cooler', 'Strawberry, lime and soda. Alcohol-free', 8, 1.4, 1, 0, 0, 'strawberry-cooler'],
    ['Fresh Orange Juice', 'Squeezed to order', 6, 1.2, 1, 0, 0, 'orange-juice'],
    ['Flat White', 'Double ristretto, steamed milk', 5, 0.8, 1, 0, 0, 'flat-white'],
  ] },
];

const MODS = {
  'Wagyu Steak Frites': [{ name: 'Rare', price: 0 }, { name: 'Medium', price: 0 }, { name: 'Well done', price: 0 }, { name: 'Peppercorn sauce', price: 3 }, { name: 'Truffle fries', price: 5 }],
  'Wagyu Burger': [{ name: 'Add bacon', price: 3 }, { name: 'Extra patty', price: 6 }, { name: 'Gluten-free bun', price: 2 }],
  'Margherita': [{ name: 'Extra cheese', price: 2.5 }, { name: 'Gluten-free base', price: 3 }, { name: 'Add prosciutto', price: 4 }],
  'Pepperoni': [{ name: 'Extra spicy', price: 0 }, { name: 'Extra cheese', price: 2.5 }],
  'Flat White': [{ name: 'Oat milk', price: 0.8 }, { name: 'Extra shot', price: 1 }, { name: 'Decaf', price: 0 }],
  'Pan-Seared Salmon': [{ name: 'No salsa verde', price: 0 }, { name: 'Add prawns', price: 7 }],
  'Old Fashioned': [{ name: 'Premium bourbon', price: 4 }],
};

const INVENTORY = [
  ['Wagyu beef', 'kg', 18, 5, 85], ['Beef mince', 'kg', 12, 4, 14], ['Short ribs', 'kg', 9, 4, 22], ['Salmon fillet', 'kg', 14, 4, 28],
  ['Prawns', 'kg', 7, 3, 24], ['Chicken thigh', 'kg', 11, 4, 9], ['Fresh pasta', 'kg', 15, 5, 6], ['Pizza dough', 'pcs', 60, 20, 0.6],
  ['Mozzarella', 'kg', 9, 4, 12], ['Tomato sauce', 'L', 20, 5, 3], ['Burrata', 'pcs', 10, 6, 3.5], ['Mascarpone', 'kg', 6, 2, 9],
  ['Coffee beans', 'kg', 7, 2, 24], ['Milk', 'L', 30, 10, 1.2], ['Gin', 'L', 4, 2, 32], ['Bourbon', 'L', 2, 2, 38], ['White rum', 'L', 5, 2, 22],
  ['Limes', 'kg', 6, 3, 4], ['Oranges', 'kg', 3, 4, 2.5], ['Potatoes', 'kg', 50, 15, 1], ['Flour', 'kg', 40, 10, 1.1], ['Basmati rice', 'kg', 20, 5, 3],
];
const RECIPES = {
  'Wagyu Steak Frites': [['Wagyu beef', 0.3], ['Potatoes', 0.25]],
  'Wagyu Burger': [['Wagyu beef', 0.22], ['Potatoes', 0.15]],
  'Pan-Seared Salmon': [['Salmon fillet', 0.22], ['Potatoes', 0.15]],
  'Salmon Tartare': [['Salmon fillet', 0.1]],
  'Tagliatelle Bolognese': [['Fresh pasta', 0.16], ['Beef mince', 0.12], ['Tomato sauce', 0.1]],
  'Seafood Linguine': [['Fresh pasta', 0.16], ['Prawns', 0.15], ['Tomato sauce', 0.08]],
  'Spaghetti Carbonara': [['Fresh pasta', 0.16]],
  'Butter Chicken': [['Chicken thigh', 0.25], ['Basmati rice', 0.12], ['Tomato sauce', 0.1]],
  'Chicken Caesar Salad': [['Chicken thigh', 0.12]],
  'Smoked Short Ribs': [['Short ribs', 0.45]],
  'Burrata & Heirloom Tomato': [['Burrata', 1]],
  'Margherita': [['Pizza dough', 1], ['Mozzarella', 0.12], ['Tomato sauce', 0.08]],
  'Pepperoni': [['Pizza dough', 1], ['Mozzarella', 0.12], ['Tomato sauce', 0.08]],
  'Supreme': [['Pizza dough', 1], ['Mozzarella', 0.12], ['Tomato sauce', 0.08]],
  'Garden Pizza': [['Pizza dough', 1], ['Mozzarella', 0.1], ['Tomato sauce', 0.08]],
  'Tiramisu': [['Mascarpone', 0.08], ['Coffee beans', 0.01]],
  'Buttermilk Pancakes': [['Flour', 0.12], ['Milk', 0.15]],
  'Old Fashioned': [['Bourbon', 0.06]],
  'Negroni': [['Gin', 0.03]],
  'Fresh Mojito': [['White rum', 0.05], ['Limes', 0.06]],
  'Fresh Orange Juice': [['Oranges', 0.4]],
  'Flat White': [['Coffee beans', 0.018], ['Milk', 0.2]],
};

function seedRestaurantDefaults(rid, { full = true } = {}) {
  tx(() => {
    const itemIds = {};
    MENU.forEach((c, ci) => {
      const cid = insert('categories', { restaurant_id: rid, name: c.cat, icon: c.icon, station: c.station, sort: ci });
      if (!full) return;
      c.items.forEach(([name, description, price, cost, veg, spicy, popular, img], ii) => {
        itemIds[name] = insert('menu_items', {
          restaurant_id: rid, category_id: cid, name, description, price, cost, veg, spicy, popular, sort: ii, image: img ? `/img/menu/${img}.jpg` : '',
          prep_time: c.station === 'bar' ? 4 : 8 + (ii % 4) * 4, modifiers: JSON.stringify(MODS[name] || []),
        });
      });
    });
    const areas = [['Main Hall', 8, 4], ['Terrace', 4, 2], ['Private Room', 2, 8], ['Bar', 4, 2]];
    let n = 1;
    areas.forEach(([area, count, seats], ai) => {
      for (let i = 0; i < count; i++) {
        insert('tables', {
          restaurant_id: rid, name: area === 'Bar' ? `B${i + 1}` : area === 'Terrace' ? `T${i + 1}` : area === 'Private Room' ? `P${i + 1}` : `${n++}`,
          seats: area === 'Main Hall' ? [2, 4, 4, 6][i % 4] : seats, area, shape: seats >= 6 ? 'rect' : i % 3 === 0 ? 'round' : 'square',
          x: (i % 4) * 150 + 30, y: Math.floor(i / 4) * 140 + 30 + ai * 0,
        });
      }
    });
    if (!full) return;
    const sup1 = insert('suppliers', { restaurant_id: rid, name: 'Prime Meats Co.', contact: 'Marco Bellini', phone: '+1 555 0101', email: 'orders@primemeats.example' });
    const sup2 = insert('suppliers', { restaurant_id: rid, name: 'Ocean Fresh Seafood', contact: 'Ana Ruiz', phone: '+1 555 0144', email: 'sales@oceanfresh.example' });
    const sup3 = insert('suppliers', { restaurant_id: rid, name: 'Green Valley Produce', contact: 'Sam Lee', phone: '+1 555 0177', email: 'hello@greenvalley.example' });
    const invIds = {};
    INVENTORY.forEach(([name, unit, qty, min_qty, cost_per_unit], i) => {
      const supplier_id = /beef|ribs|chicken/i.test(name) ? sup1 : /salmon|prawn/i.test(name) ? sup2 : i % 2 ? sup3 : null;
      invIds[name] = insert('inventory', { restaurant_id: rid, name, unit, qty, min_qty, cost_per_unit, supplier_id });
    });
    for (const [item, rows] of Object.entries(RECIPES)) {
      for (const [inv, qty] of rows) if (itemIds[item] && invIds[inv]) insert('recipes', { restaurant_id: rid, menu_item_id: itemIds[item], inventory_id: invIds[inv], qty });
    }
    insert('coupons', { restaurant_id: rid, code: 'WELCOME10', description: '10% off for new guests', type: 'percent', value: 10, min_order: 20 });
    insert('coupons', { restaurant_id: rid, code: 'DATENIGHT', description: '$15 off orders over $80', type: 'fixed', value: 15, min_order: 80 });
  });
}

// ---- demo history ---------------------------------------------------------
function rand(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
const fmt = (d) => d.toISOString().slice(0, 19).replace('T', ' ');

function seedDemoHistory(rid, staffIds) {
  const items = all('SELECT m.*, c.station FROM menu_items m JOIN categories c ON c.id=m.category_id WHERE m.restaurant_id = ?', rid);
  const tables = all('SELECT * FROM tables WHERE restaurant_id = ?', rid);
  const names = ['Olivia Martin', 'Liam Chen', 'Emma Rossi', 'Noah Patel', 'Ava Johnson', 'Lucas Silva', 'Mia Novak', 'Ethan Brooks', 'Sophia Kim', 'James Carter', 'Isabella Moreau', 'Henry Walsh', 'Amelia Khan', 'Leo Fischer', 'Chloe Dubois'];
  const custIds = names.map((name, i) => insert('customers', {
    restaurant_id: rid, name, phone: `+1 555 ${String(2000 + i * 37).padStart(4, '0')}`, email: name.toLowerCase().replace(' ', '.') + '@mail.example',
    tags: i % 4 === 0 ? 'VIP' : i % 5 === 0 ? 'Regular' : '', birthday: `19${rand(70, 99)}-${String(rand(1, 12)).padStart(2, '0')}-${String(rand(1, 28)).padStart(2, '0')}`,
  }));
  const popular = items.filter((i) => i.popular);
  let number = 1000;
  tx(() => {
    for (let day = 45; day >= 0; day--) {
      const base = new Date(); base.setUTCDate(base.getUTCDate() - day);
      const dow = base.getUTCDay();
      const count = rand(14, 22) + (dow === 5 || dow === 6 ? rand(8, 14) : 0) + Math.round((45 - day) / 6);
      for (let k = 0; k < (day === 0 ? 9 : count); k++) {
        const hour = pick([12, 12, 13, 13, 13, 14, 18, 19, 19, 20, 20, 20, 21, 21, 22]);
        const created = new Date(base); created.setUTCHours(hour, rand(0, 59), rand(0, 59));
        if (created > new Date()) created.setTime(Date.now() - rand(5, 120) * 60000);
        const type = pick(['dine_in', 'dine_in', 'dine_in', 'dine_in', 'takeaway', 'delivery']);
        const cust = Math.random() < 0.45 ? pick(custIds) : null;
        const table = type === 'dine_in' ? pick(tables) : null;
        const oid = insert('orders', {
          restaurant_id: rid, number: ++number, type, source: Math.random() < 0.12 ? 'qr' : 'pos', table_id: table?.id, customer_id: cust,
          guests: type === 'dine_in' ? rand(1, 6) : 1, status: 'completed', user_id: pick(staffIds), created_at: fmt(created),
          closed_at: fmt(new Date(created.getTime() + rand(25, 95) * 60000)),
        });
        let subtotal = 0, cost = 0;
        const lines = rand(2, 6);
        for (let l = 0; l < lines; l++) {
          const m = Math.random() < 0.5 ? pick(popular) : pick(items);
          const qty = Math.random() < 0.2 ? 2 : 1;
          insert('order_items', { order_id: oid, menu_item_id: m.id, name: m.name, price: m.price, cost: m.cost, qty, station: m.station, status: 'served', created_at: fmt(created) });
          subtotal += m.price * qty; cost += m.cost * qty;
        }
        const discount = Math.random() < 0.08 ? Math.round(subtotal * 0.1 * 100) / 100 : 0;
        const tax = Math.round((subtotal - discount) * 0.08 * 100) / 100;
        const service = type === 'dine_in' ? Math.round((subtotal - discount) * 0.05 * 100) / 100 : 0;
        const delivery_fee = type === 'delivery' ? 3 : 0;
        const tip = Math.random() < 0.4 ? rand(2, 12) : 0;
        const total = Math.round((subtotal - discount + tax + service + delivery_fee + tip) * 100) / 100;
        run('UPDATE orders SET subtotal=?, discount=?, tax=?, service=?, delivery_fee=?, tip=?, total=?, paid=?, cost=? WHERE id=?',
          subtotal, discount, tax, service, delivery_fee, tip, total, total, cost, oid);
        insert('payments', { restaurant_id: rid, order_id: oid, method: pick(['card', 'card', 'card', 'cash', 'upi', 'wallet']), amount: total, created_at: fmt(created) });
        if (cust) run("UPDATE customers SET visits = visits + 1, total_spent = total_spent + ?, points = points + ?, last_visit = ? WHERE id = ?", total, Math.floor(total / 10), fmt(created), cust);
        if (Math.random() < 0.18) {
          const rating = pick([5, 5, 5, 4, 4, 4, 3, 5, 2]);
          insert('feedback', { restaurant_id: rid, order_id: oid, name: cust ? names[custIds.indexOf(cust)] : null, rating, food: Math.min(5, rating + rand(0, 1)), service: rating, ambience: Math.max(1, rating - rand(0, 1)),
            comment: pick(['Absolutely loved the steak frites.', 'Great service, will come back.', 'Tiramisu was heavenly.', 'A bit slow tonight but food was excellent.', 'Perfect date night spot.', 'Cocktails are top notch.', '', '', 'Lovely terrace seating.']), created_at: fmt(created) });
        }
      }
      // expenses
      if (day % 7 === 0) insert('expenses', { restaurant_id: rid, category: 'Supplies', amount: rand(600, 1400), note: 'Weekly produce & meat order', date: base.toISOString().slice(0, 10) });
      if (day % 15 === 0) insert('expenses', { restaurant_id: rid, category: 'Utilities', amount: rand(300, 700), note: 'Electricity & gas', date: base.toISOString().slice(0, 10) });
      if (day === 30 || day === 0) insert('expenses', { restaurant_id: rid, category: 'Rent', amount: 4500, note: 'Monthly rent', date: base.toISOString().slice(0, 10) });
      if (day % 10 === 3) insert('expenses', { restaurant_id: rid, category: 'Marketing', amount: rand(100, 400), note: 'Social media ads', date: base.toISOString().slice(0, 10) });
      // shifts
      if (day <= 14) for (const uid of staffIds) {
        if (Math.random() < 0.25) continue;
        const ci = new Date(base); ci.setUTCHours(pick([10, 11, 16]), rand(0, 20));
        const co = new Date(ci.getTime() + rand(6, 9) * 3600000);
        insert('shifts', { restaurant_id: rid, user_id: uid, clock_in: fmt(ci), clock_out: day === 0 ? null : fmt(co) });
      }
    }
    // upcoming reservations
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today); d.setDate(d.getDate() + rand(0, 6));
      insert('reservations', {
        restaurant_id: rid, name: pick(names), phone: `+1 555 ${rand(1000, 9999)}`, party_size: rand(2, 8), date: d.toISOString().slice(0, 10),
        time: pick(['12:30', '13:00', '18:30', '19:00', '19:30', '20:00', '20:30']), table_id: pick(tables).id,
        status: pick(['confirmed', 'confirmed', 'pending']), source: pick(['staff', 'online', 'phone']), notes: pick(['', 'Anniversary 🎉', 'Window seat please', 'Nut allergy', '']),
      });
    }
  });
  // A few live open orders so POS / KDS look alive
  const { createOrder } = require('./orders');
  const live = tables.filter((t) => t.area === 'Main Hall').slice(0, 4);
  live.forEach((t, i) => {
    const picks = [...new Set([pick(popular).id, pick(items).id, pick(items).id, pick(items).id])].slice(0, 3);
    const o = createOrder(rid, { type: 'dine_in', table_id: t.id, guests: rand(2, 4), items: picks.map((id, k) => ({ menu_item_id: id, qty: k === 1 ? rand(1, 2) : 1 })) }, staffIds[0]);
    if (i % 2) run("UPDATE order_items SET status = 'preparing' WHERE order_id = ? AND id = (SELECT MIN(id) FROM order_items WHERE order_id = ?)", o.id, o.id);
    const ago = `-${[4, 13, 22, 7][i] || 3} minutes`;
    run("UPDATE orders SET created_at = datetime('now', ?) WHERE id = ?", ago, o.id);
    run("UPDATE order_items SET created_at = datetime('now', ?) WHERE order_id = ?", ago, o.id);
  });
  createOrder(rid, { type: 'takeaway', customer_name: 'Walk-in', items: [{ menu_item_id: popular[0].id, qty: 2 }] }, staffIds[0]);
  run("UPDATE tables SET status = 'reserved' WHERE restaurant_id = ? AND name IN ('T1','P1')", rid);
}

function seedPlatform() {
  const { hashPassword } = require('./auth');
  const adminEmail = process.env.SUPERADMIN_EMAIL || 'admin@restaurantos.app';
  if (!get("SELECT id FROM users WHERE role = 'superadmin'")) {
    insert('users', { name: 'Platform Admin', email: adminEmail, password_hash: hashPassword(process.env.SUPERADMIN_PASSWORD || 'Admin@12345'), role: 'superadmin' });
    console.log(`\n  ✔ Super admin created: ${adminEmail} / ${process.env.SUPERADMIN_PASSWORD ? '(from SUPERADMIN_PASSWORD)' : 'Admin@12345'}  ← change this after first login!\n`);
  }
  if (process.env.SEED_DEMO !== 'false' && !get('SELECT id FROM restaurants LIMIT 1')) {
    const rid = insert('restaurants', {
      name: 'La Maison Bistro', slug: 'demo', email: 'hello@lamaison.example', phone: '+1 555 0100', address: '221 Harbour Street, San Francisco, CA',
      currency: 'USD', tax_rate: 8, service_rate: 5, plan: 'pro', expires_at: null,
      settings: JSON.stringify({ receipt_footer: 'Merci! Follow us @lamaisonbistro', loyalty_rate: 1, point_value: 0.1, delivery_fee: 3, accept_qr_orders: true, accept_online_reservations: true, accent: '#e2a03f' }),
    });
    seedRestaurantDefaults(rid);
    const staff = [
      ['Sophie Laurent', 'owner@demo.com', 'owner', '1111'], ['Daniel Brooks', 'manager@demo.com', 'manager', '2222'],
      ['Priya Sharma', 'cashier@demo.com', 'cashier', '3333'], ['Marcus Reed', 'waiter@demo.com', 'waiter', '4444'],
      ['Chef Antoine', 'chef@demo.com', 'chef', '5555'],
    ];
    const ids = staff.map(([name, email, role, pin]) => insert('users', {
      restaurant_id: rid, name, email, role, password_hash: hashPassword('demo1234'), pin: hashPassword(pin), hourly_rate: { owner: 0, manager: 28, cashier: 18, waiter: 16, chef: 32 }[role],
    }));
    seedDemoHistory(rid, ids.slice(1));
    console.log('  ✔ Demo restaurant seeded (code "demo"): owner@demo.com / demo1234  (PINs 1111–5555)\n');
  }
}

module.exports = { seedRestaurantDefaults, seedPlatform };
