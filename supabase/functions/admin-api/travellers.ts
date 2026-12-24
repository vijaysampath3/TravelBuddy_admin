import { z } from 'npm:zod@3';
import {
  ACCOUNT_STATUSES, accountStatusBody, audit, type Context, httpsUrl, listRows, optionalText, phone, requiredText,
} from './context.ts';
import { deleteFirebaseUser, listFirebaseUsers, setFirebaseDisabled } from './firebase.ts';
import { dbError, HttpError, notFound, parse, readJson } from './http.ts';

// Email is left out: it is the person's login in Firebase.
const travellerPatch = z.object({
  full_name: requiredText('Full name'),
  phone_number: z.union([phone, z.literal(''), z.null()]).transform((value) => value || null),
  nationality: optionalText(),
  // Matches the check constraints on traveller_profiles and firebase_users.
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say', '']).nullable().transform((value) => value || null),
  date_of_birth: z.union([z.string().date('Enter a valid date.'), z.literal(''), z.null()])
    .transform((value) => value || null)
    .refine((value) => !value || value < new Date().toISOString().slice(0, 10), 'Date of birth must be in the past.'),
  avatar_url: httpsUrl,
}).partial().strict();

const roleBody = z.object({ role: z.enum(['traveller', 'buddy']).nullable() });

export async function syncFirebaseUsers(ctx: Context) {
  const users = await listFirebaseUsers();
  const { error } = await ctx.db.rpc('admin_sync_firebase_users', { p_users: users });
  if (error) throw dbError(error);
  return { users: users.length };
}

export const listUnassigned = (ctx: Context) =>
  listRows(ctx, { table: 'admin_unassigned_users', searchColumns: ['full_name', 'email', 'phone_number'] });

export async function assignRole(ctx: Context, uid: string) {
  const { role } = parse(roleBody, await readJson(ctx.req));
  const { error } = await ctx.db.rpc('admin_assign_role', { p_uid: uid, p_role: role });
  if (error) throw dbError(error);
  await audit(ctx, 'assign_role', 'app_user', uid, { to: role });
  return { uid, role };
}

export const listTravellers = (ctx: Context) =>
  listRows(ctx, {
    table: 'admin_travellers',
    searchColumns: ['full_name', 'email', 'phone_number'],
    filters: { status: { column: 'account_status', values: ACCOUNT_STATUSES } },
  });

async function findTraveller(ctx: Context, uid: string) {
  const { data, error } = await ctx.db.from('admin_travellers').select('*').eq('uid', uid).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This traveller');
  return data;
}

export async function getTraveller(ctx: Context, uid: string) {
  const profile = await findTraveller(ctx, uid);
  const supabaseId = profile.supabase_user_id;
  const none = { data: null, error: null };
  const [preference, plans, requests] = await Promise.all([
    supabaseId ? ctx.db.from('buddy_preferences').select('*').eq('user_id', supabaseId).maybeSingle() : none,
    supabaseId
      ? ctx.db.from('travel_plans').select('*').eq('user_id', supabaseId).order('created_at', { ascending: false }).limit(20)
      : none,
    ctx.db.from('admin_buddy_requests').select('*').eq('traveller_id', uid)
      .order('created_at', { ascending: false }).limit(20),
  ]);
  for (const result of [preference, plans, requests]) if (result.error) throw dbError(result.error);
  return { profile, preference: preference.data, travelPlans: plans.data ?? [], requests: requests.data ?? [] };
}

export async function updateTraveller(ctx: Context, uid: string) {
  const patch = parse(travellerPatch, await readJson(ctx.req));
  const { supabase_user_id: supabaseId } = await findTraveller(ctx, uid);
  // The app reads traveller_profiles, so use it when the person has one.
  const { error } = supabaseId
    ? await ctx.db.from('traveller_profiles').update(patch).eq('user_id', supabaseId)
    : await ctx.db.from('firebase_users').update(patch).eq('uid', uid);
  if (error) throw dbError(error);
  await audit(ctx, 'update', 'traveller', uid, { fields: Object.keys(patch) });
  return findTraveller(ctx, uid);
}

export async function setTravellerStatus(ctx: Context, uid: string) {
  const { status, reason } = parse(accountStatusBody, await readJson(ctx.req));
  const profile = await findTraveller(ctx, uid);
  const wasBlocked = profile.account_status !== 'active';
  const block = status !== 'active';

  const setBan = async (blocked: boolean) => {
    if (!profile.supabase_user_id) return null;
    const { error } = await ctx.db.auth.admin.updateUserById(profile.supabase_user_id, {
      ban_duration: blocked ? '876000h' : 'none',
    });
    return error;
  };

  await setFirebaseDisabled(uid, block);
  const banError = await setBan(block);
  const { error } = banError
    ? { error: banError }
    : await ctx.db.from('firebase_users').update({ account_status: status }).eq('uid', uid);
  if (error) {
    console.error('Status change failed; undoing', uid, error);
    await setFirebaseDisabled(uid, wasBlocked);
    await setBan(wasBlocked);
    throw new HttpError(502, 'status_error', 'The account status could not be changed. Nothing was saved.');
  }
  await audit(ctx, 'set_status', 'traveller', uid, { from: profile.account_status, to: status, reason });
  return findTraveller(ctx, uid);
}

export async function deleteTraveller(ctx: Context, uid: string) {
  const { error } = await ctx.db.rpc('admin_delete_traveller', { p_uid: uid });
  if (error) throw dbError(error);
  await audit(ctx, 'delete', 'traveller', uid);
  try {
    await deleteFirebaseUser(uid);
  } catch (caught) {
    if (caught instanceof HttpError && caught.status === 404) return { deleted: true };
    throw new HttpError(502, 'firebase_error',
      'Their records were deleted, but Firebase did not delete the login. They will reappear under New Users. Mark them as a traveller to try again.');
  }
  return { deleted: true };
}
