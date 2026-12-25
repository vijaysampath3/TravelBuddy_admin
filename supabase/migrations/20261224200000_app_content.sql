-- App content the admin panel manages: sections of an app screen, and the banners and cards in them.
begin;

create table public.app_content_sections (
  key text primary key,
  screen text not null,
  title text not null check (char_length(title) between 1 and 40),
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create trigger set_app_content_sections_updated_at before update on public.app_content_sections
  for each row execute function public.set_updated_at();

insert into public.app_content_sections (key, screen, title, sort_order) values
  ('hero_banner', 'home', 'Featured banners', 1),
  ('featured_experience', 'home', 'Featured Experiences', 2),
  ('destination', 'home', 'Trending Destinations', 3),
  ('recommendation', 'home', 'AI Recommends For You', 4),
  ('plan_trip_banner', 'home', 'Plan My Trip', 5);

-- The section table replaces the fixed list of placements.
alter table public.app_media_items
  drop constraint app_media_items_placement_check,
  add constraint app_media_items_placement_fkey
    foreign key (placement) references public.app_content_sections (key),
  add column slogan text,
  add column duration_label text,
  add column adult_price integer check (adult_price >= 0),
  add column child_price integer check (child_price >= 0),
  add column tags text[] not null default '{}',
  add column starts_at timestamptz,
  add column ends_at timestamptz,
  add constraint app_media_items_schedule_check check (ends_at > starts_at);

create index app_media_items_storage_path_idx on public.app_media_items (storage_path);

-- The app only sees items that are switched on and inside their dates.
drop policy "Public reads active media or admin reads all" on public.app_media_items;
create policy "Public reads live media or admin reads all" on public.app_media_items
  for select to anon, authenticated
  using (
    (is_active
      and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at > now()))
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

alter table public.app_content_sections enable row level security;
create policy "Anyone can read app sections" on public.app_content_sections
  for select to anon, authenticated using (true);

revoke all on public.app_content_sections from public, anon, authenticated;
grant select on public.app_content_sections, public.app_media_items to anon, authenticated;
grant all on public.app_content_sections, public.app_media_items to service_role;

-- Saves a new order for every item in a section at once.
create function public.admin_reorder_content(p_placement text, p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.app_media_items where placement = p_placement for update;
  if (select coalesce(array_agg(id order by id), '{}') from public.app_media_items where placement = p_placement)
    is distinct from (select coalesce(array_agg(id order by id), '{}') from unnest(p_ids) as given(id)) then
    raise exception 'This list has changed. Refresh and try again.';
  end if;
  update public.app_media_items item
  set sort_order = given.position
  from unnest(p_ids) with ordinality as given(id, position)
  where item.id = given.id and item.sort_order <> given.position;
end;
$$;
revoke execute on function public.admin_reorder_content(text, uuid[]) from public, anon, authenticated;
grant execute on function public.admin_reorder_content(text, uuid[]) to service_role;

commit;
