import { z } from 'npm:zod@3';
import { audit, type Context, requiredText, uuid } from './context.ts';
import { dbError, HttpError, notFound, parse, readJson } from './http.ts';

const tagBody = z.object({
  // The map always has these two buttons itself.
  name: requiredText('Category', 24)
    .refine((name) => !['all', 'hotels'].includes(name.toLowerCase()), 'The map already has a button with this name.'),
  is_active: z.boolean().optional(),
}).strict();

export async function listTags(ctx: Context) {
  const { data, error } = await ctx.db.from('place_tags').select('*, destinations(count)').order('sort_order').order('name');
  if (error) throw dbError(error);
  return data.map(({ destinations, ...tag }) => ({ ...tag, places: destinations[0]?.count ?? 0 }));
}

export async function createTag(ctx: Context) {
  const body = parse(tagBody, await readJson(ctx.req));
  const last = await ctx.db.from('place_tags').select('sort_order')
    .order('sort_order', { ascending: false }).limit(1).maybeSingle();
  if (last.error) throw dbError(last.error);
  const { data, error } = await ctx.db.from('place_tags')
    .insert({ ...body, sort_order: (last.data?.sort_order ?? 0) + 1 }).select().single();
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'place_tag', data.id, { name: data.name });
  return data;
}

export async function updateTag(ctx: Context, id: string) {
  const patch = parse(tagBody.partial(), await readJson(ctx.req));
  if (Object.keys(patch).length === 0) throw new HttpError(422, 'invalid', 'Nothing to change.');
  const { data, error } = await ctx.db.from('place_tags').update(patch).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This category');
  await audit(ctx, 'update', 'place_tag', id, patch);
  return data;
}

export async function deleteTag(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('place_tags').delete().eq('id', id).select('name').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This category');
  await audit(ctx, 'delete', 'place_tag', id, { name: data.name });
  return { deleted: true };
}

export async function reorderTags(ctx: Context) {
  const { ids } = parse(z.object({ ids: z.array(uuid).min(1).max(200) }), await readJson(ctx.req));
  const { error } = await ctx.db.rpc('admin_reorder_place_tags', { p_ids: ids });
  if (error) throw dbError(error);
  await audit(ctx, 'reorder', 'place_tag', 'all');
  return { saved: true };
}
