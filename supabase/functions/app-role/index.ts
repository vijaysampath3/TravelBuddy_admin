// Called by the mobile app after sign-in to record whether the person used the Traveller or the
// Buddy portal. The first choice is kept; after that only an admin can change it.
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  try {
    const user = await verifyFirebaseToken(req);
    if (!user) return reply(401, { error: 'Sign in to continue.' });

    const body = await req.json().catch(() => null);
    if (body?.role !== 'traveller' && body?.role !== 'buddy') {
      return reply(422, { error: 'role must be traveller or buddy.' });
    }

    // Identity comes from the verified token, never from the request body.
    const { data, error } = await serviceClient().rpc('app_register_role', {
      p_uid: user.sub,
      p_email: user.email ?? null,
      p_email_verified: user.email_verified === true,
      p_name: user.name ?? null,
      p_role: body.role,
    });
    if (error) throw error;
    return reply(200, { role: data });
  } catch (error) {
    console.error(error);
    return reply(500, { error: 'The role could not be saved.' });
  }
});
