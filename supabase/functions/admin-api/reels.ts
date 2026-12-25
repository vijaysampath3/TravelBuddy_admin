import { z } from 'npm:zod@3';
import { audit, type Context, dateTime, requiredText, uuid } from './context.ts';
import { dbError, HttpError, notFound, parse, readJson } from './http.ts';
import { publicUrl, removeImages, uploadImage } from './images.ts';

const BUCKET = 'reel-media';

const lines = (label: string) =>
  z.array(requiredText(label, 250)).max(10, `Use at most 10 lines.`).optional();

const reelBody = z.object({
  title: requiredText('Title', 60),
  location: requiredText('Location', 100),
  description: requiredText('Description', 600),
  image_path: z.string({ required_error: 'Add a cover image.' })
    .regex(/^[\w-]+\.(jpg|png|webp)$/, 'Upload the cover image again.'),
  video_path: z.string().regex(/^[\w-]+\.mp4$/, 'Upload the video again.').nullable().optional(),
  tags: z.array(requiredText('Tag', 24)).max(8, 'Use at most 8 tags.').optional(),
  facts: z.array(z.object({
    icon: z.string().regex(/^[a-z_]{1,30}$/),
    label: requiredText('Fact name', 30),
    value: requiredText('Fact', 60),
  }).strict()).max(6, 'Use at most 6 facts.').optional(),
  highlights: lines('Highlight'),
  tips: lines('Tip'),
  is_active: z.boolean().optional(),
  starts_at: dateTime,
  ends_at: dateTime,
}).strict();

interface ReelRow {
  id: string;
  title: string;
  image_path: string;
  video_path: string | null;
  starts_at: string | null;
  ends_at: string | null;
}

const withUrls = <T extends ReelRow>(ctx: Context, row: T) => ({
  ...row,
  image_url: publicUrl(ctx, BUCKET, row.image_path),
  video_url: row.video_path && publicUrl(ctx, BUCKET, row.video_path),
});

const files = (row: ReelRow) => [row.image_path, ...(row.video_path ? [row.video_path] : [])];

const invalid = (field: string, message: string) => new HttpError(422, 'invalid', message, { [field]: message });

function checkSchedule(row: { starts_at?: string | null; ends_at?: string | null }) {
  if (row.starts_at && row.ends_at && new Date(row.ends_at) <= new Date(row.starts_at)) {
    throw invalid('ends_at', 'The end must be after the start.');
  }
}

/** The browser uploads videos straight to storage, so check that an MP4 really arrived. */
async function checkVideo(ctx: Context, path: string) {
  const response = await fetch(publicUrl(ctx, BUCKET, path), { headers: { Range: 'bytes=0-11' } });
  const reader = response.ok ? response.body?.getReader() : undefined;
  const start = (await reader?.read())?.value;
  await (reader ?? response.body)?.cancel();
  if (!start) throw invalid('video_path', 'The video did not upload. Try again.');
  if (new TextDecoder().decode(start.slice(4, 8)) !== 'ftyp') {
    await removeImages(ctx, BUCKET, [path]);
    throw invalid('video_path', 'Use an MP4 video.');
  }
}

export async function listReels(ctx: Context) {
  const { data, error } = await ctx.db.from('reels').select('*').order('sort_order').order('created_at');
  if (error) throw dbError(error);
  return (data as ReelRow[]).map((row) => withUrls(ctx, row));
}

export async function createReel(ctx: Context) {
  const body = parse(reelBody, await readJson(ctx.req));
  checkSchedule(body);
  if (body.video_path) await checkVideo(ctx, body.video_path);
  const last = await ctx.db.from('reels').select('sort_order')
    .order('sort_order', { ascending: false }).limit(1).maybeSingle();
  if (last.error) throw dbError(last.error);
  const { data, error } = await ctx.db.from('reels')
    .insert({ ...body, sort_order: (last.data?.sort_order ?? 0) + 1 }).select().single();
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'reel', data.id, { title: data.title });
  return withUrls(ctx, data);
}

export async function updateReel(ctx: Context, id: string) {
  const patch = parse(reelBody.partial(), await readJson(ctx.req));
  const found = await ctx.db.from('reels').select('*').eq('id', id).maybeSingle();
  if (found.error) throw dbError(found.error);
  if (!found.data) throw notFound('This reel');
  const before: ReelRow = found.data;
  checkSchedule({ ...before, ...patch });
  if (patch.video_path && patch.video_path !== before.video_path) await checkVideo(ctx, patch.video_path);

  const { data, error } = await ctx.db.from('reels').update(patch).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This reel');
  await removeImages(ctx, BUCKET, files(before).filter((path) => !files(data).includes(path)));
  await audit(ctx, 'update', 'reel', id, { fields: Object.keys(patch) });
  return withUrls(ctx, data);
}

export async function deleteReel(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('reels').delete().eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This reel');
  await removeImages(ctx, BUCKET, files(data));
  await audit(ctx, 'delete', 'reel', id, { title: data.title });
  return { deleted: true };
}

export async function reorderReels(ctx: Context) {
  const { ids } = parse(z.object({ ids: z.array(uuid).min(1).max(500) }), await readJson(ctx.req));
  const { error } = await ctx.db.rpc('admin_reorder_reels', { p_ids: ids });
  if (error) throw dbError(error);
  await audit(ctx, 'reorder', 'reel', 'all');
  return { saved: true };
}

export const uploadReelImage = (ctx: Context) => uploadImage(ctx, BUCKET);

/** A one-time link for uploading one video. Videos are too big to pass through this function. */
export async function startVideoUpload(ctx: Context) {
  const path = `${crypto.randomUUID()}.mp4`;
  const { data, error } = await ctx.db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) {
    console.error(error);
    throw new HttpError(502, 'storage_error', 'The upload could not be started. Try again.');
  }
  return { path, token: data.token };
}
