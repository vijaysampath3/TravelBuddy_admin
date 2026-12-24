-- Travel Buddy admin backend.
--
-- Existing tables (traveller_profiles, buddy_preferences, travel_plans) keep their columns,
-- policies and data. traveller_profiles gains two columns; everything else here is new.

begin;

-- ---------------------------------------------------------------------------
-- Travellers: admin-controlled account status on the existing table
-- ---------------------------------------------------------------------------
alter table public.traveller_profiles
  add column if not exists account_status text not null default 'active'
    constraint traveller_profiles_account_status_check
    check (account_status in ('active', 'inactive', 'suspended')),
  add column if not exists avatar_url text;

create index if not exists traveller_profiles_status_created_idx
  on public.traveller_profiles (account_status, created_at desc);

-- Travellers may write to their own row from the mobile app. Without this they could
-- lift their own suspension.
create or replace function public.guard_traveller_account_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.account_status := 'active';
    else
      new.account_status := old.account_status;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_account_status on public.traveller_profiles;
create trigger guard_account_status
  before insert or update on public.traveller_profiles
  for each row execute function public.guard_traveller_account_status();

-- ---------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------
create table public.local_buddies (
  id uuid primary key default gen_random_uuid(),
  -- Buddies sign in to the mobile app with Firebase, so there is no auth.users row to reference.
  firebase_uid text unique,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null,
  phone_number text not null,
  avatar_url text,
  city text not null,
  state text,
  country text not null default 'India',
  areas_covered text[] not null default '{}',
  languages text[] not null default '{}',
  interests text[] not null default '{}',
  guide_experience text,
  about text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected')),
  verification_note text,
  verified_at timestamptz,
  account_status text not null default 'active'
    check (account_status in ('active', 'inactive', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index local_buddies_email_key on public.local_buddies (lower(email));
create unique index local_buddies_phone_key
  on public.local_buddies (regexp_replace(phone_number, '[^0-9+]', '', 'g'));
create index local_buddies_created_idx on public.local_buddies (created_at desc);
create index local_buddies_status_idx on public.local_buddies (verification_status, account_status);

create table public.destinations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text not null,
  state text not null,
  city text not null,
  country text not null default 'India',
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  -- Object paths in the destination-images bucket; the first is the cover.
  image_paths text[] not null default '{}',
  category text not null,
  best_season text,
  estimated_budget numeric(12, 2) check (estimated_budget >= 0),
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index destinations_place_key
  on public.destinations (lower(name), lower(city), lower(state), lower(country));
create index destinations_filter_idx on public.destinations (is_active, category);
create index destinations_created_idx on public.destinations (created_at desc);

-- People and places with requests cannot be deleted, so request history always resolves.
create table public.buddy_requests (
  id uuid primary key default gen_random_uuid(),
  request_number bigint generated always as identity unique,
  traveller_id uuid not null references public.traveller_profiles (user_id) on delete restrict,
  buddy_id uuid not null references public.local_buddies (id) on delete restrict,
  destination_id uuid not null references public.destinations (id) on delete restrict,
  start_date date not null,
  end_date date not null,
  group_size integer not null default 1 check (group_size between 1 and 50),
  message text,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'cancelled', 'completed')),
  responded_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint buddy_requests_dates_check check (end_date >= start_date)
);
create index buddy_requests_traveller_idx on public.buddy_requests (traveller_id);
create index buddy_requests_buddy_idx on public.buddy_requests (buddy_id);
create index buddy_requests_destination_idx on public.buddy_requests (destination_id);
create index buddy_requests_status_idx on public.buddy_requests (status, created_at desc);
create unique index buddy_requests_open_key
  on public.buddy_requests (traveller_id, buddy_id, destination_id, start_date)
  where status in ('pending', 'accepted');

create table public.buddy_request_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.buddy_requests (id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index buddy_request_history_request_idx
  on public.buddy_request_history (request_id, created_at);

create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  admin_email text,
  action text not null,
  entity text not null,
  entity_id text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index admin_audit_log_entity_idx on public.admin_audit_log (entity, entity_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch_updated_at before update on public.local_buddies
  for each row execute function public.touch_updated_at();
create trigger touch_updated_at before update on public.destinations
  for each row execute function public.touch_updated_at();
create trigger touch_updated_at before update on public.buddy_requests
  for each row execute function public.touch_updated_at();

-- Enforced here so no caller, including the future mobile app, can skip a step.
create or replace function public.enforce_buddy_request_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'New requests must start as pending.';
    end if;
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  if not (
    (old.status = 'pending' and new.status in ('accepted', 'rejected', 'cancelled'))
    or (old.status = 'accepted' and new.status in ('completed', 'cancelled'))
  ) then
    raise exception 'A request that is % cannot be changed to %.', old.status, new.status;
  end if;

  if new.status in ('accepted', 'rejected') then
    new.responded_at := now();
  end if;
  if new.status in ('rejected', 'cancelled', 'completed') then
    new.closed_at := now();
  end if;
  return new;
end;
$$;

create trigger enforce_status before insert or update on public.buddy_requests
  for each row execute function public.enforce_buddy_request_status();

create or replace function public.record_buddy_request_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.buddy_request_history (request_id, from_status, to_status, note, changed_by)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      nullif(current_setting('app.status_note', true), ''),
      nullif(current_setting('app.admin_id', true), '')::uuid
    );
  end if;
  return null;
end;
$$;

create trigger record_history after insert or update on public.buddy_requests
  for each row execute function public.record_buddy_request_history();

-- ---------------------------------------------------------------------------
-- Views used by the admin API (they respect the caller's RLS)
-- ---------------------------------------------------------------------------
-- The sign-up trigger gives every login a traveller profile, admins included.
-- SECURITY DEFINER because the API role cannot read auth.users.
create or replace function public.admin_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where raw_app_meta_data ->> 'role' = 'admin';
$$;

-- Travellers without admin accounts, and without passport details, which the panel does not need.
create view public.admin_travellers with (security_invoker = true) as
select user_id, full_name, email, phone_number, nationality, gender, date_of_birth,
  avatar_url, account_status, created_at, updated_at
from public.traveller_profiles
where user_id not in (select public.admin_account_ids());

create view public.admin_buddy_requests with (security_invoker = true) as
select
  r.id,
  'BR-' || lpad(r.request_number::text, greatest(6, length(r.request_number::text)), '0') as request_code,
  r.traveller_id, t.full_name as traveller_name, t.email as traveller_email,
  t.phone_number as traveller_phone,
  r.buddy_id, b.full_name as buddy_name, b.email as buddy_email, b.phone_number as buddy_phone,
  r.destination_id, d.name as destination_name, d.city as destination_city,
  d.state as destination_state, d.latitude, d.longitude,
  r.start_date, r.end_date, r.group_size, r.message, r.status,
  r.responded_at, r.closed_at, r.created_at, r.updated_at
from public.buddy_requests r
join public.traveller_profiles t on t.user_id = r.traveller_id
join public.local_buddies b on b.id = r.buddy_id
join public.destinations d on d.id = r.destination_id;

create view public.admin_travel_plans with (security_invoker = true) as
select p.id, p.user_id, t.full_name as traveller_name, t.email as traveller_email,
  p.duration, p.travel_purposes, p.flexible_dates, p.created_at, p.updated_at
from public.travel_plans p
left join public.traveller_profiles t on t.user_id = p.user_id;

-- ---------------------------------------------------------------------------
-- Functions used by the admin API
-- ---------------------------------------------------------------------------
create or replace function public.admin_create_buddy_request(
  p_admin uuid, p_traveller uuid, p_buddy uuid, p_destination uuid,
  p_start date, p_end date, p_group_size integer, p_message text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform 1 from public.traveller_profiles
    where user_id = p_traveller and account_status = 'active'
      and user_id not in (select public.admin_account_ids())
    for share;
  if not found then
    raise exception 'Choose a traveller whose account is active.';
  end if;

  perform 1 from public.local_buddies
    where id = p_buddy and account_status = 'active' and verification_status = 'verified' for share;
  if not found then
    raise exception 'Choose a buddy who is verified and active.';
  end if;

  perform 1 from public.destinations where id = p_destination and is_active for share;
  if not found then
    raise exception 'Choose an active destination.';
  end if;

  if p_start < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'The start date cannot be in the past.';
  end if;

  perform set_config('app.admin_id', p_admin::text, true);
  perform set_config('app.status_note', 'Created by an admin', true);
  insert into public.buddy_requests
    (traveller_id, buddy_id, destination_id, start_date, end_date, group_size, message)
  values (p_traveller, p_buddy, p_destination, p_start, p_end, p_group_size, p_message)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_set_buddy_request_status(
  p_admin uuid, p_request uuid, p_status text, p_note text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_request public.buddy_requests;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into v_request from public.buddy_requests where id = p_request for update;
  if not found then
    raise exception 'This request no longer exists.' using errcode = 'P0002';
  end if;
  if v_request.status = p_status then
    raise exception 'This request is already %.', p_status;
  end if;

  -- Invalid transitions are rejected by the enforce_status trigger.
  if v_request.status = 'pending' and p_status = 'accepted' then
    if v_request.end_date < v_today then
      raise exception 'The travel dates have passed, so this request cannot be accepted.';
    end if;
    perform 1 from public.local_buddies
      where id = v_request.buddy_id and account_status = 'active'
        and verification_status = 'verified' for share;
    if not found then
      raise exception 'The buddy must be verified and active before this request can be accepted.';
    end if;
    perform 1 from public.traveller_profiles
      where user_id = v_request.traveller_id and account_status = 'active' for share;
    if not found then
      raise exception 'The traveller account must be active before this request can be accepted.';
    end if;
  elsif v_request.status = 'accepted' and p_status = 'completed' and v_request.start_date > v_today then
    raise exception 'This trip has not started yet, so it cannot be completed.';
  end if;

  perform set_config('app.admin_id', p_admin::text, true);
  perform set_config('app.status_note', coalesce(p_note, ''), true);
  update public.buddy_requests set status = p_status where id = p_request;
end;
$$;

-- Removes the traveller's app data and Supabase login together, or not at all.
-- SECURITY DEFINER because the API role cannot write to auth.users directly.
create or replace function public.admin_delete_traveller(p_admin uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.traveller_profiles where user_id = p_user for update;
  if not found then
    raise exception 'This traveller no longer exists.' using errcode = 'P0002';
  end if;
  if p_user = p_admin or exists (
    select 1 from auth.users where id = p_user and raw_app_meta_data ->> 'role' = 'admin'
  ) then
    raise exception 'Admin accounts cannot be deleted from here.';
  end if;
  if exists (select 1 from public.buddy_requests where traveller_id = p_user) then
    raise exception 'This traveller has buddy requests, so their record must be kept. Deactivate the account instead.';
  end if;

  delete from public.travel_plans where user_id = p_user;
  delete from public.buddy_preferences where user_id = p_user;
  delete from public.traveller_profiles where user_id = p_user;
  delete from auth.users where id = p_user;
end;
$$;

create or replace function public.admin_stats()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with t as (
    select count(*) as total,
      count(*) filter (where account_status = 'active') as active,
      count(*) filter (where created_at >= now() - interval '30 days') as recent
    from public.admin_travellers
  ), b as (
    select count(*) as total,
      count(*) filter (where account_status = 'active') as active,
      count(*) filter (where verification_status = 'verified') as verified,
      count(*) filter (where verification_status = 'pending') as pending
    from public.local_buddies
  ), r as (
    select count(*) as total,
      count(*) filter (where status = 'pending') as pending,
      count(*) filter (where status = 'accepted') as accepted,
      count(*) filter (where status = 'completed') as completed
    from public.buddy_requests
  ), d as (
    select count(*) as total,
      count(*) filter (where is_active) as active,
      count(*) filter (where is_featured) as featured
    from public.destinations
  ), p as (
    select count(*) as total,
      count(distinct user_id) as travellers,
      count(*) filter (where flexible_dates) as flexible
    from public.travel_plans
  )
  select jsonb_build_object(
    'travellers', t.total, 'activeTravellers', t.active, 'newTravellers', t.recent,
    'buddies', b.total, 'verifiedBuddies', b.verified, 'pendingBuddies', b.pending,
    'requests', r.total, 'pendingRequests', r.pending,
    'acceptedRequests', r.accepted, 'completedRequests', r.completed,
    'destinations', d.total, 'activeDestinations', d.active, 'featuredDestinations', d.featured,
    'plans', p.total, 'planTravellers', p.travellers, 'flexiblePlans', p.flexible,
    'activeUsers', t.active + b.active
  )
  from t, b, r, d, p;
$$;

create or replace function public.admin_dashboard(p_days integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with buckets as (
    select i,
      now() - make_interval(days => p_days) + i * make_interval(days => p_days) / 10 as from_at,
      now() - make_interval(days => p_days) + (i + 1) * make_interval(days => p_days) / 10 as to_at
    from generate_series(0, 9) as i
  ), series as (
    select jsonb_agg(jsonb_build_object(
      'from', from_at, 'to', to_at,
      'requests', (select count(*) from public.buddy_requests x where x.created_at > from_at and x.created_at <= to_at),
      'travellers', (select count(*) from public.admin_travellers x where x.created_at > from_at and x.created_at <= to_at),
      'buddies', (select count(*) from public.local_buddies x where x.created_at > from_at and x.created_at <= to_at)
    ) order by i) as value
    from buckets
  ), picks as (
    select 'gender' as dimension, coalesce(nullif(trim(preferred_gender), ''), 'Unspecified') as label
      from public.buddy_preferences
    union all
    select 'interests', trim(x) from public.buddy_preferences, unnest(interests) as x where trim(x) <> ''
    union all
    select 'languages', trim(x) from public.buddy_preferences, unnest(languages) as x where trim(x) <> ''
  ), pick_counts as (
    select dimension, min(label) as label, count(*) as total
    from picks group by dimension, lower(label)
  ), activity as (
    (select 'traveller' as kind, 'New traveller: ' || full_name as title, 'New' as status, created_at as at
      from public.admin_travellers where created_at is not null order by created_at desc limit 6)
    union all
    (select 'buddy', 'New local buddy: ' || full_name, 'New', created_at
      from public.local_buddies order by created_at desc limit 6)
    union all
    (select 'request', 'Request ' || r.request_code || ': ' || r.destination_name, h.to_status, h.created_at
      from public.buddy_request_history h
      join public.admin_buddy_requests r on r.id = h.request_id
      order by h.created_at desc limit 6)
  ), top_destinations as (
    select d.id, d.name, d.image_paths[1] as image_path, count(r.id) as requests
    from public.destinations d
    left join public.buddy_requests r on r.destination_id = d.id
    where d.is_active
    group by d.id
    order by count(r.id) desc, d.is_featured desc, d.created_at desc
    limit 3
  )
  select jsonb_build_object(
    'stats', public.admin_stats(),
    'series', (select value from series),
    'preferences', coalesce((select jsonb_agg(jsonb_build_object('dimension', dimension, 'label', label, 'count', total)) from pick_counts), '[]'),
    'activity', coalesce((select jsonb_agg(a order by a.at desc) from (select * from activity order by at desc limit 6) a), '[]'),
    'topDestinations', coalesce((select jsonb_agg(d) from top_destinations d), '[]')
  );
$$;

-- ---------------------------------------------------------------------------
-- Access: the admin API (service_role) only, except that apps may read active destinations
-- ---------------------------------------------------------------------------
alter table public.local_buddies enable row level security;
alter table public.destinations enable row level security;
alter table public.buddy_requests enable row level security;
alter table public.buddy_request_history enable row level security;
alter table public.admin_audit_log enable row level security;

revoke all on public.local_buddies, public.destinations, public.buddy_requests,
  public.buddy_request_history, public.admin_audit_log,
  public.admin_travellers, public.admin_buddy_requests, public.admin_travel_plans
  from public, anon, authenticated;
grant select on public.destinations to anon, authenticated;
create policy "Anyone can read active destinations" on public.destinations
  for select to anon, authenticated using (is_active);

grant all on public.local_buddies, public.destinations, public.buddy_requests,
  public.buddy_request_history, public.admin_audit_log to service_role;
grant select on public.admin_travellers, public.admin_buddy_requests, public.admin_travel_plans to service_role;

-- Supabase lets every role run new functions by default.
revoke execute on function
  public.admin_account_ids(),
  public.admin_create_buddy_request(uuid, uuid, uuid, uuid, date, date, integer, text),
  public.admin_set_buddy_request_status(uuid, uuid, text, text),
  public.admin_delete_traveller(uuid, uuid),
  public.admin_stats(),
  public.admin_dashboard(integer)
  from public, anon, authenticated;
grant execute on function
  public.admin_account_ids(),
  public.admin_create_buddy_request(uuid, uuid, uuid, uuid, date, date, integer, text),
  public.admin_set_buddy_request_status(uuid, uuid, text, text),
  public.admin_delete_traveller(uuid, uuid),
  public.admin_stats(),
  public.admin_dashboard(integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- Destination images: public to view. No write policies, so only the admin API can upload.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('destination-images', 'destination-images', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

commit;
