import { z } from 'npm:zod@3';
import type { Context } from './context.ts';
import { HttpError } from './http.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const publicUrl = (ctx: Context, bucket: string, path: string): string =>
  ctx.db.storage.from(bucket).getPublicUrl(path).data.publicUrl;

export async function removeImages(ctx: Context, bucket: string, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await ctx.db.storage.from(bucket).remove(paths);
  // Leftover files are harmless, and the record itself is already saved.
  if (error) console.error('Could not remove images', paths, error);
}

/** Identifies the image from its contents, not from the name or type the browser sent. */
function sniffImage(bytes: Uint8Array): { ext: string; type: string } | null {
  const starts = (offset: number, ...values: number[]) => values.every((value, i) => bytes[offset + i] === value);
  if (starts(0, 0xff, 0xd8, 0xff)) return { ext: 'jpg', type: 'image/jpeg' };
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: 'png', type: 'image/png' };
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return { ext: 'webp', type: 'image/webp' };
  return null;
}

export async function uploadImage(ctx: Context, bucket: string) {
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
  const { error } = await ctx.db.storage.from(bucket).upload(path, bytes, { contentType: image.type });
  if (error) {
    console.error(error);
    throw new HttpError(502, 'storage_error', 'The image could not be uploaded. Try again.');
  }
  return { path, url: publicUrl(ctx, bucket, path) };
}

const PLACE_BUCKET = 'destination-images';
const MAX_IMAGES = 8;

/** Photos of a destination or hotel. The bucket holds nothing else. */
export const imagePaths = z.array(z.string().regex(/^[\w-]+\.(jpg|png|webp)$/, 'Upload the image again.'))
  .max(MAX_IMAGES, `Use at most ${MAX_IMAGES} images.`).optional();

export const placeImageUrl = (ctx: Context, path: string) => publicUrl(ctx, PLACE_BUCKET, path);

export const withImages = <T extends { image_paths: string[] }>(ctx: Context, row: T) => ({
  ...row,
  images: row.image_paths.map((path) => ({ path, url: placeImageUrl(ctx, path) })),
});

export const removePlaceImages = (ctx: Context, paths: string[]) => removeImages(ctx, PLACE_BUCKET, paths);
export const uploadPlaceImage = (ctx: Context) => uploadImage(ctx, PLACE_BUCKET);
