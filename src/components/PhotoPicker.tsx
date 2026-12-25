import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import type { FormImage } from '@/lib/photos';

const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Picks up to eight photos. New ones are only uploaded when the form is saved. */
export function PhotoPicker({ images, onChange, disabled, error }: { images: FormImage[]; onChange: (images: FormImage[]) => void; disabled: boolean; error?: string }) {
  const [problem, setProblem] = useState('');
  const previews = useRef<string[]>([]);
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const usable = files.filter((file) => file.size <= MAX_IMAGE_BYTES);
    const room = MAX_IMAGES - images.length;
    setProblem(usable.length < files.length ? 'Images can be up to 5 MB.' : usable.length > room ? `Use at most ${MAX_IMAGES} images.` : '');
    const added = usable.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }));
    previews.current.push(...added.map((image) => image.url));
    onChange([...images, ...added]);
  };

  return (
    <div className="sm:col-span-2">
      <p className="mb-1.5 text-xs font-bold text-[#665c54]">Images</p>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {images.map((image, index) => (
          <div key={image.url} className="relative">
            <img src={image.url} alt="" className="h-24 w-full rounded-xl object-cover" />
            {index === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#5e554e]">Cover</span>}
            <button type="button" aria-label="Remove image" disabled={disabled} onClick={() => onChange(images.filter((_, other) => other !== index))} className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-[#5e554e] hover:text-[#b43e32]"><X className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        {images.length < MAX_IMAGES && <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#e3cfbb] text-xs font-semibold text-[#8a7d72] hover:border-[#f39a4c]"><ImagePlus className="h-5 w-5 text-[#ef780d]" /> Add images<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled} className="sr-only" onChange={addFiles} /></label>}
      </div>
      <p className={`mt-1 text-xs ${problem || error ? 'font-medium text-[#b43e32]' : 'text-[#94887e]'}`}>{problem || error || 'JPG, PNG or WebP, up to 5 MB each. The first image is the cover.'}</p>
    </div>
  );
}
