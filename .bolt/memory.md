# Project memory

## Product intent & audience

- Travel-themed admin panel ("Travel Buddy") built in React (Vite) for internal admins/operators managing a travel product.
- Flow: login screen first, then a full dashboard matching a provided reference image.
- Dashboard sections: KPI overview, analytics (interactive tabs, date filter), activity feed, trip distribution chart, destination cards with real photography, notifications, admin/account menu, sign-out.
- Live Trip Monitoring maps the destinations of accepted buddy requests whose dates include today (MapLibre, OpenStreetMap data).

## Brand personality & voice

- Friendly, warm travel-brand tone (orange-and-cream palette from the reference).
- Polished and production-worthy rather than generic dashboard boilerplate.

## Visual design & UX direction

- Orange-and-cream core palette; real destination photography on destination cards.
- Compact left sidebar covering all sections; adapts to responsive mobile navigation.
- Dashboard layout: KPI cards on top, analytics area, activity feed, destination grid.
- Live Trip Monitoring: map-centric layout with active-trip markers, trip list sidebar, status indicators; clear fallback UI when the map can't load.
- Interactions: analytics tabs, date-range filter, notification and account dropdowns, trip selection on the map.
- Icons via lucide-react; Tailwind utilities; `@/` module aliases.

## Decisions, constraints & rationale

- Stack: Vite + React, Tailwind CSS, Supabase for email/password auth, MapLibre GL with OpenStreetMap data (OpenFreeMap tiles, no API key) for live trip monitoring.
- Auth gates the dashboard; sign-out returns to login.
- There is no preview mode or sample data. Only accounts with app_metadata.role = 'admin' can open the panel. No credentials stored in code or memory.
- All data goes through the `admin-api` Supabase Edge Function, which checks the admin role on every request. See docs/ADMIN_BACKEND.md.
- The trip map shows a fallback message if the tiles, WebGL, or the map code fail to load.
- Kept to default tooling (Tailwind, lucide-react, hooks); no extra UI/icon packages (maplibre-gl is the one map dependency).
- Type check and production build verified passing.

## Open questions & assumptions

- Reference image treated as authoritative for layout, palette, and section list; exact copy may need refinement.
- Itineraries, SOS, reviews and support have no tables yet; their pages say so.
- No GPS or telemetry feed is connected, so the trip map shows destinations rather than live positions.
- Map tiles come from the public OpenFreeMap service, which has no uptime guarantee; self-hosting or a paid tile provider for production is undecided.
- Only one role exists (admin); a read-only viewer role is not specified.
