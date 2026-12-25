// Called by the mobile app when someone uses the emergency button: once when it is pressed, then
// regularly with their latest position until the alert is closed.
import { z } from 'npm:zod@3';
import { verifyFirebaseToken } from '../_shared/firebaseToken.ts';
import { serviceClient } from '../_shared/serviceClient.ts';

const headers = {
  'Content-Type': 'application/json',
  // Any origin is fine: access depends on the Firebase token, not on cookies.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

// Anything wrong with the extra details is dropped, so it can never stop an alert.
const text = z.string().trim().transform((value) => value.slice(0, 120) || null).nullish().catch(null);
const position = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).nullish().catch(null),
  at: z.string().datetime({ offset: true }).nullish().catch(null),
}).nullish().catch(null);

const requestBody = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('report'),
    id: z.string().uuid(),
    name: text,
    phone: text,
    emergency_name: text,
    emergency_phone: text,
    position,
  }),
  z.object({ action: z.literal('cancel') }),
]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  try {
    const user = await verifyFirebaseToken(req);
    if (!user) return reply(401, { error: 'Sign in to continue.' });
    const parsed = requestBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(422, { error: 'action must be report, with the id of the alert, or cancel.' });
    const body = parsed.data;

    // Identity comes from the verified token, never from the request body.
    if (body.action === 'cancel') {
      const { error } = await serviceClient().rpc('app_cancel_sos', { p_uid: user.sub });
      if (error) throw error;
      return reply(200, { status: 'cancelled' });
    }
    const { data, error } = await serviceClient().rpc('app_report_sos', {
      p_uid: user.sub,
      p_id: body.id,
      p_name: body.name ?? user.name ?? null,
      p_email: user.email ?? null,
      p_phone: body.phone ?? null,
      p_emergency_name: body.emergency_name ?? null,
      p_emergency_phone: body.emergency_phone ?? null,
      p_latitude: body.position?.latitude ?? null,
      p_longitude: body.position?.longitude ?? null,
      p_accuracy: body.position?.accuracy ?? null,
      p_located_at: body.position ? body.position.at ?? new Date().toISOString() : null,
    });
    if (error) throw error;
    return reply(200, data);
  } catch (error) {
    console.error(error);
    return reply(500, { error: 'The alert could not be saved.' });
  }
});
