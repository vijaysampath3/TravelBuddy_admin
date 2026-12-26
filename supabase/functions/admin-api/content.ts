import { z } from 'npm:zod@3';
import { audit, type Context, dateTime, optionalText, price, requiredText, uuid } from './context.ts';
import { dbError, HttpError, notFound, parse, readJson } from './http.ts';
import { publicUrl, removeImages, uploadImage } from './images.ts';

const BUCKET = 'app-media';

const sectionKey = z.string({ required_error: 'Choose a section.' }).regex(/^[a-z_]{1,40}$/, 'Choose a section.');

// The lengths keep text inside the space the app has for it.
const itemBody = z.object({
  placement: sectionKey,
  title: requiredText('Title', 60),
  subtitle: optionalText(100),
  badge_text: optionalText(30),
  caption: optionalText(80),
  slogan: optionalText(50),
  distance_label: optionalText(15),
  rating_label: optionalText(15),
  duration_label: optionalText(30),
  adult_price: price,
  child_price: price,
  tags: z.array(requiredText('Tag', 20)).max(6, 'Use at most 6 tags.').optional(),
  storage_path: z.string().regex(/^[\w-]+\.(jpg|png|webp)$/, 'Upload the image again.').nullable().optional(),
  icon: z.string().regex(/^[a-z_]{1,30}$/, 'Choose an icon.').nullable().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Choose a colour.').nullable().optional(),
  link: z.string().regex(/^(explore|hotels|plan_trip|my_plans|coming_soon|tag:[0-9a-f-]{36})$/, 'Choose what it opens.').nullable().optional(),
  is_active: z.boolean().optional(),
  starts_at: dateTime,
  ends_at: dateTime,
}).strict();

interface ItemRow {
  id: string;
  placement: string;
  title: string;
  storage_path: string | null;
  icon: string | null;
  link: string | null;
  starts_at: string | null;
  ends_at: string | null;
}

export async function getContent(ctx: Context) {
  const [sections, items] = await Promise.all([
    ctx.db.from('app_content_sections').select('*').order('screen').order('sort_order'),
    ctx.db.from('app_media_items').select('*').order('sort_order').order('created_at'),
  ]);
  const error = sections.error ?? items.error;
  if (error) throw dbError(error);
  return { sections: sections.data, items: items.data };
}

type Checked = Partial<Pick<ItemRow, 'title' | 'storage_path' | 'icon' | 'link' | 'starts_at' | 'ends_at'>>;

function checkItem(placement: string, row: Checked) {
  const fail = (field: string, message: string) => new HttpError(422, 'invalid', message, { [field]: message });
  if (placement === 'category') {
    if ((row.title ?? '').length > 14) throw fail('title', 'Use at most 14 characters.');
    if (!row.icon) throw fail('icon', 'Choose an icon.');
    if (!row.link) throw fail('link', 'Choose what it opens.');
  } else if (!row.storage_path) {
    throw fail('storage_path', 'Add an image.');
  }
  if (row.starts_at && row.ends_at && new Date(row.ends_at) <= new Date(row.starts_at)) {
    throw fail('ends_at', 'The end must be after the start.');
  }
}

// Categories can do without a picture, and then have an empty address.
const itemImageUrl = (ctx: Context, path?: string | null) => (path ? publicUrl(ctx, BUCKET, path) : '');

async function findItem(ctx: Context, id: string): Promise<ItemRow> {
  const { data, error } = await ctx.db.from('app_media_items').select('*').eq('id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This item');
  return data;
}

/** Deletes an image once no item uses it. The starter items share some images. */
async function removeUnusedImage(ctx: Context, path: string | null) {
  if (!path) return;
  const { count, error } = await ctx.db.from('app_media_items')
    .select('id', { count: 'exact', head: true }).eq('storage_path', path);
  if (error) console.error('Could not check whether an image is in use', path, error);
  else if (count === 0) await removeImages(ctx, BUCKET, [path]);
}

export async function createItem(ctx: Context) {
  const body = parse(itemBody, await readJson(ctx.req));
  checkItem(body.placement, body);
  const section = await ctx.db.from('app_content_sections').select('key').eq('key', body.placement).maybeSingle();
  if (section.error) throw dbError(section.error);
  if (!section.data) throw notFound('This section');

  const last = await ctx.db.from('app_media_items').select('sort_order').eq('placement', body.placement)
    .order('sort_order', { ascending: false }).limit(1).maybeSingle();
  if (last.error) throw dbError(last.error);

  const { data, error } = await ctx.db.from('app_media_items').insert({
    ...body,
    image_url: itemImageUrl(ctx, body.storage_path),
    sort_order: (last.data?.sort_order ?? 0) + 1,
    created_by: ctx.admin.id,
  }).select().single();
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'app_content', data.id, { placement: body.placement });
  return data;
}

export async function updateItem(ctx: Context, id: string) {
  // An item stays in its section.
  const patch = parse(itemBody.omit({ placement: true }).partial().strict(), await readJson(ctx.req));
  const before = await findItem(ctx, id);
  checkItem(before.placement, { ...before, ...patch });
  const { data, error } = await ctx.db.from('app_media_items').update({
    ...patch,
    ...(patch.storage_path !== undefined ? { image_url: itemImageUrl(ctx, patch.storage_path) } : {}),
  }).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This item');
  if (data.storage_path !== before.storage_path) await removeUnusedImage(ctx, before.storage_path);
  await audit(ctx, 'update', 'app_content', id, { fields: Object.keys(patch) });
  return data;
}

export async function deleteItem(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('app_media_items').delete().eq('id', id)
    .select('placement, title, storage_path').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This item');
  await removeUnusedImage(ctx, data.storage_path);
  await audit(ctx, 'delete', 'app_content', id, { placement: data.placement, title: data.title });
  return { deleted: true };
}

export async function reorderItems(ctx: Context) {
  const { placement, ids } = parse(
    z.object({ placement: sectionKey, ids: z.array(uuid).min(1).max(200) }),
    await readJson(ctx.req),
  );
  const { error } = await ctx.db.rpc('admin_reorder_content', { p_placement: placement, p_ids: ids });
  if (error) throw dbError(error);
  await audit(ctx, 'reorder', 'app_content', placement);
  return { saved: true };
}

export async function updateSection(ctx: Context) {
  const { key, ...patch } = parse(
    z.object({ key: sectionKey, title: requiredText('Heading', 40).optional(), is_visible: z.boolean().optional() }).strict(),
    await readJson(ctx.req),
  );
  if (Object.keys(patch).length === 0) throw new HttpError(422, 'invalid', 'Nothing to change.');
  const { data, error } = await ctx.db.from('app_content_sections').update(patch).eq('key', key).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This section');
  await audit(ctx, 'update', 'app_content_section', key, patch);
  return data;
}

export const uploadContentImage = (ctx: Context) => uploadImage(ctx, BUCKET);
