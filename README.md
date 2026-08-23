# Padel court booking

Pick a court → request a slot → the club confirms → the player gets a WhatsApp message.

Next.js 16 (App Router) + Supabase (Postgres, Auth, RLS, Edge Functions).

---

## Setup

### 1. Environment variables

```bash
cp .env.local.example .env.local
```

Fill it from **Supabase Dashboard → Project Settings → API**:

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / public key | Public — RLS is what protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key | **Secret.** Bypasses RLS. Never `NEXT_PUBLIC_` |

`.env.local` currently holds placeholder values so the build runs — replace them.

### 2. Database

In **SQL Editor**, run the whole of `supabase/migrations/0001_schema.sql`, then
`supabase/seed.sql`.

> The migration drops the tables from your first pass and rebuilds them. See
> [What changed](#what-changed-from-the-first-schema) — the original schema had
> a bug that would have made every user see zero bookings.

### 3. Turn off email confirmation (for the demo)

**Authentication → Sign In / Providers → Email** → turn **Confirm email** off, so
signing up logs you straight in. Turn it back on for anything real.

### 4. Run it

```bash
npm run dev
```

Sign up at http://localhost:3000/signup with a phone number in international
format (`+447700900123`).

### 5. Make yourself staff

Bookings need someone to confirm them. After signing up, run this in the SQL
Editor with your own email:

```sql
insert into venue_staff (venue_id, user_id, role)
select v.id, u.id, 'owner'
from venues v, auth.users u
where v.name = 'Padel Pro Arena' and u.email = 'you@example.com';
```

An **Admin** link appears in the nav. That's the club's queue.

---

## How the WhatsApp integration works

The booking and the message are deliberately **decoupled**:

```
staff clicks Confirm
        ↓
UPDATE bookings SET status = 'confirmed'
        ↓  (database trigger, automatic)
INSERT INTO notifications (…, status = 'queued')   ← the outbox
        ↓  (app pokes the Edge Function)
send-whatsapp reads queued rows → sender → marks 'sent' or retries
```

**Why an outbox table instead of calling WhatsApp inline?** If the provider is
down mid-transaction, an inline call either rolls back a booking that should
have succeeded, or leaves you unsure whether the message went out. With a
queue, the confirmation always commits, every attempt is recorded, and failures
retry (3 attempts) instead of vanishing. Delivery status shows on each row in
the admin page.

### Right now: no provider, no card

`WHATSAPP_PROVIDER` is unset, so the **console sender** runs. It logs the
message and marks it sent. The whole flow works end to end — you can see every
message body in the `notifications` table:

```sql
select to_phone, status, body, sent_at from notifications order by created_at desc;
```

### Deploying the function

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase functions deploy send-whatsapp
```

Until it's deployed, confirming still works — the message just sits `queued`,
and the app logs a warning. Nothing breaks.

### Later: switching to a real provider

Everything talks to `getSender()` in
`supabase/functions/send-whatsapp/providers.ts`. Switching is one env var —
no other file in the project changes.

**Twilio** (~$0.005/msg, sandbox needs no business verification):

```bash
npx supabase secrets set WHATSAPP_PROVIDER=twilio \
  TWILIO_ACCOUNT_SID=ACxxx TWILIO_AUTH_TOKEN=xxx \
  TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
```

**Meta Cloud API** (1000 free conversations/month, needs a Meta Business
account and template approval):

```bash
npx supabase secrets set WHATSAPP_PROVIDER=meta \
  META_PHONE_NUMBER_ID=xxx META_ACCESS_TOKEN=xxx
```

> One gotcha with Meta: outside a 24-hour window after the player messages you,
> only **pre-approved template messages** are allowed — not the free-form text
> the trigger writes. Confirmations sent out of the blue need an approved
> template. Twilio's sandbox has the same 24h rule but is far quicker to test.

---

## What changed from the first schema

| Problem | Fix |
|---|---|
| `users.id` defaulted to `gen_random_uuid()` while RLS compared `auth.uid() = id`. The two UUIDs never match — **every user would see zero bookings.** | `profiles.id` now `references auth.users(id)`, no default. A trigger creates the row on signup. |
| **Nothing prevented double-booking.** Two people hitting Book on the same slot both succeed. | `EXCLUDE USING gist (court_id WITH =, slot WITH &&)` — the database itself refuses overlaps. Application-level checks lose to this race. |
| Players had an `UPDATE` policy on bookings, so anyone could **set their own booking to `confirmed`** and skip approval entirely. | Players have no UPDATE policy. They cancel via `cancel_booking()`; only staff can change status. |
| `total_price` came from the client — you could book for £0. | `create_booking()` prices from the court's rate server-side. There is no INSERT policy, so that function is the only way in. |
| No way to tell who is staff. | `venue_staff` table + `can_manage_court()` / `is_staff()`. |
| `time_slots` had to be pre-generated and kept in sync with bookings. | Dropped. Slots are derived from opening hours minus live bookings — nothing to backfill or drift. |

---

## Layout

```
app/
  page.tsx                    court list
  book/[courtId]/             date strip + slot grid + booking form
  bookings/                   player's own bookings
  admin/                      staff queue: confirm / reject
  auth/actions.ts             sign in / up / out
lib/
  supabase/{client,server,proxy}.ts
  slots.ts                    slot grid, same [start, end) rule as the DB
proxy.ts                      session refresh (Next 16 renamed middleware → proxy)
supabase/
  migrations/0001_schema.sql
  seed.sql
  functions/send-whatsapp/    outbox drainer + swappable senders
```

## Known gaps

- **Timezone**: times are stored as local wall-clock, correct for a single
  venue. Multi-city needs a `timezone` column on `venues`.
- **No payments** — bookings are priced but nothing is charged.
- **Flush is synchronous**: confirming waits on the function call. Fine at
  club scale; at volume use `pg_cron` to drain the outbox on a schedule.
