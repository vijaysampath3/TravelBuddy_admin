// Called by the mobile app to save a trip booking and to list the person's own bookings.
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

const required = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null);
const count = z.number().int().min(0).max(50);
const rupees = z.number().int().min(0).max(99999999);
const day = z.string().date().nullish().transform((value) => value ?? null);

const requestBody = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({
    action: z.literal('create'),
    booking: z.object({
      id: z.string().uuid(),
      contact_name: required(120),
      contact_email: required(200),
      contact_phone: required(40),
      title: required(160),
      subtitle: optional(160),
      image: z.string().max(500).regex(/^(assets\/images\/[\w.-]+|https:\/\/\S+)$/).nullish().catch(null),
      date_label: required(60),
      start_date: day,
      end_date: day,
      timeslot: optional(60),
      adults: count,
      children: count,
      infants: count,
      travellers: z.array(z.object({ type: required(40), name: required(160) })).max(50),
      addons: z.array(required(120)).max(20),
      amount: rupees,
      discount: rupees,
      promo_code: optional(40),
      payment_method: z.enum(['UPI', 'Credit / Debit Card', 'Net Banking', 'Wallet']),
    }),
  }),
]);

const COLUMNS = 'id, booking_code, title, subtitle, image, date_label, start_date, end_date, timeslot, adults, children, '
  + 'infants, travellers, addons, amount, discount, total, payment_method, payment_status, created_at';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  try {
    const user = await verifyFirebaseToken(req);
    if (!user) return reply(401, { error: 'Sign in to continue.' });
    const parsed = requestBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      console.warn('Rejected booking', parsed.error.issues.map((issue) => issue.path.join('.')));
      return reply(422, { error: 'Some booking details are missing or not valid.' });
    }
    const db = serviceClient();

    // Identity comes from the verified token, never from the request body.
    if (parsed.data.action === 'list') {
      const { data, error } = await db.from('trip_bookings').select(COLUMNS)
        .eq('user_uid', user.sub).order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return reply(200, { bookings: data });
    }
    const { booking } = parsed.data;
    if (booking.discount > booking.amount || (booking.end_date && booking.end_date < (booking.start_date ?? ''))) {
      return reply(422, { error: 'Some booking details are missing or not valid.' });
    }
    // Sending the same booking again returns the one already saved.
    const saved = await db.from('trip_bookings')
      .upsert({ ...booking, user_uid: user.sub }, { onConflict: 'id', ignoreDuplicates: true });
    if (saved.error) throw saved.error;
    const { data, error } = await db.from('trip_bookings').select(COLUMNS)
      .eq('id', booking.id).eq('user_uid', user.sub).single();
    if (error) throw error;
    return reply(200, { booking: data });
  } catch (error) {
    console.error(error);
    return reply(500, { error: 'The booking could not be saved or loaded.' });
  }
});
