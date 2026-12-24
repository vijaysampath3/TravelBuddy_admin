import { z } from 'npm:zod@3';
import { audit, type Context, listRows, optionalText, requiredText } from './context.ts';
import { dbError, HttpError, notFound, parse, readJson } from './http.ts';

const BUCKET = 'destination-images';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 8;
export const CATEGORIES = [
  'Beach', 'Hill Station', 'Heritage', 'Temple & Spiritual', 'Nature', 'Wildlife', 'Adventure', 'City',
  'Museum', 'Food & Culture', 'Other',
] as const;

const coordinate = (label: string, limit: number) =>
  z.number({ required_error: `${label} is required.`, invalid_type_error: `${label} must be a number.` })
    .min(-limit, `${label} must be at least -${limit}.`).max(limit, `${label} must be at most ${limit}.`);

const destinationBody = z.object({
  name: requiredText('Destination name'),
  description: requiredText('Description', 4000),
  state: requiredText('State'),
  city: requiredText('City'),
  country: requiredText('Country'),
  latitude: coordinate('Latitude', 90),
  longitude: coordinate('Longitude', 180),
  category: z.enum(CATEGORIES, { errorMap: () => ({ message: 'Choose a category.' }) }),
  best_season: optionalText(),
  estimated_budget: z.number({ invalid_type_error: 'Budget must be a number.' })
    .min(0, 'Budget cannot be negative.').max(99999999, 'Budget is too large.').nullable().optional(),
  is_featured: z.boolean().optional(),
  is_active: z.boolean().optional(),
  // Only names this API generated, so a record can never point at someone else's file.
  image_paths: z.array(z.string().regex(/^[0-9a-f-]{36}\.(jpg|png|webp)$/, 'Upload the image again.'))
    .max(MAX_IMAGES, `Use at most ${MAX_IMAGES} images.`).optional(),
}).strict();

interface DestinationRow {
  id: string;
  image_paths: string[];
}

export function imageUrl(ctx: Context, path: string): string {
  return ctx.db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

const withImages = <T extends DestinationRow>(ctx: Context, row: T) => ({
  ...row,
  images: row.image_paths.map((path) => ({ path, url: imageUrl(ctx, path) })),
});

async function removeImages(ctx: Context, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await ctx.db.storage.from(BUCKET).remove(paths);
  // Leftover files are harmless, and the record itself is already saved.
  if (error) console.error('Could not remove images', paths, error);
}

export async function listDestinations(ctx: Context) {
  const result = await listRows(ctx, {
    table: 'destinations',
    searchColumns: ['name', 'city', 'state', 'country'],
    filters: {
      category: { column: 'category', values: CATEGORIES },
      active: { column: 'is_active', values: ['true', 'false'] },
      featured: { column: 'is_featured', values: ['true', 'false'] },
    },
  });
  return { ...result, rows: (result.rows as DestinationRow[]).map((row) => withImages(ctx, row)) };
}

async function findDestination(ctx: Context, id: string): Promise<DestinationRow> {
  const { data, error } = await ctx.db.from('destinations').select('*').eq('id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This destination');
  return data;
}

export const getDestination = async (ctx: Context, id: string) => withImages(ctx, await findDestination(ctx, id));

export async function createDestination(ctx: Context) {
  const body = parse(destinationBody, await readJson(ctx.req));
  const { data, error } = await ctx.db.from('destinations').insert(body).select().single();
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'destination', data.id);
  return withImages(ctx, data);
}

export async function updateDestination(ctx: Context, id: string) {
  const patch = parse(destinationBody.partial(), await readJson(ctx.req));
  const before = await findDestination(ctx, id);
  const { data, error } = await ctx.db.from('destinations').update(patch).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This destination');
  await removeImages(ctx, before.image_paths.filter((path) => !data.image_paths.includes(path)));
  await audit(ctx, 'update', 'destination', id, { fields: Object.keys(patch) });
  return withImages(ctx, data);
}

export async function deleteDestination(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('destinations').delete().eq('id', id).select('id, image_paths').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This destination');
  await removeImages(ctx, data.image_paths);
  await audit(ctx, 'delete', 'destination', id);
  return { deleted: true };
}

/** Identifies the image from its contents, not from the name or type the browser sent. */
function sniffImage(bytes: Uint8Array): { ext: string; type: string } | null {
  const starts = (offset: number, ...values: number[]) => values.every((value, i) => bytes[offset + i] === value);
  if (starts(0, 0xff, 0xd8, 0xff)) return { ext: 'jpg', type: 'image/jpeg' };
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: 'png', type: 'image/png' };
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return { ext: 'webp', type: 'image/webp' };
  return null;
}

export async function uploadDestinationImage(ctx: Context) {
  const tooLarge = new HttpError(413, 'too_large', 'Images can be up to 5 MB.');
  if (Number(ctx.req.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES + 10_000) throw tooLarge;

  const form = await ctx.req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'no_file', 'Choose an image to upload.');
  if (file.size > MAX_IMAGE_BYTES) throw tooLarge;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = sniffImage(bytes);
  if (!image) throw new HttpError(422, 'invalid', 'Use a JPG, PNG or WebP image.');

  const path = `${crypto.randomUUID()}.${image.ext}`;
  const { error } = await ctx.db.storage.from(BUCKET).upload(path, bytes, { contentType: image.type });
  if (error) {
    console.error(error);
    throw new HttpError(502, 'storage_error', 'The image could not be uploaded. Try again.');
  }
  return { path, url: imageUrl(ctx, path) };
}
