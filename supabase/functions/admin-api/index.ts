import * as buddies from './buddies.ts';
import * as content from './content.ts';
import { authenticate, type Context, firebaseUid, uuid } from './context.ts';
import * as destinations from './destinations.ts';
import { corsHeaders, HttpError, parse } from './http.ts';
import * as hotels from './hotels.ts';
import * as overview from './overview.ts';
import * as reels from './reels.ts';
import * as requests from './requests.ts';
import * as sos from './sos.ts';
import * as tags from './tags.ts';
import * as travellers from './travellers.ts';

type Handler = (ctx: Context, id: string) => unknown;

// "METHOD /path", where :id is a Firebase UID for app-users and travellers, otherwise a UUID. Documented in docs/ADMIN_BACKEND.md.
const routes: Record<string, Handler> = {
  'GET /me': (ctx) => ctx.admin,
  'GET /stats': overview.getStats,
  'GET /dashboard': overview.getDashboard,
  'GET /travel-plans': overview.listTravelPlans,
  'GET /bookings': overview.listBookings,
  'GET /live-trips': overview.listLiveTrips,

  'POST /app-users/sync': travellers.syncFirebaseUsers,
  'GET /app-users/unassigned': travellers.listUnassigned,
  'POST /app-users/:id/role': travellers.assignRole,

  'GET /travellers': travellers.listTravellers,
  'GET /travellers/:id': travellers.getTraveller,
  'PATCH /travellers/:id': travellers.updateTraveller,
  'POST /travellers/:id/status': travellers.setTravellerStatus,
  'DELETE /travellers/:id': travellers.deleteTraveller,

  'GET /buddies': buddies.listBuddies,
  'POST /buddies': buddies.createBuddy,
  'GET /buddies/:id': buddies.getBuddy,
  'PATCH /buddies/:id': buddies.updateBuddy,
  'POST /buddies/:id/status': buddies.setBuddyStatus,
  'POST /buddies/:id/verification': buddies.setBuddyVerification,
  'DELETE /buddies/:id': buddies.deleteBuddy,

  'GET /requests': requests.listRequests,
  'POST /requests': requests.createRequest,
  'GET /requests/:id': requests.getRequest,
  'POST /requests/:id/status': requests.setRequestStatus,

  'GET /sos': sos.listSos,
  'GET /sos/:id': sos.getSos,
  'POST /sos/:id/status': sos.setSosStatus,

  'GET /destinations': destinations.listDestinations,
  'POST /destinations': destinations.createDestination,
  'POST /destinations/images': destinations.uploadDestinationImage,
  'GET /destinations/:id': destinations.getDestination,
  'PATCH /destinations/:id': destinations.updateDestination,
  'DELETE /destinations/:id': destinations.deleteDestination,

  'GET /place-tags': tags.listTags,
  'POST /place-tags': tags.createTag,
  'POST /place-tags/order': tags.reorderTags,
  'PATCH /place-tags/:id': tags.updateTag,
  'DELETE /place-tags/:id': tags.deleteTag,

  'GET /hotels': hotels.listHotels,
  'POST /hotels': hotels.createHotel,
  'POST /hotels/images': hotels.uploadHotelImage,
  'GET /hotels/:id': hotels.getHotel,
  'PATCH /hotels/:id': hotels.updateHotel,
  'DELETE /hotels/:id': hotels.deleteHotel,

  'GET /reels': reels.listReels,
  'POST /reels': reels.createReel,
  'POST /reels/order': reels.reorderReels,
  'POST /reels/images': reels.uploadReelImage,
  'POST /reels/videos': reels.startVideoUpload,
  'PATCH /reels/:id': reels.updateReel,
  'DELETE /reels/:id': reels.deleteReel,

  'GET /content': content.getContent,
  'POST /content': content.createItem,
  'POST /content/images': content.uploadContentImage,
  'POST /content/order': content.reorderItems,
  'PATCH /content/sections': content.updateSection,
  'PATCH /content/:id': content.updateItem,
  'DELETE /content/:id': content.deleteItem,
};

function match(method: string, path: string): { handler: Handler; id: string } {
  const exact = routes[`${method} ${path}`];
  if (exact) return { handler: exact, id: '' };
  const [, resource, id, action] = path.split('/');
  const handler = id && routes[`${method} /${resource}/:id${action ? `/${action}` : ''}`];
  if (!handler || path.split('/').length > 4) throw new HttpError(404, 'not_found', 'Unknown endpoint.');
  return { handler, id: parse(['app-users', 'travellers'].includes(resource) ? firebaseUid : uuid, id) };
}

Deno.serve(async (req) => {
  const headers = { ...corsHeaders(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  try {
    // Every route is admin-only, so this runs before anything else.
    const caller = await authenticate(req);
    const url = new URL(req.url);
    const path = url.pathname.replace(/^(\/functions\/v1)?\/admin-api/, '').replace(/\/$/, '');
    const { handler, id } = match(req.method, path);
    const result = await handler({ req, url, ...caller }, id);
    return new Response(JSON.stringify(result), { status: 200, headers });
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    const { status, code, message, fields } = error instanceof HttpError
      ? error
      : new HttpError(500, 'internal', 'Something went wrong on the server.');
    return new Response(JSON.stringify({ error: { code, message, fields } }), { status, headers });
  }
});
