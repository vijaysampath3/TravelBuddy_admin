# Admin backend

The panel signs in with Supabase Auth, then sends every read and write to one Supabase Edge Function, `admin-api`. The function checks the caller's token and admin role on every request before using the project's secret key. Supabase supplies that key to the function; it is never in this repo or the browser.

- Database: `supabase/migrations/20261224090000_admin_backend.sql` , `20261224160000_firebase_users.sql` and `20261224180000_app_register_role.sql`
- API: `supabase/functions/admin-api/`
- Browser client: `src/lib/adminApi.ts`

## Set up

Run these from this folder. Take a database backup first (Dashboard > Database > Backups).

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote --dry-run     # should list only the admin_backend migration
npx supabase db push --remote
npx supabase functions deploy admin-api
npx supabase functions deploy app-role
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
| `buddy_requests` | Links a traveller, a buddy and a destination |
| `buddy_request_history` | Written by a trigger on every status change |
| `admin_audit_log` | Who changed what |

Everything new has row level security on. Apart from reading active destinations, only the admin API has access. Images are in the public `destination-images` bucket, which only the admin API can write to.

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
| `GET /destinations` | List destinations | `category`, `active`, `featured` |
| `POST /destinations` | Add | `name`, `description`, `city`, `state`, `country`, `latitude`, `longitude`, `category`; optional `best_season`, `estimated_budget`, `is_featured`, `is_active`, `image_paths[]` |
| `GET /destinations/:id` | One destination | |
| `PATCH /destinations/:id` | Edit | Any field above |
| `DELETE /destinations/:id` | Delete it and its images | |
| `POST /destinations/images` | Upload an image; returns `{ path, url }` | Multipart `file`: JPG, PNG or WebP, up to 5 MB |
| `GET /travel-plans` | List saved travel plans | |
| `GET /live-trips` | Accepted requests under way today | |

### `app-role` (for the mobile app)

`POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/app-role` with `{ "role": "traveller" }` or `{ "role": "buddy" }` and `Authorization: Bearer <Firebase ID token>`. The app calls it after sign-in. It returns the saved role; the first choice is kept, and `null` means an admin needs to sort the account.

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
