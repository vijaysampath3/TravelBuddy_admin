import { z } from 'npm:zod@3';
import { audit, type Context, httpsUrl, listRows, optionalText, phone, price, requiredText } from './context.ts';
import { coordinate } from './destinations.ts';
import { dbError, notFound, parse, readJson } from './http.ts';
import { imagePaths, removePlaceImages, uploadPlaceImage, withImages } from './images.ts';

const hotelBody = z.object({
  name: requiredText('Hotel name'),
  address: optionalText(200),
  city: requiredText('City'),
  latitude: coordinate('Latitude', 90),
  longitude: coordinate('Longitude', 180),
  description: optionalText(4000),
  phone: phone.nullable().optional(),
  website: httpsUrl,
  price_per_night: price,
  rating_label: optionalText(15),
  amenities: z.array(requiredText('Amenity', 30)).max(20, 'Use at most 20 amenities.').optional(),
  image_paths: imagePaths,
  is_active: z.boolean().optional(),
}).strict();

interface HotelRow {
  id: string;
  image_paths: string[];
}

export async function listHotels(ctx: Context) {
  const result = await listRows(ctx, {
    table: 'hotels',
    searchColumns: ['name', 'address', 'city'],
    filters: { active: { column: 'is_active', values: ['true', 'false'] } },
  });
  return { ...result, rows: (result.rows as HotelRow[]).map((row) => withImages(ctx, row)) };
}

async function findHotel(ctx: Context, id: string): Promise<HotelRow> {
  const { data, error } = await ctx.db.from('hotels').select('*').eq('id', id).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This hotel');
  return data;
}

export const getHotel = async (ctx: Context, id: string) => withImages(ctx, await findHotel(ctx, id));

export async function createHotel(ctx: Context) {
  const body = parse(hotelBody, await readJson(ctx.req));
  const { data, error } = await ctx.db.from('hotels').insert(body).select().single();
  if (error) throw dbError(error);
  await audit(ctx, 'create', 'hotel', data.id);
  return withImages(ctx, data);
}

export async function updateHotel(ctx: Context, id: string) {
  const patch = parse(hotelBody.partial(), await readJson(ctx.req));
  const before = await findHotel(ctx, id);
  const { data, error } = await ctx.db.from('hotels').update(patch).eq('id', id).select().maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This hotel');
  await removePlaceImages(ctx, before.image_paths.filter((path) => !data.image_paths.includes(path)));
  await audit(ctx, 'update', 'hotel', id, { fields: Object.keys(patch) });
  return withImages(ctx, data);
}

export async function deleteHotel(ctx: Context, id: string) {
  const { data, error } = await ctx.db.from('hotels').delete().eq('id', id).select('name, image_paths').maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw notFound('This hotel');
  await removePlaceImages(ctx, data.image_paths);
  await audit(ctx, 'delete', 'hotel', id, { name: data.name });
  return { deleted: true };
}

export const uploadHotelImage = uploadPlaceImage;
