import { z } from 'npm:zod@3';
import { audit, type Context, listRows } from './context.ts';
import { dbError, notFound, parse, readJson } from './http.ts';

const STATUSES = ['active', 'acknowledged', 'resolved', 'cancelled'] as const;

const statusBody = z.object({
  status: z.enum(['acknowledged', 'resolved']),
  note: z.string().trim().max(500).optional(),
});

export const listSos = (ctx: Context) =>
  listRows(ctx, {
    table: 'admin_sos_alerts',
    searchColumns: ['alert_code', 'person_name', 'person_email', 'person_phone'],
    filters: { status: { column: 'status', values: STATUSES } },
  });

export async function getSos(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('admin_sos_alerts').select('*').eq('id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This alert');
  return data;
}

export async function setSosStatus(ctx: Context, id: string) {
  const { status, note } = parse(statusBody, await readJson(ctx.req));
  const { error } = await ctx.db.rpc('admin_set_sos_status', { p_id: id, p_status: status, p_note: note || null });
  if (error) throw dbError(error);
  await audit(ctx, 'set_status', 'sos_alert', id, { to: status, note });
  return getSos(ctx, id);
}
