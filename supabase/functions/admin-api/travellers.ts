import { z } from 'npm:zod@3';
import {
  ACCOUNT_STATUSES, accountStatusBody, audit, type Context, httpsUrl, listRows, optionalText, phone, requiredText,
} from './context.ts';
import { dbError, HttpError, notFound, parse, readJson } from './http.ts';

// Email is left out: it is the traveller's login in Firebase and Supabase Auth.
const travellerPatch = z.object({
  full_name: requiredText('Full name'),
  phone_number: z.union([phone, z.literal(''), z.null()]).transform((value) => value || null),
  nationality: optionalText(),
  gender: optionalText(40),
  date_of_birth: z.union([z.string().date('Enter a valid date.'), z.literal(''), z.null()])
    .transform((value) => value || null)
    .refine((value) => !value || value < new Date().toISOString().slice(0, 10), 'Date of birth must be in the past.'),
  avatar_url: httpsUrl,
}).partial().strict();

export const listTravellers = (ctx: Context) =>
  listRows(ctx, {
    table: 'traveller_profiles',
    searchColumns: ['full_name', 'email', 'phone_number'],
    filters: { status: { column: 'account_status', values: ACCOUNT_STATUSES } },
  });

async function findTraveller(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('traveller_profiles').select('*').eq('user_id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This traveller');
  return data;
}

export async function getTraveller(ctx: Context, id: string) {
  const [profile, preference, plans, requests] = await Promise.all([
    findTraveller(ctx, id),
    ctx.db.from('buddy_preferences').select('*').eq('user_id', id).maybeSingle(),
    ctx.db.from('travel_plans').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(20),
    ctx.db.from('admin_buddy_requests').select('*').eq('traveller_id', id)
      .order('created_at', { ascending: false }).limit(20),
  ]);
  for (const result of [preference, plans, requests]) if (result.error) throw dbError(result.error);
  return { profile, preference: preference.data, travelPlans: plans.data, requests: requests.data };
}

export async function updateTraveller(ctx: Context, id: string) {
  const patch = parse(travellerPatch, await readJson(ctx.req));
  const { data, error } = await ctx.db.from('traveller_profiles')
    .update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This traveller');
  await audit(ctx, 'update', 'traveller', id, { fields: Object.keys(patch) });
  return data;
}

export async function setTravellerStatus(ctx: Context, id: string) {
  const { status, reason } = parse(accountStatusBody, await readJson(ctx.req));
  const profile = await findTraveller(ctx, id);

  const { data: account, error: accountError } = await ctx.db.auth.admin.getUserById(id);
  if (accountError || !account.user) {
    throw new HttpError(409, 'no_login', 'This traveller has no Supabase login to update.');
  }
  if (account.user.app_metadata?.role === 'admin') {
    throw new HttpError(403, 'forbidden', 'Admin accounts cannot be deactivated or suspended from here.');
  }

  const setBan = (blocked: boolean) =>
    ctx.db.auth.admin.updateUserById(id, { ban_duration: blocked ? '876000h' : 'none' });

  const { error: banError } = await setBan(status !== 'active');
  if (banError) {
    console.error(banError);
    throw new HttpError(502, 'auth_error', 'Supabase Auth could not update this login. Nothing was changed.');
  }

  const { data, error } = await ctx.db.from('traveller_profiles')
    .update({ account_status: status }).eq('user_id', id).select().maybeSingle();
  if (error || !data) {
    const { error: undoError } = await setBan(profile.account_status !== 'active');
    if (undoError) console.error('Could not undo the login change', id, undoError);
    throw error ? dbError(error) : notFound('This traveller');
  }
  await audit(ctx, 'set_status', 'traveller', id, { from: profile.account_status, to: status, reason });
  return data;
}

export async function deleteTraveller(ctx: Context, id: string) {
  const { error } = await ctx.db.rpc('admin_delete_traveller', { p_admin: ctx.admin.id, p_user: id });
  if (error) throw dbError(error);
  await audit(ctx, 'delete', 'traveller', id);
  return { deleted: true };
}
