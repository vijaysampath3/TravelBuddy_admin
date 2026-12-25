-- Lets the admin panel manage the app's Reels.
begin;

create table public.reels (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  location text not null,
  description text not null,
  -- Object paths in the reel-media bucket. Without a video the reel is a still image.
  image_path text not null,
  video_path text,
  tags text[] not null default '{}',
  -- [{ "icon", "label", "value" }]
  facts jsonb not null default '[]' check (jsonb_typeof(facts) = 'array'),
  highlights text[] not null default '{}',
  tips text[] not null default '{}',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reels_schedule_check check (ends_at > starts_at)
);

create trigger touch_updated_at before update on public.reels
  for each row execute function public.set_updated_at();

create function public.admin_reorder_reels(p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.reels for update;
  if (select coalesce(array_agg(id order by id), '{}') from public.reels)
    is distinct from (select coalesce(array_agg(id order by id), '{}') from unnest(p_ids) as given(id)) then
    raise exception 'This list has changed. Refresh and try again.';
  end if;
  update public.reels reel
  set sort_order = given.position
  from unnest(p_ids) with ordinality as given(id, position)
  where reel.id = given.id and reel.sort_order <> given.position;
end;
$$;
revoke execute on function public.admin_reorder_reels(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_reorder_reels(uuid[]) to service_role;

alter table public.reels enable row level security;
revoke all on public.reels from public, anon, authenticated;
grant select on public.reels to anon, authenticated;
grant all on public.reels to service_role;
create policy "Anyone can read live reels" on public.reels
  for select to anon, authenticated
  using (
    is_active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

-- Public to view. No write policies: uploads need the admin API or a one-time link from it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reel-media', 'reel-media', true, 31457280,
  array['video/mp4', 'image/jpeg', 'image/png', 'image/webp']);

commit;
