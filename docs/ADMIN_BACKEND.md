# Admin backend

The panel signs in with Supabase Auth, then sends every read and write to one Supabase Edge Function, `admin-api`. The function checks the caller's token and admin role on every request before using the project's secret key. Supabase supplies that key to the function; it is never in this repo or the browser.

- Database: `supabase/migrations/20261224090000_admin_backend.sql` , `20261224160000_firebase_users.sql`, `20261224180000_app_register_role.sql`, `20261224200000_app_content.sql`, `20261224220000_places_and_hotels.sql`, `20261224230000_reels.sql`, `20261225090000_sos_alerts.sql` and `20261226090000_trip_bookings.sql`
- API: `supabase/functions/admin-api/`
- Browser client: `src/lib/adminApi.ts`

## Set up

Run these from this folder. Take a database backup first (Dashboard > Database > Backups).

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote --dry-run     # lists the migrations not applied yet
npx supabase db push --remote
npx supabase functions deploy admin-api
npx supabase functions deploy app-role
npx supabase functions deploy app-sos
npx supabase functions deploy app-bookings
```

To make an account an admin, run this in the SQL Editor, then choose "Check again" in the panel or sign in again:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'you@example.com';
```

To remove access, run `update auth.users set raw_app_meta_data = raw_app_meta_data - 'role' where email = '...'`. The API refuses the account from its next request.

### Check the existing tables

The migration leaves the policies on the three original tables alone. Confirm that row level security is on for each:

```sql
select relname, relrowsecurity from pg_class
where oid in ('public.traveller_profiles'::regclass, 'public.buddy_preferences'::regclass, 'public.travel_plans'::regclass);

select tablename, policyname, roles, cmd, qual from pg_policies where schemaname = 'public';
```

## Environment variables

| Where | Name | Value |
|---|---|---|
| `.env` and your web host | `VITE_SUPABASE_URL` | Project URL |
| `.env` and your web host | `VITE_SUPABASE_ANON_KEY` | Publishable (or anon) key |
| Edge Function secret | `FIREBASE_SERVICE_ACCOUNT` | The full JSON of a Firebase service account key. Never put it in `.env` or this repo |
| Edge Function secret | `ADMIN_ALLOWED_ORIGINS` | Comma-separated panel addresses. Defaults to localhost ports 5173 and 4173, so set it before deploying the panel |

```bash
npx supabase secrets set ADMIN_ALLOWED_ORIGINS=https://admin.example.com,http://localhost:5173
```

`SUPABASE_URL` and `SUPABASE_SECRET_KEYS` (or the older `SUPABASE_SERVICE_ROLE_KEY`) are supplied to the function by Supabase. Do not set them yourself.

## Database

| Table | Purpose |
|---|---|
| `firebase_users` | A copy of the app's Firebase accounts, plus the role an admin gives each one (`traveller`, `buddy` or none yet) |
| `traveller_profiles` (existing) | Gains `avatar_url`. Matched to a Firebase account by confirmed email |
| `admin_travellers` (view) | Firebase accounts marked as travellers, with their profile details but no passport details |
| `local_buddies` | Buddy records, separate from travellers |
| `destinations` | Destinations. The apps can read active ones |
| `app_content_sections` | Sections of an app screen: heading, and whether it shows. The apps can read them |
| `app_media_items` | The banners and cards in each section. The apps can read the ones that are switched on and inside their dates |
| `place_tags` | Filter buttons above the app's Explore map. Every destination has one, by name; renaming a tag updates its destinations. Hiding a tag hides its destinations in the app |
| `hotels` | Hotels on the app's map. The apps can read active ones |
| `reels` | The app's Reels feed. The apps can read the ones that are switched on and inside their dates |
| `buddy_requests` | Links a traveller, a buddy and a destination |
| `buddy_request_history` | Written by a trigger on every status change |
| `sos_alerts` | Emergency alerts from the app, with the latest position. One open alert per person. The panel reads the `admin_sos_alerts` view |
| `trip_bookings` | Trips booked in the app. `payment_status` stays `not_collected` until a payment gateway is connected; the prices come from the app and are not checked. The panel reads the `admin_trip_bookings` view |
| `admin_audit_log` | Who changed what |

Everything new has row level security on. Apart from reading active destinations and live app content, only the admin API has access. Destination and hotel images are in the public `destination-images` bucket, which only the admin API can write to. App content images are in the public `app-media` bucket.

### App content

The mobile app's Home screen loads `app_content_sections` with its `app_media_items` when the app opens, when it comes back to the front, when Home is tapped and on pull to refresh. It keeps the last copy for offline use, and shows its built-in content until the first load. An empty or hidden section is left out.

The `category` section is the row of icons. Its items use `icon` (a name from `src/lib/categoryIcons.ts`), `color`, an optional picture, and `link`: `explore`, `hotels`, `plan_trip`, `my_plans`, `coming_soon` or `tag:<place tag id>`.

The Explore map loads `place_tags`, `destinations` and `hotels` the same way. A destination without an adult price is a guide that cannot be booked. A hotel with any details beyond its name and address opens a details page.

Reels work the same way. Videos and covers are in the public `reel-media` bucket (30 MB per file). The browser uploads a video straight to storage with a one-time link from the admin API. The app downloads each video once and keeps the last 20. Covers with the same name as one built into the app (`reel_*.jpg`) are shown from the app instead. The videos are only in the bucket, so do not delete them there.

The Home content that was built into the app was loaded once, from `supabase/seeds/`. For a new project, upload `supabase/seeds/app-media/` to the `app-media` bucket, change the project address in `home_content.sql` and run it. Then upload `supabase/seeds/destination-images/` to the `destination-images` bucket and run `places_and_hotels.sql`. For reels, copy the five `reel_*.mp4` videos from an existing project's `reel-media` bucket, and the app's `assets/images/reel_*.jpg`, to `reel-media` and run `reels.sql`. The hotel names and locations are from OpenStreetMap (ODbL).

Allowed request status changes, enforced by a database trigger:

- `pending` to `accepted`, `rejected` or `cancelled`
- `accepted` to `completed` or `cancelled`

Accepting needs a verified, active buddy, an active traveller and dates that have not passed. A trip cannot be completed before it starts. "Today" is the date in India.

## API

Base URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/admin-api`

Send `apikey: <publishable key>` and `Authorization: Bearer <admin's access token>` with each request. Bodies are JSON unless noted.

Lists accept `page`, `pageSize` (up to 50, default 10) and `search`, and return `{ rows, total, page, pageSize }`.

| Method and path | Purpose | Filters or body |
|---|---|---|
| `GET /me` | The signed-in admin | |
| `GET /stats` | Totals | |
| `GET /dashboard` | Totals, chart data, activity, top destinations | `days` = 30 or 90 |
| `POST /app-users/sync` | Update the copy of Firebase accounts. The panel calls it when it opens | |
| `GET /app-users/unassigned` | Accounts not yet marked as traveller or buddy | |
| `POST /app-users/:uid/role` | Mark an account | `role`: `traveller`, `buddy`, or `null` to undo a traveller |
| `GET /travellers` | List travellers | `status` |
| `GET /travellers/:id` | Profile, preferences, plans, recent requests | |
| `PATCH /travellers/:id` | Edit | `full_name`, `phone_number`, `nationality`, `gender`, `date_of_birth`, `avatar_url` |
| `POST /travellers/:id/status` | Set account status | `status` (`active`, `inactive`, `suspended`), `reason` |
| `DELETE /travellers/:id` | Delete the Firebase login, profile and data | |
| `GET /buddies` | List buddies | `status`, `verification` |
| `POST /buddies` | Add | `full_name`, `email`, `phone_number`, `city`, `country`, `languages[]`; optional `state`, `areas_covered[]`, `interests[]`, `guide_experience`, `about`, `avatar_url` |
| `GET /buddies/:id` | Profile and recent requests | |
| `PATCH /buddies/:id` | Edit | Any field above |
| `POST /buddies/:id/status` | Set account status | `status`, `reason` |
| `POST /buddies/:id/verification` | Approve or reject | `status` (`pending`, `verified`, `rejected`), `note` (required to reject) |
| `DELETE /buddies/:id` | Delete | |
| `GET /requests` | List requests | `status` |
| `POST /requests` | Create | `traveller_id`, `buddy_id`, `destination_id`, `start_date`, `end_date`, `group_size`, optional `message` |
| `GET /requests/:id` | Request and its history | |
| `POST /requests/:id/status` | Change status | `status`, `note` (required to reject or cancel) |
| `GET /sos` | List SOS alerts | `status` (`active`, `acknowledged`, `resolved`, `cancelled`) |
| `GET /sos/:id` | One alert, with its latest position | |
| `POST /sos/:id/status` | Respond to an alert | `status` (`acknowledged`, `resolved`), `note` |
| `GET /destinations` | List destinations | `category`, `active`, `featured` |
| `POST /destinations` | Add | `name`, `description`, `city`, `state`, `country`, `latitude`, `longitude`, `category` (a tag name); optional `subtitle`, `rating_label`, `duration_label`, `distance_label`, `adult_price`, `child_price`, `best_season`, `estimated_budget`, `is_featured`, `is_active`, `image_paths[]` |
| `GET /destinations/:id` | One destination | |
| `PATCH /destinations/:id` | Edit | Any field above |
| `DELETE /destinations/:id` | Delete it and its images | |
| `POST /destinations/images` | Upload an image; returns `{ path, url }` | Multipart `file`: JPG, PNG or WebP, up to 5 MB |
| `GET /place-tags` | Tags, with the number of destinations using each | |
| `POST /place-tags` | Add | `name`; optional `is_active` |
| `PATCH /place-tags/:id` | Edit | Any field above |
| `DELETE /place-tags/:id` | Delete a tag no destination uses | |
| `POST /place-tags/order` | Reorder | `ids[]` with every tag in the new order |
| `GET /hotels` | List hotels | `active` |
| `POST /hotels` | Add | `name`, `city`, `latitude`, `longitude`; optional `address`, `description`, `phone`, `website`, `price_per_night`, `rating_label`, `amenities[]`, `is_active`, `image_paths[]` |
| `GET /hotels/:id` | One hotel | |
| `PATCH /hotels/:id` | Edit | Any field above |
| `DELETE /hotels/:id` | Delete it and its images | |
| `POST /hotels/images` | Upload an image; returns `{ path, url }` | Multipart `file`: JPG, PNG or WebP, up to 5 MB |
| `GET /reels` | All reels, live or not | |
| `POST /reels` | Add | `title`, `location`, `description`, `image_path`; optional `video_path`, `tags[]`, `facts[]` (`icon`, `label`, `value`), `highlights[]`, `tips[]`, `is_active`, `starts_at`, `ends_at` |
| `PATCH /reels/:id` | Edit | Any field above |
| `DELETE /reels/:id` | Delete it, its video and its cover | |
| `POST /reels/order` | Reorder | `ids[]` with every reel in the new order |
| `POST /reels/images` | Upload a cover; returns `{ path, url }` | Multipart `file`: JPG, PNG or WebP, up to 5 MB |
| `POST /reels/videos` | Start a video upload; returns `{ path, token }` for Supabase Storage's `uploadToSignedUrl` | |
| `GET /content` | App sections and all their items, live or not | |
| `POST /content` | Add an item | `placement` (a section key), `title`, `storage_path` (for `category`: `icon` and `link` instead); optional `color`, `subtitle`, `badge_text`, `caption`, `slogan`, `distance_label`, `rating_label`, `duration_label`, `adult_price`, `child_price`, `tags[]`, `is_active`, `starts_at`, `ends_at` |
| `PATCH /content/:id` | Edit an item | Any field above except `placement` |
| `DELETE /content/:id` | Delete it, and its image if nothing else uses it | |
| `POST /content/order` | Reorder a section | `placement`, `ids[]` with every item in the new order |
| `PATCH /content/sections` | Edit a section | `key`; `title`, `is_visible` |
| `POST /content/images` | Upload an image; returns `{ path, url }` | Multipart `file`: JPG, PNG or WebP, up to 5 MB |
| `GET /bookings` | List booked trips | `timing` (`upcoming`, `past`, `undated`) |
| `GET /travel-plans` | List saved travel plans | |
| `GET /live-trips` | Accepted requests under way today | |

### `app-role` (for the mobile app)

`POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/app-role` with `{ "role": "traveller" }` or `{ "role": "buddy" }` and `Authorization: Bearer <Firebase ID token>`. The app calls it after sign-in. It returns the saved role; the first choice is kept, and `null` means an admin needs to sort the account.

### `app-sos` (for the mobile app)

`POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/app-sos` with `Authorization: Bearer <Firebase ID token>`.

- `{ "action": "report", "id": "<uuid made by the app>", "position": { "latitude", "longitude", "accuracy", "at" }, "name", "phone", "emergency_name", "emergency_phone" }` raises the alert, or updates its position. Everything except `action` and `id` is optional. It returns `{ id, code, status }`. The app repeats it about every 15 seconds while it is open, and stops when `status` is `resolved` or `cancelled`.
- `{ "action": "cancel" }` closes the person's open alert as cancelled.

The panel checks for new alerts every 15 seconds. Nothing is sent by email, SMS or push, so an alert is only noticed while the panel is open.

### `app-bookings` (for the mobile app)

`POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/app-bookings` with `Authorization: Bearer <Firebase ID token>`.

- `{ "action": "create", "booking": { ... } }` saves a trip and returns `{ booking }` with its `booking_code`. The app makes the `id`, so sending the same booking again does not book twice. See `requestBody` in the function for the fields.
- `{ "action": "list" }` returns `{ bookings }`: the person's own trips, newest first.

### Errors

Admin API errors look like `{ "error": { "code", "message", "fields" } }`, where `fields` maps form fields to messages.

| Status | Meaning |
|---|---|
| 401 | Not signed in, or the session expired |
| 403 | Not an admin, or the action targets an admin account |
| 404 | No such record or endpoint |
| 409 | Duplicate, in use, or not allowed in the current state |
| 413, 422 | Image too large; invalid values |
| 500, 502 | Server, database or storage problem; see the function logs |
