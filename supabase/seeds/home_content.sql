-- The Home content that used to be built into the app. Run once, after uploading app-media/ to the bucket.
-- Does nothing if there is already any content besides the categories.
insert into public.app_media_items
  (placement, sort_order, title, subtitle, badge_text, caption, slogan, distance_label, rating_label,
   duration_label, adult_price, child_price, tags, storage_path, image_url)
select v.placement, v.sort_order, v.title, v.subtitle, v.badge_text, v.caption, v.slogan, v.distance_label,
  v.rating_label, v.duration_label, v.adult_price, v.child_price, v.tags::text[], v.image,
  'https://dkaqkhswdgwyuwsfxvix.supabase.co/storage/v1/object/public/app-media/' || v.image
from (values
  ('hero_banner', 1, E'Rushikonda\nBlue Flag Beach', 'Surfing, Water Sports & Scenic Views', 'ADVENTURE & WATER SPORTS', 'Adventure & Water Sports • Visakhapatnam', E'Where the Ocean\nMeets Adventure', '6.2 km', '4.8 (2.4K)', '2 – 3 hours', 499, 299, '{}', 'booking_rushikonda.png'),
  ('hero_banner', 2, E'Araku Valley &\nCoffee Hills', 'Waterfalls, Plantations & Borra Caves', 'NATURE & HILL RESORT', 'Nature & Hill Resort • Visakhapatnam', E'Serenity in the\nEastern Ghats', '114 km', '4.9 (3.8K)', '2 – 3 hours', 499, 299, '{}', 'booking_araku_hq.png'),
  ('hero_banner', 3, E'Kailasagiri\nHilltop Park', 'Panoramic Coastal Views & Ropeway', 'SCENIC PANORAMA', 'Scenic Panorama • Visakhapatnam', E'Above the Clouds\nOverlooking Sea', '8.5 km', '4.7 (1.9K)', '2 – 3 hours', 499, 299, '{}', 'booking_kailasagiri.png'),
  ('hero_banner', 4, E'Yarada Beach &\nCliff Coast', 'Golden Sands Surrounded by Green Hills', 'GOLDEN COAST RETREAT', 'Golden Coast Retreat • Visakhapatnam', E'Untouched Beauty\nOf Vizag Coast', '15.0 km', '4.8 (2.1K)', '2 – 3 hours', 499, 299, '{}', 'booking_yarada.png'),
  ('hero_banner', 5, E'Dolphin''s Nose\n& Lighthouse', 'Historic Promontory & Coastal Views', 'HERITAGE & CLIFFS', 'Heritage & Cliffs • Visakhapatnam', E'Historic Beacon\nBy the Ocean', '12.3 km', '4.6 (1.5K)', '2 – 3 hours', 499, 299, '{}', 'booking_dolphins_nose.png'),
  ('featured_experience', 1, 'Visakhapatnam Getaway', '3 Days • Beach • Food • Culture', null, 'Beaches & Culture • Visakhapatnam', null, null, '4.8 (2.1K)', '3 Days', 6999, 4499, '{}', 'booking_rk_beach.png'),
  ('featured_experience', 2, 'Araku Valley Escape', '2 Days • Nature • Waterfalls • Hills', null, 'Nature & Hills • Visakhapatnam', null, null, '4.8 (2.1K)', '2 Days', 4999, 2999, '{}', 'booking_araku_hq.png'),
  ('destination', 1, 'Rushikonda', 'Beach & Water Sports', null, 'Beach & Water Sports • Visakhapatnam', null, null, '4.8 (2.1K)', '2 – 3 hours', 499, 299, '{}', 'booking_rushikonda.png'),
  ('destination', 2, 'Araku Valley', 'Hills & Nature', null, 'Hills & Nature • Visakhapatnam', null, null, '4.8 (2.1K)', '2 – 3 hours', 499, 299, '{}', 'booking_araku_hq.png'),
  ('destination', 3, 'Kailasagiri', 'View Point', null, 'View Point • Visakhapatnam', null, null, '4.8 (2.1K)', '2 – 3 hours', 499, 299, '{}', 'booking_kailasagiri.png'),
  ('destination', 4, 'Yarada Beach', 'Beach & Adventure', null, 'Beach & Adventure • Visakhapatnam', null, null, '4.8 (2.1K)', '2 – 3 hours', 499, 299, '{}', 'booking_yarada.png'),
  ('recommendation', 1, '7-Day Vizag & Araku Explorer', 'Perfect balance of adventure, relaxation and local experiences.', null, 'Heritage & Hills • Visakhapatnam', null, null, '4.8 (2.1K)', '7 Days', 14999, 9999, '{Beaches,Hills,Culture,Nature}', 'booking_simhachalam.png'),
  ('plan_trip_banner', 1, 'Design Your Dream Trip', 'Choose destinations, dates & categories in seconds.', 'CUSTOM ITINERARY', null, null, null, null, null, null, null, '{}', 'booking_rushikonda.png')
) as v (placement, sort_order, title, subtitle, badge_text, caption, slogan, distance_label, rating_label,
  duration_label, adult_price, child_price, tags, image)
where not exists (select 1 from public.app_media_items where placement <> 'category');
