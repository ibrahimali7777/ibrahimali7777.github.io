'use strict';
// Reset (or create) the platform admin login from the terminal.
//   npm run reset-admin                      -> admin@restaurantos.app / Admin@12345
//   npm run reset-admin -- MyNewPass123      -> same email, your password
//   npm run reset-admin -- MyNewPass123 me@example.com
const { get, run, insert } = require('../src/db');
const { hashPassword } = require('../src/auth');

const password = process.argv[2] || 'Admin@12345';
if (password.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1); }
const email = process.argv[3] || get("SELECT email FROM users WHERE role = 'superadmin' ORDER BY id LIMIT 1")?.email || 'admin@restaurantos.app';

const existing = get('SELECT * FROM users WHERE email = ?', email);
if (existing && existing.role !== 'superadmin') {
  console.error(`${email} belongs to a restaurant staff account, not an admin. Choose another email.`);
  process.exit(1);
}
if (existing) {
  run('UPDATE users SET password_hash = ?, active = 1, token_version = token_version + 1 WHERE id = ?', hashPassword(password), existing.id);
} else {
  insert('users', { name: 'Platform Admin', email, password_hash: hashPassword(password), role: 'superadmin' });
}
console.log(`\n  Admin login reset.\n    Email:    ${email}\n    Password: ${password}\n\n  If the server is running, restart it (Ctrl + C, then npm start) to clear any sign-in lockout.\n`);
