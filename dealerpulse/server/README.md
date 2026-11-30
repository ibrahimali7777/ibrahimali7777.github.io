# DealerPulse server (Phase 1)

The backend for DealerPulse: a WhatsApp + website AI service desk for car dealerships.

- **WhatsApp Business Cloud API webhook**: verifies Meta's signature, deduplicates retries and replies through the agent.
- **AI agent on Claude** (`claude-opus-5-5` through the official Anthropic SDK) with tools that read and write the database:
  `check_availability`, `book_appointment`, `lookup_job_status`, `create_sales_lead`, `handoff_to_staff`.
  Prices come only from the dealership's service menu, and times only from real availability (bay capacity, opening hours, timezone).
- **Dashboard API** for the static dashboard in `../app/`: login, conversations (staff take-over and reply), appointments
  (marking a car "ready" sends the customer a WhatsApp), leads, the workshop job board, settings and stats.
- **Public website chat endpoint** (`POST /public/:slug/chat`), rate-limited.
- Postgres with plain SQL migrations. Multi-tenant: every row belongs to a dealership.

## Choose the AI engine

Set `AI_PROVIDER` in `.env`:

| `AI_PROVIDER` | Key | Notes |
|---|---|---|
| `claude` (default) | `ANTHROPIC_API_KEY` from console.anthropic.com (`sk-ant-…`) | Best at following booking rules and at Urdu and Arabic. Paid per use, a few cents per conversation. |
| `gemini` | `GEMINI_API_KEY` from aistudio.google.com | Has a free tier with request limits. Good for testing and demos. Google's terms let it use free-tier data to improve its products, so switch to a paid tier or Claude before real customers. |

Both engines use the same tools, prompt and safety rules. You can switch at any time: open conversations start fresh AI
memory on the new engine, and the message log stays.

## Run locally

```bash
cd dealerpulse/server
npm install
cp .env.example .env            # set DATABASE_URL, ANTHROPIC_API_KEY, JWT_SECRET; WHATSAPP_SEND_MODE=log for local testing
npm run seed -- --name "Metro Motors" --slug metro --email you@example.com --tz Asia/Karachi --currency PKR
npm run dev                      # http://localhost:8080
```

Or with Docker: `docker compose up --build`, then run the seed command inside the `api` container
(`docker compose exec api node dist/scripts/seed.js --email you@example.com`).

Then open the dashboard (`/dealerpulse/app/` on your site), go to **Agent settings → Server connection**, enter the server URL and
the login the seed script printed. Make sure the dashboard's origin is listed in `CORS_ORIGINS`.

### Tests

The tests use a real Postgres and a scripted fake Claude, so they cost nothing and are deterministic:

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/dealerpulse_test npm test
```

## Deploy

Any Node 20+ host with Postgres works: Render, Railway, Fly.io, a VPS. You can use Supabase or Neon for the database.

1. Create a Postgres database and copy its connection string into `DATABASE_URL`.
2. Deploy this folder (Dockerfile included). Set every variable from `.env.example`. Use a long random `JWT_SECRET`.
3. Migrations run automatically on start. Run the seed command once to create your first dealership and login.
4. Check `https://<your-api>/health` returns `{"ok":true}`.

## Connect WhatsApp (Meta WhatsApp Business Cloud API)

1. In [Meta for Developers](https://developers.facebook.com/), create an app of type **Business** and add the **WhatsApp** product.
2. Add and verify the dealership's phone number. Copy its **Phone number ID**, then in the dashboard save it under
   Settings, or pass `--wa <id>` to the seed script.
3. Create a **System User** in Business Settings with the `whatsapp_business_messaging` permission and generate a permanent
   token. Set it as `WHATSAPP_ACCESS_TOKEN`.
4. App → Settings → Basic: copy the **App secret** into `WHATSAPP_APP_SECRET`.
5. WhatsApp → Configuration → Webhook: set the callback URL to `https://<your-api>/webhooks/whatsapp`, set the verify token
   to the value of `WHATSAPP_VERIFY_TOKEN`, and subscribe to the **messages** field.
6. Send a WhatsApp message to the number. The agent should answer within a few seconds.

WhatsApp only allows free-form replies within **24 hours** of the customer's last message. The agent always replies inside that
window. Staff replies to older conversations, and proactive messages such as reminders, need approved message templates.
That work is planned for Phase 2.

## How the agent works

`src/agent/agent.ts` runs a tool-use loop on the Messages API:

- The system prompt (dealership details, hours and service menu) is stable per dealership and prompt-cached. Per-turn facts
  (current local time, customer phone) go in the user message.
- The conversation history is append-only. Earlier turns, including thinking blocks, are sent back unchanged, so caching keeps
  working.
- Tool inputs use `strict: true` schemas and are validated again with zod. Tool errors go back to Claude as `is_error` results.
- Bookings are serialised per dealership with a Postgres advisory lock, so two customers can't take the last bay at once.
- Refusals, cut-off responses and API errors give the customer a polite reply in their language, and the conversation is
  handed to staff.
- Server-side refusal fallback (`fallbacks: "default"`) is enabled.
- `AGENT_EFFORT=low` keeps chat replies fast. Raise it to `medium` if the agent needs more care on complex conversations.

Main files:

| File | What |
|---|---|
| `src/app.ts` | HTTP routes (webhook, public chat, dashboard API) |
| `src/inbound.ts` | One inbound message: customer, 24h conversation window, dedupe, lock, agent, reply |
| `src/agent/*` | Prompt, tools and the Claude loop |
| `src/scheduling.ts` | Availability with bays, hours and timezone |
| `src/migrations/*.sql` | Database schema |
