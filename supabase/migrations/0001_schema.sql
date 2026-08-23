-- ============================================================================
-- Padel booking — schema
--
-- Run this ONCE, whole file at a time, in Supabase Dashboard > SQL Editor.
-- It drops the tables from the first pass (there is no real data yet) and
-- rebuilds them correctly. See README.md for what changed and why.
-- ============================================================================

-- Needed for the "no two bookings may overlap on one court" constraint.
create extension if not exists btree_gist;

-- ---------------------------------------------------------------- teardown --
drop trigger if exists on_auth_user_created on auth.users;

drop table if exists notifications cascade;
drop table if exists bookings     cascade;
drop table if exists time_slots   cascade;  -- from the first pass, now unused
drop table if exists sms_logs     cascade;  -- from the first pass, renamed
drop table if exists venue_staff  cascade;
drop table if exists courts       cascade;
drop table if exists venues       cascade;
drop table if exists profiles     cascade;
drop table if exists users        cascade;  -- from the first pass, renamed


-- ---------------------------------------------------------------- profiles --
-- One row per signed-up player.
--
-- `id` IS the auth.users id — no default, no gen_random_uuid(). This is the
-- fix for the original bug: the RLS policies compare `auth.uid() = id`, so the
-- profile row has to carry the same UUID Supabase Auth generated. With a
-- random default they would never match and every user would see zero rows.
create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  phone      text not null default '',   -- E.164, e.g. +447700900123
  email      text,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ venues --
create table venues (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  address       text,
  phone         text,
  email         text,
  city          text,
  open_time     time not null default '08:00',
  close_time    time not null default '23:00',
  slot_minutes  int  not null default 90,   -- a padel game is usually 90 min
  created_at    timestamptz not null default now()
);

-- ------------------------------------------------------------------ courts --
create table courts (
  id             uuid primary key default gen_random_uuid(),
  venue_id       uuid not null references venues(id) on delete cascade,
  name           text not null,
  surface_type   text,
  is_indoor      boolean not null default false,
  price_per_hour numeric(10,2) not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- ------------------------------------------------------------- venue_staff --
-- Who is allowed to confirm/reject bookings for a venue.
create table venue_staff (
  venue_id   uuid not null references venues(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'staff' check (role in ('staff','owner')),
  created_at timestamptz not null default now(),
  primary key (venue_id, user_id)
);

-- ---------------------------------------------------------------- bookings --
create table bookings (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  court_id     uuid not null references courts(id)   on delete cascade,
  booking_date date not null,
  start_time   time not null,
  end_time     time not null,
  total_price  numeric(10,2) not null default 0,
  status       text not null default 'pending'
                 check (status in ('pending','confirmed','rejected','cancelled')),
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- Half-open range [start, end) used by the overlap constraint below.
  -- Stored as a plain timestamp: a court sits in one physical place, so local
  -- wall-clock time is the correct model and we avoid timezone conversion
  -- (which is not immutable and so cannot be used in a generated column).
  slot tsrange generated always as (
    tsrange(booking_date + start_time, booking_date + end_time, '[)')
  ) stored,

  constraint end_after_start check (end_time > start_time)
);

-- The constraint that makes this an actual booking system: the database
-- itself refuses to store two live bookings that overlap on one court. Doing
-- this in application code instead loses to a race between two users hitting
-- "Book" on the same slot at the same moment.
alter table bookings add constraint bookings_no_overlap
  exclude using gist (court_id with =, slot with &&)
  where (status in ('pending','confirmed'));

-- ----------------------------------------------------------- notifications --
-- Outbox for WhatsApp/SMS. Rows are queued by a trigger and drained by the
-- send-whatsapp Edge Function. Keeping it a table (rather than firing an HTTP
-- call inline) means a provider outage never rolls back a booking, and every
-- attempt is auditable.
create table notifications (
  id                  uuid primary key default gen_random_uuid(),
  booking_id          uuid not null references bookings(id) on delete cascade,
  channel             text not null default 'whatsapp',
  to_phone            text not null,
  body                text not null,
  status              text not null default 'queued'
                        check (status in ('queued','sent','failed')),
  provider            text,
  provider_message_id text,
  error               text,
  attempts            int  not null default 0,
  created_at          timestamptz not null default now(),
  sent_at             timestamptz
);

-- ----------------------------------------------------------------- indexes --
create index courts_venue_id_idx        on courts (venue_id);
create index bookings_user_id_idx       on bookings (user_id);
create index bookings_court_date_idx    on bookings (court_id, booking_date);
create index bookings_status_idx        on bookings (status);
create index notifications_status_idx   on notifications (status) where status = 'queued';


-- ============================================================================
-- Auto-create a profile whenever someone signs up
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ============================================================================
-- Helper: is the current user staff at the venue owning this court?
-- SECURITY DEFINER so it can read venue_staff without tripping that table's
-- own RLS policy (which would recurse).
-- ============================================================================
create or replace function public.can_manage_court(p_court_id uuid)
returns boolean
language sql
security definer stable set search_path = public
as $$
  select exists (
    select 1
    from courts c
    join venue_staff vs on vs.venue_id = c.venue_id
    where c.id = p_court_id
      and vs.user_id = auth.uid()
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
security definer stable set search_path = public
as $$
  select exists (select 1 from venue_staff where user_id = auth.uid());
$$;


-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table profiles      enable row level security;
alter table venues        enable row level security;
alter table courts        enable row level security;
alter table venue_staff   enable row level security;
alter table bookings      enable row level security;
alter table notifications enable row level security;

-- profiles: you can only see and edit yourself.
create policy "read own profile"   on profiles for select to authenticated using (auth.uid() = id);
create policy "update own profile" on profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- venues + courts: public catalogue, anyone may browse.
create policy "venues are public" on venues for select to anon, authenticated using (true);
create policy "courts are public" on courts for select to anon, authenticated using (true);

-- venue_staff: a staff member may see their own membership row.
create policy "read own staff row" on venue_staff for select to authenticated
  using (user_id = auth.uid());

-- bookings: you see your own; staff see everything for their venue's courts.
create policy "read own or managed bookings" on bookings for select to authenticated
  using (user_id = auth.uid() or public.can_manage_court(court_id));

-- Staff may change status (confirm / reject). Players get NO update policy —
-- they cancel through the cancel_booking() function instead. If players had a
-- general UPDATE policy they could set their own booking to 'confirmed' and
-- skip the whole approval flow.
create policy "staff update bookings" on bookings for update to authenticated
  using (public.can_manage_court(court_id))
  with check (public.can_manage_court(court_id));

-- No INSERT policy on bookings on purpose: everything goes through
-- create_booking(), which prices the slot server-side. A direct insert would
-- let a client post total_price = 0.

-- notifications: staff may read delivery status for their venue's bookings.
-- Nobody may write — only the Edge Function (service role) touches these.
create policy "staff read notifications" on notifications for select to authenticated
  using (exists (
    select 1 from bookings b
    where b.id = notifications.booking_id
      and public.can_manage_court(b.court_id)
  ));


-- ============================================================================
-- updated_at
-- ============================================================================
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger bookings_touch_updated_at
  before update on bookings
  for each row execute function public.touch_updated_at();


-- ============================================================================
-- create_booking() — the only way a booking is created.
--
-- Prices the slot from the court's rate (never trusts the client), checks it
-- against opening hours, and turns the raw exclusion-constraint error into a
-- message a human can read.
-- ============================================================================
create or replace function public.create_booking(
  p_court_id uuid,
  p_date     date,
  p_start    time,
  p_end      time,
  p_notes    text default null
)
returns bookings
language plpgsql
security definer set search_path = public
as $$
declare
  v_court   courts%rowtype;
  v_venue   venues%rowtype;
  v_hours   numeric;
  v_booking bookings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in to book.';
  end if;

  select * into v_court from courts where id = p_court_id and is_active;
  if not found then
    raise exception 'That court is not available for booking.';
  end if;

  select * into v_venue from venues where id = v_court.venue_id;

  if p_end <= p_start then
    raise exception 'The end time has to be after the start time.';
  end if;

  if p_start < v_venue.open_time or p_end > v_venue.close_time then
    raise exception 'That is outside opening hours (% to %).',
      to_char(v_venue.open_time, 'HH24:MI'), to_char(v_venue.close_time, 'HH24:MI');
  end if;

  if (p_date + p_start) < now()::timestamp then
    raise exception 'That slot has already passed.';
  end if;

  v_hours := extract(epoch from (p_end - p_start)) / 3600.0;

  insert into bookings (user_id, court_id, booking_date, start_time, end_time, total_price, notes)
  values (auth.uid(), p_court_id, p_date, p_start, p_end,
          round(v_court.price_per_hour * v_hours, 2), nullif(p_notes, ''))
  returning * into v_booking;

  return v_booking;

exception
  when exclusion_violation then
    raise exception 'Someone just took that slot. Please pick another time.';
end;
$$;


-- ============================================================================
-- court_busy_slots() — which times are already taken on a court, for the
-- availability grid.
--
-- RLS stops a player reading other people's bookings, which is right, but the
-- calendar still has to grey out taken slots. This returns times only — no
-- name, no booking id, no way to tell who is on court.
-- ============================================================================
create or replace function public.court_busy_slots(p_court_id uuid, p_date date)
returns table (start_time time, end_time time)
language sql
security definer stable set search_path = public
as $$
  select b.start_time, b.end_time
  from bookings b
  where b.court_id = p_court_id
    and b.booking_date = p_date
    and b.status in ('pending', 'confirmed');
$$;


-- ============================================================================
-- cancel_booking() — players cancel their own, staff cancel any of theirs.
-- ============================================================================
create or replace function public.cancel_booking(p_booking_id uuid)
returns bookings
language plpgsql
security definer set search_path = public
as $$
declare v_booking bookings%rowtype;
begin
  update bookings
     set status = 'cancelled'
   where id = p_booking_id
     and status in ('pending', 'confirmed')
     and (user_id = auth.uid() or public.can_manage_court(court_id))
  returning * into v_booking;

  if not found then
    raise exception 'That booking does not exist, or it can no longer be cancelled.';
  end if;

  return v_booking;
end;
$$;


-- ============================================================================
-- staff_bookings() — the admin queue.
--
-- Staff need the player's name and phone to run the club, but the profiles
-- policy deliberately hides other people's rows. The inner join onto
-- venue_staff is what authorises this: anyone who is not staff at the venue
-- owning the court simply gets zero rows back.
-- ============================================================================
create or replace function public.staff_bookings()
returns table (
  id                  uuid,
  booking_date        date,
  start_time          time,
  end_time            time,
  total_price         numeric,
  status              text,
  notes               text,
  created_at          timestamptz,
  court_name          text,
  venue_name          text,
  player_name         text,
  player_phone        text,
  player_email        text,
  notification_status text
)
language sql
security definer stable set search_path = public
as $$
  select b.id, b.booking_date, b.start_time, b.end_time,
         b.total_price, b.status, b.notes, b.created_at,
         c.name, v.name,
         p.full_name, p.phone, p.email,
         (select n.status from notifications n
           where n.booking_id = b.id
           order by n.created_at desc limit 1)
  from bookings b
  join courts      c  on c.id = b.court_id
  join venues      v  on v.id = c.venue_id
  join profiles    p  on p.id = b.user_id
  join venue_staff vs on vs.venue_id = v.id and vs.user_id = auth.uid()
  order by
    case b.status when 'pending' then 0 else 1 end,
    b.booking_date desc,
    b.start_time desc;
$$;


-- ============================================================================
-- Queue a WhatsApp message whenever a booking's status changes.
-- ============================================================================
create or replace function public.queue_booking_notification()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_profile profiles%rowtype;
  v_court   courts%rowtype;
  v_venue   venues%rowtype;
  v_when    text;
  v_body    text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status not in ('confirmed', 'rejected', 'cancelled') then
    return new;
  end if;

  select * into v_profile from profiles where id = new.user_id;
  select * into v_court   from courts   where id = new.court_id;
  select * into v_venue   from venues   where id = v_court.venue_id;

  -- No phone number on file, nothing to send.
  if coalesce(v_profile.phone, '') = '' then
    return new;
  end if;

  v_when := to_char(new.booking_date, 'Dy DD Mon')
            || ', ' || to_char(new.start_time, 'HH24:MI')
            || '-'  || to_char(new.end_time,   'HH24:MI');

  v_body := case new.status
    when 'confirmed' then
      format(E'Hi %s! ✅ Your padel booking is CONFIRMED.\n\n%s — %s\n%s\nTotal: %s\n\nSee you on court!',
             coalesce(nullif(v_profile.full_name, ''), 'there'),
             v_venue.name, v_court.name, v_when, new.total_price)
    when 'rejected' then
      format(E'Hi %s, sorry — %s could not confirm your booking for %s on %s. Nothing has been charged. Please try another slot.',
             coalesce(nullif(v_profile.full_name, ''), 'there'),
             v_venue.name, v_court.name, v_when)
    else
      format(E'Hi %s, your padel booking at %s (%s, %s) has been cancelled.',
             coalesce(nullif(v_profile.full_name, ''), 'there'),
             v_venue.name, v_court.name, v_when)
  end;

  insert into notifications (booking_id, to_phone, body)
  values (new.id, v_profile.phone, v_body);

  return new;
end;
$$;

create trigger bookings_queue_notification
  after update of status on bookings
  for each row execute function public.queue_booking_notification();
