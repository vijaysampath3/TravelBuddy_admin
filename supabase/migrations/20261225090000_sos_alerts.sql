-- SOS alerts raised with the emergency button in the mobile app.
begin;

create table public.sos_alerts (
  -- Chosen by the app, so a retry after a lost connection never creates a second alert.
  id uuid primary key,
  alert_number bigint generated always as identity unique,
  alert_code text not null generated always as
    ('SOS-' || lpad(alert_number::text, greatest(6, length(alert_number::text)), '0')) stored,
  -- Not a foreign key: an alert must be saved even if the account has not been synced yet, and
  -- the record must outlive the account.
  user_uid text not null,
  -- What the app knew when the button was pressed.
  contact_name text,
  contact_email text,
  contact_phone text,
  emergency_contact_name text,
  emergency_contact_phone text,
  -- The latest known position. Empty until the phone finds one.
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  accuracy_m real check (accuracy_m >= 0),
  located_at timestamptz,
  status text not null default 'active'
    check (status in ('active', 'acknowledged', 'resolved', 'cancelled')),
  note text,
  acknowledged_at timestamptz,
  closed_at timestamptz,
  -- When the app last got through.
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint sos_alerts_position_check check ((latitude is null) = (longitude is null))
);
create index sos_alerts_status_idx on public.sos_alerts (status, created_at desc);
create index sos_alerts_created_idx on public.sos_alerts (created_at desc);
create unique index sos_alerts_open_key on public.sos_alerts (user_uid)
  where status in ('active', 'acknowledged');

alter table public.sos_alerts enable row level security;
revoke all on public.sos_alerts from public, anon, authenticated;
grant all on public.sos_alerts to service_role;

create view public.admin_sos_alerts with (security_invoker = true) as
select a.id, a.alert_code, a.user_uid,
  coalesce(a.contact_name, t.full_name, f.full_name, f.display_name, a.contact_email, f.email, 'Unnamed user') as person_name,
  coalesce(a.contact_email, f.email) as person_email,
  coalesce(a.contact_phone, t.phone_number, f.phone_number, f.firebase_phone) as person_phone,
  a.emergency_contact_name, a.emergency_contact_phone,
  a.latitude, a.longitude, a.accuracy_m, a.located_at,
  a.status, a.note, a.acknowledged_at, a.closed_at, a.last_seen_at, a.created_at
from public.sos_alerts a
left join public.firebase_users f on f.uid = a.user_uid
left join public.admin_travellers t on t.uid = a.user_uid;

revoke all on public.admin_sos_alerts from public, anon, authenticated;
grant select on public.admin_sos_alerts to service_role;

-- Creates an alert, or updates its position. Someone with an alert already open, for example after
-- restarting the app, continues that one. Returns the alert's id, code and status.
create function public.app_report_sos(
  p_uid text, p_id uuid, p_name text, p_email text, p_phone text,
  p_emergency_name text, p_emergency_phone text,
  p_latitude double precision, p_longitude double precision, p_accuracy real, p_located_at timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_alert public.sos_alerts;
begin
  -- One report per person at a time.
  perform pg_advisory_xact_lock(hashtextextended('sos:' || p_uid, 0));

  select * into v_alert from public.sos_alerts where id = p_id and user_uid = p_uid;
  if not found then
    select * into v_alert from public.sos_alerts
    where user_uid = p_uid and status in ('active', 'acknowledged');
  end if;

  if v_alert.id is null then
    insert into public.sos_alerts (id, user_uid, contact_name, contact_email, contact_phone,
      emergency_contact_name, emergency_contact_phone, latitude, longitude, accuracy_m, located_at)
    values (p_id, p_uid, p_name, p_email, p_phone,
      p_emergency_name, p_emergency_phone, p_latitude, p_longitude, p_accuracy, p_located_at)
    returning * into v_alert;
  elsif v_alert.status in ('active', 'acknowledged') then
    update public.sos_alerts set
      last_seen_at = now(),
      latitude = coalesce(p_latitude, latitude),
      longitude = coalesce(p_longitude, longitude),
      accuracy_m = case when p_latitude is null then accuracy_m else p_accuracy end,
      located_at = case when p_latitude is null then located_at else p_located_at end
    where id = v_alert.id
    returning * into v_alert;
  end if;

  return jsonb_build_object('id', v_alert.id, 'code', v_alert.alert_code, 'status', v_alert.status);
end;
$$;

-- The person says they are safe. Closes whichever alert they have open, since the app may never have
-- received the id of an alert it joined. The record stays, marked as cancelled.
create function public.app_cancel_sos(p_uid text)
returns void
language sql
set search_path = ''
as $$
  update public.sos_alerts set status = 'cancelled', closed_at = now(), last_seen_at = now()
  where user_uid = p_uid and status in ('active', 'acknowledged');
$$;

create function public.admin_set_sos_status(p_id uuid, p_status text, p_note text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status from public.sos_alerts where id = p_id for update;
  if not found then
    raise exception 'This alert no longer exists.' using errcode = 'P0002';
  end if;
  if not (
    (v_status = 'active' and p_status in ('acknowledged', 'resolved'))
    or (v_status = 'acknowledged' and p_status = 'resolved')
  ) then
    raise exception 'An alert that is % cannot be changed to %.', v_status, p_status;
  end if;
  update public.sos_alerts set
    status = p_status,
    note = coalesce(p_note, note),
    acknowledged_at = coalesce(acknowledged_at, now()),
    closed_at = case when p_status = 'resolved' then now() end
  where id = p_id;
end;
$$;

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
    'acknowledgedSos', (select count(*) from public.sos_alerts where status = 'acknowledged'));
$$;

revoke execute on function
  public.app_report_sos(text, uuid, text, text, text, text, text, double precision, double precision, real, timestamptz),
  public.app_cancel_sos(text),
  public.admin_set_sos_status(uuid, text, text)
  from public, anon, authenticated;
grant execute on function
  public.app_report_sos(text, uuid, text, text, text, text, text, double precision, double precision, real, timestamptz),
  public.app_cancel_sos(text),
  public.admin_set_sos_status(uuid, text, text)
  to service_role;

commit;
