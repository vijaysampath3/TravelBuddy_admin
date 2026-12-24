-- Travellers now come from Firebase Auth, where the mobile app signs people in.
-- firebase_users is a copy kept up to date by the admin API. An admin marks each person as a
-- traveller or a local buddy, because Firebase does not record which one they are.

begin;

do $$
begin
  if exists (select 1 from public.buddy_requests)
    or exists (select 1 from public.local_buddies where firebase_uid is not null)
    or exists (select 1 from public.traveller_profiles where account_status <> 'active') then
    raise exception 'Buddy requests, linked buddies or suspended travellers exist; they need converting first.';
  end if;
end;
$$;

create table public.firebase_users (
  uid text primary key,
  -- Copied from Firebase on every sync.
  email text,
  email_verified boolean not null default false,
  display_name text,
  firebase_phone text,
  photo_url text,
  providers text[] not null default '{}',
  account_status text not null default 'active'
    check (account_status in ('active', 'inactive', 'suspended')),
  created_at timestamptz not null,
  last_sign_in_at timestamptz,
  synced_at timestamptz not null default now(),
  -- Set when the account no longer exists in Firebase.
  removed_at timestamptz,
  -- Set by an admin.
  role text check (role in ('traveller', 'buddy')),
  full_name text,
  phone_number text,
  nationality text,
  gender text check (gender in ('male', 'female', 'other', 'prefer_not_to_say')),
  date_of_birth date,
  avatar_url text
);
create index firebase_users_role_idx on public.firebase_users (role, created_at desc);

alter table public.firebase_users enable row level security;
revoke all on public.firebase_users from public, anon, authenticated;
grant all on public.firebase_users to service_role;

-- ---------------------------------------------------------------------------
-- Replace the parts of the first version that used Supabase logins as travellers
-- ---------------------------------------------------------------------------
drop view public.admin_buddy_requests;
drop view public.admin_travellers;
drop function public.admin_delete_traveller(uuid, uuid);
drop function public.admin_create_buddy_request(uuid, uuid, uuid, uuid, date, date, integer, text);

-- Status now lives in firebase_users. Nothing else used this column.
drop trigger guard_account_status on public.traveller_profiles;
drop function public.guard_traveller_account_status();
alter table public.traveller_profiles drop column account_status;

alter table public.buddy_requests drop constraint buddy_requests_traveller_id_fkey;
alter table public.buddy_requests alter column traveller_id type text using traveller_id::text;
alter table public.buddy_requests add constraint buddy_requests_traveller_id_fkey
  foreign key (traveller_id) references public.firebase_users (uid) on delete restrict;

-- Buddies imported from Firebase start with only a name and email.
alter table public.local_buddies alter column phone_number drop not null;
alter table public.local_buddies alter column city drop not null;
alter table public.local_buddies add constraint local_buddies_firebase_uid_fkey
  foreign key (firebase_uid) references public.firebase_users (uid) on delete set null;

-- Supabase logins that can be matched to a Firebase account: confirmed email, not an admin.
-- SECURITY DEFINER because the API role cannot read auth.users.
create function public.admin_supabase_logins()
returns table (user_id uuid, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select id, lower(users.email::text) from auth.users
  where email_confirmed_at is not null
    and users.email is not null
    and coalesce(raw_app_meta_data ->> 'role', '') <> 'admin';
$$;

create view public.admin_travellers with (security_invoker = true) as
select f.uid,
  coalesce(nullif(p.full_name, 'Traveller'), f.full_name, f.display_name, f.email, 'Unnamed user') as full_name,
  f.email, f.email_verified,
  coalesce(p.phone_number, f.phone_number, f.firebase_phone) as phone_number,
  coalesce(p.nationality, f.nationality) as nationality,
  coalesce(p.gender, f.gender) as gender,
  coalesce(p.date_of_birth, f.date_of_birth) as date_of_birth,
  coalesce(p.avatar_url, f.avatar_url, f.photo_url) as avatar_url,
  f.providers, f.account_status, f.created_at, f.last_sign_in_at,
  p.user_id as supabase_user_id
from public.firebase_users f
left join public.admin_supabase_logins() s on s.email = lower(f.email)
left join public.traveller_profiles p on p.user_id = s.user_id
where f.role = 'traveller' and f.removed_at is null;

create view public.admin_unassigned_users with (security_invoker = true) as
select uid, coalesce(display_name, email, 'Unnamed user') as full_name, email, firebase_phone as phone_number,
  photo_url as avatar_url, providers, account_status, created_at, last_sign_in_at
from public.firebase_users
where role is null and removed_at is null;

create view public.admin_buddy_requests with (security_invoker = true) as
select
  r.id,
  'BR-' || lpad(r.request_number::text, greatest(6, length(r.request_number::text)), '0') as request_code,
  r.traveller_id,
  coalesce(t.full_name, f.full_name, f.display_name, f.email, 'Unnamed user') as traveller_name,
  f.email as traveller_email,
  coalesce(t.phone_number, f.phone_number, f.firebase_phone) as traveller_phone,
  r.buddy_id, b.full_name as buddy_name, b.email as buddy_email, b.phone_number as buddy_phone,
  r.destination_id, d.name as destination_name, d.city as destination_city,
  d.state as destination_state, d.latitude, d.longitude,
  r.start_date, r.end_date, r.group_size, r.message, r.status,
  r.responded_at, r.closed_at, r.created_at, r.updated_at
from public.buddy_requests r
join public.firebase_users f on f.uid = r.traveller_id
left join public.admin_travellers t on t.uid = r.traveller_id
join public.local_buddies b on b.id = r.buddy_id
join public.destinations d on d.id = r.destination_id;

-- ---------------------------------------------------------------------------
-- Sync and role changes
-- ---------------------------------------------------------------------------
create function public.admin_sync_firebase_users(p_users jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- An empty list is far more likely to be a mistake than every account being deleted.
  if jsonb_array_length(p_users) = 0 then
    return;
  end if;

  insert into public.firebase_users as f
    (uid, email, email_verified, display_name, firebase_phone, photo_url, providers,
     account_status, created_at, last_sign_in_at, synced_at)
  select u.uid, u.email, u.email_verified, u.display_name, u.phone, u.photo_url, u.providers,
    case when u.disabled then 'suspended' else 'active' end, u.created_at, u.last_sign_in_at, now()
  from jsonb_to_recordset(p_users) as u(
    uid text, email text, email_verified boolean, display_name text, phone text, photo_url text,
    providers text[], disabled boolean, created_at timestamptz, last_sign_in_at timestamptz)
  on conflict (uid) do update set
    email = excluded.email,
    email_verified = excluded.email_verified,
    display_name = excluded.display_name,
    firebase_phone = excluded.firebase_phone,
    photo_url = excluded.photo_url,
    providers = excluded.providers,
    -- Follow changes made in the Firebase console, keeping "inactive" and "suspended" apart.
    account_status = case
      when (excluded.account_status = 'active') = (f.account_status = 'active') then f.account_status
      else excluded.account_status end,
    last_sign_in_at = excluded.last_sign_in_at,
    synced_at = excluded.synced_at,
    removed_at = null;

  update public.firebase_users set removed_at = now()
  where removed_at is null
    and uid not in (select value ->> 'uid' from jsonb_array_elements(p_users));

  update public.local_buddies b set account_status = f.account_status
  from public.firebase_users f
  where f.uid = b.firebase_uid and b.account_status <> f.account_status;
end;
$$;

-- p_role is 'traveller', 'buddy', or null to put a traveller back in the unassigned list.
create function public.admin_assign_role(p_uid text, p_role text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_user public.firebase_users;
  v_buddy public.local_buddies;
begin
  select * into v_user from public.firebase_users where uid = p_uid and removed_at is null for update;
  if not found then
    raise exception 'This user no longer exists in Firebase.' using errcode = 'P0002';
  end if;
  if v_user.role is not distinct from p_role then
    return;
  end if;
  if v_user.role = 'buddy' then
    raise exception 'This person is a local buddy. Delete their buddy record to change this.';
  end if;
  if v_user.role = 'traveller' and exists (select 1 from public.buddy_requests where traveller_id = p_uid) then
    raise exception 'This traveller has buddy requests, so they must stay a traveller.';
  end if;

  if p_role = 'buddy' then
    if v_user.email is null then
      raise exception 'This account has no email address, so it cannot be made a local buddy.';
    end if;
    select * into v_buddy from public.local_buddies where lower(email) = lower(v_user.email) for update;
    if found then
      if v_buddy.firebase_uid is not null then
        raise exception 'Another account is already linked to the buddy with this email.';
      end if;
      update public.local_buddies set firebase_uid = p_uid, account_status = v_user.account_status
      where id = v_buddy.id;
    else
      insert into public.local_buddies (firebase_uid, full_name, email, phone_number, avatar_url, account_status, created_at)
      values (p_uid, coalesce(v_user.display_name, v_user.email), lower(v_user.email), v_user.firebase_phone,
        v_user.photo_url, v_user.account_status, v_user.created_at);
    end if;
  end if;
  update public.firebase_users set role = p_role where uid = p_uid;
end;
$$;

-- Deleting a buddy record returns their app account to the unassigned list.
create function public.unassign_deleted_buddy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.firebase_users set role = null where uid = old.firebase_uid;
  return null;
end;
$$;
create trigger unassign_deleted_buddy after delete on public.local_buddies
  for each row when (old.firebase_uid is not null) execute function public.unassign_deleted_buddy();

-- Deletes our records and any matching Supabase login. The API then deletes the Firebase account.
create function public.admin_delete_traveller(p_uid text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supabase_id uuid;
begin
  perform 1 from public.firebase_users where uid = p_uid and role = 'traveller' for update;
  if not found then
    raise exception 'This traveller no longer exists.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.buddy_requests where traveller_id = p_uid) then
    raise exception 'This traveller has buddy requests, so their record must be kept. Deactivate the account instead.';
  end if;
  select supabase_user_id into v_supabase_id from public.admin_travellers where uid = p_uid;
  delete from public.firebase_users where uid = p_uid;
  -- Their profile, preferences and travel plans are removed with the login (on delete cascade).
  delete from auth.users where id = v_supabase_id;
end;
$$;

create function public.admin_create_buddy_request(
  p_admin uuid, p_traveller text, p_buddy uuid, p_destination uuid,
  p_start date, p_end date, p_group_size integer, p_message text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform 1 from public.firebase_users
    where uid = p_traveller and role = 'traveller' and account_status = 'active' and removed_at is null for share;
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

-- Same as before, except that the traveller check reads firebase_users.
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
    perform 1 from public.firebase_users
      where uid = v_request.traveller_id and account_status = 'active' and removed_at is null for share;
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

alter function public.admin_stats() rename to admin_base_stats;
create function public.admin_stats()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.admin_base_stats()
    || jsonb_build_object('unassignedUsers', (select count(*) from public.admin_unassigned_users));
$$;

revoke all on public.admin_travellers, public.admin_unassigned_users, public.admin_buddy_requests
  from public, anon, authenticated;
grant select on public.admin_travellers, public.admin_unassigned_users, public.admin_buddy_requests to service_role;

revoke execute on function
  public.admin_supabase_logins(),
  public.admin_sync_firebase_users(jsonb),
  public.admin_assign_role(text, text),
  public.admin_delete_traveller(text),
  public.admin_create_buddy_request(uuid, text, uuid, uuid, date, date, integer, text),
  public.admin_stats()
  from public, anon, authenticated;
grant execute on function
  public.admin_supabase_logins(),
  public.admin_sync_firebase_users(jsonb),
  public.admin_assign_role(text, text),
  public.admin_delete_traveller(text),
  public.admin_create_buddy_request(uuid, text, uuid, uuid, date, date, integer, text),
  public.admin_stats()
  to service_role;

commit;
