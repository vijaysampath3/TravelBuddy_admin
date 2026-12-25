-- Lets the admin panel manage the app's Home categories, the Explore map and hotels.
begin;

-- Tags: the filter buttons above the Explore map. Each destination has one.
create table public.place_tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
    check (char_length(trim(name)) between 1 and 24 and lower(name) not in ('all', 'hotels')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index place_tags_name_key_ci on public.place_tags (lower(name));

insert into public.place_tags (name, sort_order) values
  ('Beaches', 1), ('Viewpoints', 2), ('Heritage', 3), ('Nature', 4);
-- Keeps any category already in use.
insert into public.place_tags (name, sort_order)
select category, 4 + row_number() over (order by category)
from (select distinct category from public.destinations) used
on conflict do nothing;

alter table public.destinations
  add constraint destinations_category_fkey foreign key (category)
    references public.place_tags (name) on update cascade,
  add column subtitle text,
  add column rating_label text,
  add column duration_label text,
  add column distance_label text,
  add column adult_price integer check (adult_price >= 0),
  add column child_price integer check (child_price >= 0);

create table public.hotels (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  address text,
  city text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  description text,
  phone text,
  website text,
  price_per_night integer check (price_per_night >= 0),
  rating_label text,
  amenities text[] not null default '{}',
  -- Object paths in the destination-images bucket; the first is the cover.
  image_paths text[] not null default '{}',
  -- OpenStreetMap ID of the imported hotels.
  source_id text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hotels_created_idx on public.hotels (created_at desc);

create trigger touch_updated_at before update on public.hotels
  for each row execute function public.set_updated_at();
create trigger touch_updated_at before update on public.place_tags
  for each row execute function public.set_updated_at();

-- Home categories: an icon or a small picture, and what tapping it opens.
alter table public.app_media_items
  add column icon text,
  add column color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  add column link text;

insert into public.app_content_sections (key, screen, title, sort_order)
values ('category', 'home', 'Categories', 0);
insert into public.app_media_items (placement, sort_order, title, icon, color, link, image_url) values
  ('category', 1, 'Explore', 'explore', '#FF5E36', 'explore', ''),
  ('category', 2, 'Hotels', 'hotel', '#3B82F6', 'hotels', ''),
  ('category', 3, 'Transport', 'bus', '#10B981', 'coming_soon', ''),
  ('category', 4, 'Car Rentals', 'key', '#8B5CF6', 'coming_soon', ''),
  ('category', 5, 'All', 'grid', '#F59E0B', 'explore', '');

create function public.admin_reorder_place_tags(p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.place_tags for update;
  if (select coalesce(array_agg(id order by id), '{}') from public.place_tags)
    is distinct from (select coalesce(array_agg(id order by id), '{}') from unnest(p_ids) as given(id)) then
    raise exception 'This list has changed. Refresh and try again.';
  end if;
  update public.place_tags tag
  set sort_order = given.position
  from unnest(p_ids) with ordinality as given(id, position)
  where tag.id = given.id and tag.sort_order <> given.position;
end;
$$;
revoke execute on function public.admin_reorder_place_tags(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_reorder_place_tags(uuid[]) to service_role;

alter table public.place_tags enable row level security;
alter table public.hotels enable row level security;
revoke all on public.place_tags, public.hotels from public, anon, authenticated;
grant select on public.place_tags, public.hotels to anon, authenticated;
grant all on public.place_tags, public.hotels to service_role;
create policy "Anyone can read active place tags" on public.place_tags
  for select to anon, authenticated using (is_active);
create policy "Anyone can read active hotels" on public.hotels
  for select to anon, authenticated using (is_active);

commit;
