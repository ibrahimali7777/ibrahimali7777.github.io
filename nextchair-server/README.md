# NextChair server

The NextChair website (`/salon/`) works on its own as a demo, but then the queue only lives in one browser.
This small server makes it real:

- **One shared live queue.** Customers' phones, the salon desk and the shop TV all see the same line.
- **Push notifications.** A customer's phone buzzes when they're nearly up and again when it's their turn, even when the app is closed.
- **A desk password**, so only the salon can serve, reorder or remove customers.

It runs on Cloudflare's **free** Workers plan. Notifications go through the browser makers' push services (Google, Apple, Mozilla, Microsoft), which are also free. You don't need a credit card, WhatsApp or any paid service.

## Set it up (about 10 minutes, once)

You need a computer with [Node.js](https://nodejs.org) installed, and a free [Cloudflare account](https://dash.cloudflare.com/sign-up).

1. Open a terminal in this `nextchair-server` folder and install the Cloudflare tool:

   ```sh
   npm install
   npx wrangler login
   ```

   A browser window opens; allow access to your Cloudflare account.

2. Make the notification keys:

   ```sh
   npm run keys
   ```

   - Copy the **public key** into `wrangler.toml`, on the `VAPID_PUBLIC_KEY = ""` line.
   - Save the **private key** on Cloudflare (paste it when asked):

     ```sh
     npx wrangler secret put VAPID_PRIVATE_KEY
     ```

3. Choose the desk password the salon will sign in with:

   ```sh
   npx wrangler secret put DESK_KEY
   ```

4. If your website isn't `https://rslimited.me`, change `ALLOWED_ORIGIN` and `APP_URL` in `wrangler.toml`. Change `TIMEZONE` if the salon isn't in Pakistan; the queue clears itself at midnight there.

5. Put it online:

   ```sh
   npx wrangler deploy
   ```

   It prints the server's address, like `https://nextchair.your-name.workers.dev`.

6. Tell the website where the server is. In `salon/js/config.js`, set:

   ```js
   window.NEXTCHAIR = { api: 'https://nextchair.your-name.workers.dev' };
   ```

   Publish the website again. The Join, Desk and Display pages now use the live queue, and the Desk asks for the password.

Check it's working: open `https://nextchair.your-name.workers.dev/api/health`. It should say `"push":true,"desk":true`.

## Notes

- **iPhone:** iPhones only allow notifications for web apps added to the Home Screen (Share, then Add to Home Screen). The ticket page explains this to customers.
- **Free plan limits:** 100,000 requests a day. Each open phone checks the queue every 4 seconds, about 900 requests an hour, so even a busy salon stays far below the limit.
- **Privacy:** customers only give a first name or nickname. Other customers and the TV see first names and an initial. Push subscriptions are deleted when the customer is done.
- **Try it locally:** create a `.dev.vars` file with `DESK_KEY=...`, `VAPID_PUBLIC_KEY=...`, `VAPID_PRIVATE_KEY=...` and `ALLOWED_ORIGIN=*`, then run `npx wrangler dev`.

## What's in here

| File | What it does |
| --- | --- |
| `src/index.js` | The API and the queue, stored in a Cloudflare Durable Object |
| `src/push.js` | Signs and encrypts push notifications (standard Web Push, no extra services) |
| `../salon/js/core.js` | The queue rules, shared with the website so both always agree |
| `scripts/vapid-keys.mjs` | Makes the notification keys |
