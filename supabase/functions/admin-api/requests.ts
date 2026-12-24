import { z } from 'npm:zod@3';
import { audit, type Context, firebaseUid, listRows, uuid } from './context.ts';
import { dbError, notFound, parse, readJson } from './http.ts';

const STATUSES = ['pending', 'accepted', 'rejected', 'cancelled', 'completed'] as const;

const createBody = z.object({
  traveller_id: z.string().min(1, 'Choose a traveller.').pipe(firebaseUid),
  buddy_id: z.string().uuid('Choose a buddy.'),
  destination_id: z.string().uuid('Choose a destination.'),
  start_date: z.string().date('Enter a start date.'),
  end_date: z.string().date('Enter an end date.'),
  group_size: z.number({ invalid_type_error: 'Enter the group size.' }).int().min(1, 'At least 1 traveller.')
    .max(50, 'At most 50 travellers.'),
  message: z.string().trim().max(1000).optional(),
}).strict().refine((body) => body.end_date >= body.start_date, {
  path: ['end_date'],
  message: 'The end date must be on or after the start date.',
});

const statusBody = z.object({
  status: z.enum(['accepted', 'rejected', 'cancelled', 'completed']),
  note: z.string().trim().max(500).optional(),
}).refine((body) => !['rejected', 'cancelled'].includes(body.status) || body.note, {
  path: ['note'],
  message: 'Give a reason.',
});

export const listRequests = (ctx: Context) =>
  listRows(ctx, {
    table: 'admin_buddy_requests',
    searchColumns: ['request_code', 'traveller_name', 'buddy_name', 'destination_name', 'destination_city'],
    filters: { status: { column: 'status', values: STATUSES } },
  });

export async function getRequest(ctx: Context, id: string) {
  const [request, history] = await Promise.all([
    ctx.db.from('admin_buddy_requests').select('*').eq('id', id).maybeSingle(),
    ctx.db.from('buddy_request_history').select('*').eq('request_id', id).order('created_at').order('id'),
  ]);
  if (request.error) throw dbError(request.error);
  if (history.error) throw dbError(history.error);
  if (!request.data) throw notFound('This request');
  return { request: request.data, history: history.data };
}

export async function createRequest(ctx: Context) {
  const body = parse(createBody, await readJson(ctx.req));
  const { data: id, error } = await ctx.db.rpc('admin_create_buddy_request', {
    p_admin: ctx.admin.id,
    p_traveller: body.traveller_id,
    p_buddy: body.buddy_id,
    p_destination: body.destination_id,
    p_start: body.start_date,
    p_end: body.end_date,
    p_group_size: body.group_size,
    p_message: body.message || null,
  });
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'request', id);
  return getRequest(ctx, id);
}

export async function setRequestStatus(ctx: Context, id: string) {
  const { status, note } = parse(statusBody, await readJson(ctx.req));
  const { error } = await ctx.db.rpc('admin_set_buddy_request_status', {
    p_admin: ctx.admin.id,
    p_request: parse(uuid, id),
    p_status: status,
    p_note: note || null,
  });
  if (error) throw dbError(error);
  await audit(ctx, 'set_status', 'request', id, { to: status, note });
  return getRequest(ctx, id);
}
