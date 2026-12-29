# Timer

A simple, polished timer web app built with TanStack Start.

- Current time and a large elapsed-time dial
- Independent timers with a label and category
- Saved timers (presets) such as GATE, OS or Gym, each with its own colour
- Start, pause, resume, stop & save, or discard
- Statistics for today, this week and this month, broken down by timer and category
- A 7-day timeline; coloured blocks are saved timers, grey blocks are independent
- Recent sessions with delete
- Live sync across tabs and clients via Server-Sent Events
- Light/dark appearance, keyboard accessible, reduced-motion friendly

## Run it

```bash
cd ~/Documents/timer
cp .env.example .env.local
# Edit .env.local and paste your Neon/Postgres DATABASE_URL
bun install   # or: npm install
bun run dev   # or: npm run dev
```

Open http://localhost:3000

Without `DATABASE_URL`, the app starts empty in an in-memory store so you can
use it immediately without test data; changes reset when the server restarts.

## Database

Sessions and saved timers persist in Postgres. The app creates its tables
automatically on first use (`timer_sessions`, `timer_presets`); the same DDL
is in `db/schema.sql` if you prefer to run it yourself. One active timer at a
time is enforced by a partial unique index.

`DATABASE_URL` is read only on the server. Never commit `.env.local`.

## Realtime

Mutations go through TanStack Start server functions. After each mutation the
server broadcasts a change event on `GET /api/events` (Server-Sent Events);
open tabs refetch the dashboard, and a `BroadcastChannel` covers same-browser
tabs even if the event stream drops.

SSE was chosen over WebSockets because sync here is one-way (server → clients),
it works inside a normal Start server route without a custom long-lived
WebSocket server, and browsers reconnect automatically. Postgres
`LISTEN/NOTIFY` is not used because Neon's pooled endpoint (PgBouncer
transaction pooling) does not reliably support it; the in-process event bus
covers a single server instance, which matches local/personal deployment.
For multi-instance hosting, swap the event bus for Redis pub/sub or a direct
(non-pooled) Postgres connection with LISTEN/NOTIFY.

## Scripts

```bash
bun run dev        # development server on :3000
bun run build      # production build
bun run preview    # preview the production build
bun run typecheck  # tsc --noEmit
```
