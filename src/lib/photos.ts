import type { DestinationImage } from '@/lib/adminApi';

export type FormImage = (DestinationImage & { file?: undefined }) | { file: File; url: string };

/** Uploads the new images and returns every path. `remember` is told after each one, so a retry does not upload it twice. */
export async function uploadPhotos(images: FormImage[], upload: (file: File) => Promise<DestinationImage>, remember: (images: FormImage[]) => void): Promise<string[]> {
  const uploaded = [...images];
  for (const [index, image] of uploaded.entries()) {
    if (image.file) {
      uploaded[index] = await upload(image.file);
      remember([...uploaded]);
    }
  }
  return uploaded.flatMap((image) => (image.file ? [] : [image.path]));
}

export const numberOrUndefined = (value: string) => (value.trim() === '' ? undefined : Number(value));
