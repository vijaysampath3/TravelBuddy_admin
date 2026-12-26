import { z } from 'npm:zod@3';
import { audit, type Context, listRows, optionalText, price, requiredText } from './context.ts';
import { dbError, notFound, parse, readJson } from './http.ts';
import { imagePaths, removePlaceImages, uploadPlaceImage, withImages } from './images.ts';

export const coordinate = (label: string, limit: number) =>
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
  category: requiredText('Category', 24),
  subtitle: optionalText(60),
  rating_label: optionalText(15),
  duration_label: optionalText(30),
  distance_label: optionalText(20),
  adult_price: price,
  child_price: price,
  best_season: optionalText(),
  estimated_budget: z.number({ invalid_type_error: 'Budget must be a number.' })
    .min(0, 'Budget cannot be negative.').max(99999999, 'Budget is too large.').nullable().optional(),
  is_featured: z.boolean().optional(),
  is_active: z.boolean().optional(),
  image_paths: imagePaths,
}).strict();

interface DestinationRow {
  id: string;
  image_paths: string[];
}

export async function listDestinations(ctx: Context) {
  const result = await listRows(ctx, {
    table: 'destinations',
    searchColumns: ['name', 'city', 'state', 'country'],
    filters: {
      category: { column: 'category' },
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
  await removePlaceImages(ctx, before.image_paths.filter((path) => !data.image_paths.includes(path)));
  await audit(ctx, 'update', 'destination', id, { fields: Object.keys(patch) });
  return withImages(ctx, data);
}

export async function deleteDestination(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('destinations').delete().eq('id', id).select('id, image_paths').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This destination');
  await removePlaceImages(ctx, data.image_paths);
  await audit(ctx, 'delete', 'destination', id);
  return { deleted: true };
}

export const uploadDestinationImage = uploadPlaceImage;
