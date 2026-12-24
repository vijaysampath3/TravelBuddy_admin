import { z } from 'npm:zod@3';
import {
  ACCOUNT_STATUSES, accountStatusBody, audit, type Context, httpsUrl, listRows, optionalText, phone, requiredText,
} from './context.ts';
import { setFirebaseDisabled } from './firebase.ts';
import { dbError, notFound, parse, readJson } from './http.ts';

const tags = z.array(z.string().trim().min(1).max(60)).max(30)
  .transform((items) => [...new Map(items.map((item) => [item.toLowerCase(), item])).values()]);

const buddyBody = z.object({
  full_name: requiredText('Full name'),
  email: z.string({ required_error: 'Email is required.' }).trim().toLowerCase().max(200)
    .email('Enter a valid email address.'),
  phone_number: phone,
  avatar_url: httpsUrl,
  city: requiredText('City'),
  state: optionalText(),
  country: requiredText('Country'),
  languages: tags.refine((items) => items.length > 0, 'Add at least one language.'),
  areas_covered: tags.optional(),
  interests: tags.optional(),
  guide_experience: optionalText(200),
  about: optionalText(2000),
}).strict();

const verificationBody = z.object({
  status: z.enum(['pending', 'verified', 'rejected']),
  note: z.string().trim().max(500).optional(),
}).refine((body) => body.status !== 'rejected' || body.note, {
  path: ['note'],
  message: 'Give a reason for the rejection.',
});

export const listBuddies = (ctx: Context) =>
  listRows(ctx, {
    table: 'local_buddies',
    searchColumns: ['full_name', 'email', 'phone_number', 'city'],
    filters: {
      status: { column: 'account_status', values: ACCOUNT_STATUSES },
      verification: { column: 'verification_status', values: ['pending', 'verified', 'rejected'] },
    },
  });

export async function getBuddy(ctx: Context, id: string) {
  const [buddy, requests] = await Promise.all([
    ctx.db.from('local_buddies').select('*').eq('id', id).maybeSingle(),
    ctx.db.from('admin_buddy_requests').select('*').eq('buddy_id', id)
      .order('created_at', { ascending: false }).limit(20),
  ]);
  if (buddy.error) throw dbError(buddy.error);
  if (requests.error) throw dbError(requests.error);
  if (!buddy.data) throw notFound('This buddy');
  return { profile: buddy.data, requests: requests.data };
}

export async function createBuddy(ctx: Context) {
  const body = parse(buddyBody, await readJson(ctx.req));
  const { data, error } = await ctx.db.from('local_buddies').insert(body).select().single();
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'buddy', data.id);
  return data;
}

async function patchBuddy(ctx: Context, id: string, patch: Record<string, unknown>) {
  const { data, error } = await ctx.db.from('local_buddies').update(patch).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This buddy');
  return data;
}

export async function updateBuddy(ctx: Context, id: string) {
  const patch = parse(buddyBody.partial(), await readJson(ctx.req));
  const data = await patchBuddy(ctx, id, patch);
  await audit(ctx, 'update', 'buddy', id, { fields: Object.keys(patch) });
  return data;
}

export async function setBuddyStatus(ctx: Context, id: string) {
  const { status, reason } = parse(accountStatusBody, await readJson(ctx.req));
  const { data: buddy, error } = await ctx.db.from('local_buddies').select('firebase_uid, account_status')
    .eq('id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!buddy) throw notFound('This buddy');

  // Buddies added by hand have no app login to block.
  const uid = buddy.firebase_uid;
  if (uid) await setFirebaseDisabled(uid, status !== 'active');
  let data;
  try {
    data = await patchBuddy(ctx, id, { account_status: status });
  } catch (caught) {
    if (uid) await setFirebaseDisabled(uid, buddy.account_status !== 'active');
    throw caught;
  }
  if (uid) {
    const { error: copyError } = await ctx.db.from('firebase_users').update({ account_status: status }).eq('uid', uid);
    // The next sync corrects this copy.
    if (copyError) console.error('Could not copy the status to firebase_users', uid, copyError);
  }
  await audit(ctx, 'set_status', 'buddy', id, { to: status, reason });
  return data;
}

export async function setBuddyVerification(ctx: Context, id: string) {
  const { status, note } = parse(verificationBody, await readJson(ctx.req));
  const data = await patchBuddy(ctx, id, {
    verification_status: status,
    verification_note: note || null,
    verified_at: status === 'verified' ? new Date().toISOString() : null,
  });
  await audit(ctx, 'set_verification', 'buddy', id, { to: status, note });
  return data;
}

export async function deleteBuddy(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('local_buddies').delete().eq('id', id).select('id').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This buddy');
  await audit(ctx, 'delete', 'buddy', id);
  return { deleted: true };
}
