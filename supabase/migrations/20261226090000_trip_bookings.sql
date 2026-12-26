-- Trips booked in the mobile app, shown there under My Plans.
begin;

create table public.trip_bookings (
  -- Chosen by the app, so trying again after a lost connection never books twice.
  id uuid primary key,
  booking_number bigint generated always as identity unique,
  booking_code text not null generated always as
    ('TB-' || lpad(booking_number::text, greatest(6, length(booking_number::text)), '0')) stored,
  -- Not a foreign key: the account may not be synced yet, and the booking must outlive it.
  user_uid text not null,
  contact_name text not null,
  contact_email text not null,
  contact_phone text not null,
  title text not null,
  subtitle text,
  -- An image built into the app (assets/...) or a web address.
  image text,
  date_label text not null,
  start_date date,
  end_date date,
  timeslot text,
  adults integer not null check (adults >= 0),
  children integer not null check (children >= 0),
  infants integer not null check (infants >= 0),
  -- [{ "type": "Adult 1", "name": "Ms Asha Rao" }]
  travellers jsonb not null default '[]' check (jsonb_typeof(travellers) = 'array'),
  addons text[] not null default '{}',
  -- Whole rupees, as shown to the traveller.
  amount integer not null check (amount >= 0),
  discount integer not null default 0 check (discount between 0 and amount),
  total integer not null generated always as (amount - discount) stored,
  promo_code text,
  -- What the traveller chose. It does not mean that money was received.
  payment_method text not null,
  -- The app has no payment gateway yet. Only a server that has checked with one may set 'paid'.
  payment_status text not null default 'not_collected' check (payment_status in ('not_collected', 'paid')),
  created_at timestamptz not null default now(),
  constraint trip_bookings_dates_check check (end_date is null or end_date >= start_date)
);
create index trip_bookings_user_idx on public.trip_bookings (user_uid, created_at desc);
create index trip_bookings_created_idx on public.trip_bookings (created_at desc);

alter table public.trip_bookings enable row level security;
revoke all on public.trip_bookings from public, anon, authenticated;
grant all on public.trip_bookings to service_role;

create view public.admin_trip_bookings with (security_invoker = true) as
select b.*,
  case
    when b.start_date is null then 'undated'
    when coalesce(b.end_date, b.start_date) < (now() at time zone 'Asia/Kolkata')::date then 'past'
    else 'upcoming'
  end as timing
from public.trip_bookings b;

revoke all on public.admin_trip_bookings from public, anon, authenticated;
grant select on public.admin_trip_bookings to service_role;

create or replace function public.admin_stats()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.admin_base_stats() || jsonb_build_object(
    'unassignedUsers', (select count(*) from public.admin_unassigned_users),
    'sosAlerts', (select count(*) from public.sos_alerts),
    'activeSos', (select count(*) from public.sos_alerts where status = 'active'),
    'acknowledgedSos', (select count(*) from public.sos_alerts where status = 'acknowledged'),
    'bookings', (select count(*) from public.trip_bookings),
    'upcomingBookings', (select count(*) from public.admin_trip_bookings where timing = 'upcoming'),
    'bookingTravellers', (select count(distinct user_uid) from public.trip_bookings));
$$;

-- The My Plans icon on the app's Home screen, third in the row so it shows without scrolling.
update public.app_media_items set sort_order = sort_order + 1 where placement = 'category' and sort_order >= 3;
insert into public.app_media_items (placement, sort_order, title, icon, color, link, image_url)
values ('category', 3, 'My Plans', 'calendar', '#EC4899', 'my_plans', '');

commit;
