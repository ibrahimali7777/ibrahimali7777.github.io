# DealerPulse — Business & Product Plan

> AI service desk for car dealerships: answers every missed call and WhatsApp
> message, books service appointments, replies to sales leads in under 60 seconds,
> and proves the revenue it recovered.

---

## 1. Why this, why now

| Evidence | Source |
|---|---|
| ~3.4M dealer **service** calls missed in H1 2026; only 46% of missed calls got a follow-up; 66% of service callers who couldn't get through never called back | Dealership Guy, 2026 mid-year benchmark |
| 40% of service customers report the phone ringing with no answer | CDK Global survey, 2025 |
| Numa raised $45M at a ~$500M valuation (Nov 2026) — investors validate the category | Fortune / TNW |

**Conclusion of research:** the problem is real and paid for. The US is crowded
(Numa, Impel, Podium, DealerAI, STELLA, AgentZap), so we **do not start in the
US**. The Gulf (UAE/KSA) has many generalist AI agencies but no clear
dealer-specialist leader. Pakistan / South Asia has no dedicated player found.

### Our edge
1. **Local-language first** — Roman Urdu / Urdu, Gulf Arabic, and code-switching
   ("kal service karwani hai, Corolla 2021") handled natively.
2. **WhatsApp-native** — that's where customers in our markets actually talk.
3. **Proof dashboard** — every booking is tied to a recovered-revenue figure. The
   owner sees "we paid X, recovered 10X" on one screen.
4. **Dealer-group selling** — one deal covers many showrooms.

---

## 2. Target customer

- **Primary:** franchise / 3S dealerships (sales + service + spare parts) with a service bay
  of 10+ lifts. Decision maker: owner / GM / After-Sales Manager.
- **Secondary:** dealer groups (5–50 showrooms), large independent workshops.
- **Beachhead city:** pick one (e.g., Karachi, Lahore, Dubai or Riyadh) and win
  10 dealers there before expanding.

---

## 3. Pricing (validate in pilots)

| Plan | Who | Price (Gulf) | Price (South Asia) |
|---|---|---|---|
| Starter | After-hours WhatsApp + calls | $499 / showroom / mo | $129 / mo |
| Growth | 24/7 + lead response + reminders | $999 / mo | $249 / mo |
| Group | Multi-showroom, integrations, SLA | Custom (from $5k / mo) | Custom |

- One-time setup: $1,000–$3,000 (scripts, price list, integration).
- **Performance option:** low base + fee per booked appointment that shows up.
  Removes risk for the buyer and lets us charge more over time.

---

## 4. Product roadmap

### Phase 0 — Built in this repo (static prototype, GitHub Pages)
- [x] Marketing site with ROI calculator and pricing
- [x] Dashboard: KPIs, calls chart, recovered revenue, top intents
- [x] Unified inbox (calls + WhatsApp transcripts)
- [x] Appointments board and sales-lead pipeline
- [x] **Live agent demo** — multilingual (English / Roman Urdu / Arabic) booking
      agent; bookings appear in the dashboard instantly
- [x] Settings: dealership profile, currency, hours, service menu, languages

### Phase 1 — Real backend (weeks 3–4) — built in `server/`
- [x] Node/TypeScript API (Fastify) + Postgres + login (multi-dealership)
- [x] **WhatsApp Business Cloud API** webhook (signature check, retry de-dupe) → agent → reply
- [x] Claude agent with tools: `check_availability`, `book_appointment`, `lookup_job_status`,
      `create_sales_lead`, `handoff_to_staff`; prices only from the service menu
- [x] Built-in scheduler (bays, opening hours, timezone) as the first "DMS"
- [x] Dashboard connected to the API: inbox with staff take-over, appointments ("ready" → WhatsApp), leads, settings
- [x] Website chat endpoint, Dockerfile, deploy + WhatsApp setup guide, automated tests
- [ ] First live test with a real Claude API key and a Meta test number
- [ ] Voice: a voice-agent platform (e.g., Vapi or Retell) calling the same tools (moved to Phase 1b)

### Phase 2 — Stickiness (weeks 5–8)
- WhatsApp message templates (needed for reminders and replies after 24 hours)
- Voice notes: transcribe WhatsApp audio
- Service reminders (by mileage or date), declined-work follow-ups, lease/finance end campaigns
- Daily WhatsApp summary to the GM: "Yesterday: 23 calls caught, 9 bookings, ~$2.9k"
- Multi-showroom group view, role-based access
- Integrations with the dealer's software (start with whatever the first 3 customers use)

---

## 5. 6-week go-to-market plan

| Week | Goal | Done when |
|---|---|---|
| 1 | **Mystery-call audit:** call 30 dealers during busy and after hours | % unanswered + WhatsApp reply time recorded in a sheet |
| 2 | **10 manager interviews** using the audit as the hook | ≥3 agree to a free pilot → GO. Otherwise rethink |
| 3–4 | Phase 1 backend live for one channel (WhatsApp first) | A real customer message gets booked end-to-end |
| 5–6 | **2–3 pilots**, after-hours & overflow only (no threat to staff) | Pilot report: bookings, show rate, est. revenue |
| 7–8 | Convert pilots to paid; pitch one dealer group | **3 paying showrooms** |

**Kill / pivot signals:** dealers won't pilot even for free; the audit shows calls are mostly answered;
pilots show bookings but <30% show up.

---

## 6. Sales pitch (one line)

> "Last Tuesday we called your service line 6 times and 4 went unanswered.
> We'll answer every one of those — calls and WhatsApp — in Urdu, Arabic or English,
> book the appointment, and show you the revenue. Try it free for 30 days on after-hours only."

---

## 7. Key metrics

- Calls / messages caught by AI
- Appointments booked → show rate → repair orders
- Recovered revenue vs. our fee (target ≥ 10×)
- Lead first-response time (target < 60 s)
- Human handoff rate (target < 20%)

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| Agent states a wrong price or promise | Prices come only from the configured service menu; anything else → handoff |
| Staff see it as a threat | Start with after-hours / overflow only; credit bookings to advisors |
| Low prices in South Asia | Sell to groups; performance pricing; expand to the Gulf after case studies |
| Big player enters region | Win on language, local support and relationships; lock in with annual group deals |
