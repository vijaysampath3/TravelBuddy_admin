import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { dbError, HttpError, parse } from './http.ts';

export interface Context {
  req: Request;
  url: URL;
  /** Bypasses RLS. Only handed to handlers after the admin check. */
  db: SupabaseClient;
  admin: { id: string; email: string | null };
}

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    const key = parsed.default ?? Object.values(parsed)[0];
    if (key) return key;
  }
  // Projects that have not created new-style keys only have this one.
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!legacy) throw new Error('No Supabase secret key is available to the function.');
  return legacy;
}

/** Asks Supabase Auth who the caller is, so a revoked admin loses access at once. */
export async function authenticate(req: Request): Promise<Pick<Context, 'db' | 'admin'>> {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new HttpError(401, 'unauthenticated', 'Sign in to continue.');

  const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) {
    throw new HttpError(401, 'unauthenticated', 'Your session has expired. Sign in again.');
  }
  // app_metadata can only be changed with the secret key or SQL, never by the user.
  if (data.user.app_metadata?.role !== 'admin') {
    throw new HttpError(403, 'forbidden', 'This account does not have admin access.');
  }
  return { db, admin: { id: data.user.id, email: data.user.email ?? null } };
}

export async function audit(
  ctx: Context,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await ctx.db.from('admin_audit_log').insert({
    admin_id: ctx.admin.id,
    admin_email: ctx.admin.email,
    action,
    entity,
    entity_id: entityId,
    details,
  });
  // The change itself has already been saved, so don't report it as failed.
  if (error) console.error('Audit log write failed', action, entity, entityId, error);
}

const listParams = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(100).default(''),
});

/** Quotes a search term for a PostgREST or() filter, so it can only ever be a value. */
function likeValue(term: string): string {
  const pattern = `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  return `"${pattern.replace(/[\\"]/g, (char) => `\\${char}`)}"`;
}

interface ListOptions {
  table: string;
  searchColumns: string[];
  /** Query parameter -> column and allowed values. */
  filters?: Record<string, { column: string; values?: readonly string[] }>;
}

export async function listRows(ctx: Context, options: ListOptions) {
  const params = Object.fromEntries(ctx.url.searchParams);
  const { page, pageSize, search } = parse(listParams, params);

  let query = ctx.db.from(options.table).select('*', { count: 'exact' });
  if (search) {
    const value = likeValue(search);
    query = query.or(options.searchColumns.map((column) => `${column}.ilike.${value}`).join(','));
  }
  for (const [name, { column, values }] of Object.entries(options.filters ?? {})) {
    const value = params[name];
    if (!value) continue;
    if (values && !values.includes(value)) {
      throw new HttpError(422, 'invalid', `Unknown ${name} filter.`);
    }
    query = query.eq(column, value);
  }

  const from = (page - 1) * pageSize;
  const { data, count, error } = await query
    .order('created_at', { ascending: false, nullsFirst: false })
    .range(from, from + pageSize - 1);
  // PGRST103: the page is past the end, for example after the last row on it was deleted.
  if (error && error.code !== 'PGRST103') throw dbError(error);
  return { rows: data ?? [], total: count ?? 0, page, pageSize };
}

export const uuid = z.string().uuid('Invalid ID.');
export const ACCOUNT_STATUSES = ['active', 'inactive', 'suspended'] as const;

export const accountStatusBody = z.object({
  status: z.enum(ACCOUNT_STATUSES),
  reason: z.string().trim().max(500).optional(),
});

export const requiredText = (label: string, max = 120) =>
  z.string({ required_error: `${label} is required.` }).trim()
    .min(1, `${label} is required.`).max(max, `${label} is too long.`);

export const optionalText = (max = 120) =>
  z.string().trim().max(max, `Use at most ${max} characters.`).nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

export const phone = z.string().trim()
  .regex(/^\+?[0-9][0-9 ()-]{6,19}$/, 'Enter a valid phone number.');

export const httpsUrl = z.string().trim().max(500).nullish()
  .transform((value) => (value === undefined ? undefined : value || null))
  .refine((value) => !value || /^https:\/\/[^\s]+$/.test(value), 'Enter a link that starts with https://');
