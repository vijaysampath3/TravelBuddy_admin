import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, ImagePlus, MapPin, Pencil, Star, StarOff, Trash2, X } from 'lucide-react';
import { api, type Destination, type DestinationImage, errorMessage } from '@/lib/adminApi';
import { formatDateTime, formatShortDate } from '@/lib/adminData';
import { useSubmit, useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { ActionModal, type ActionRequest, Avatar, Badge, DetailCard, DetailRow, Drawer, FormField, FormModal, IconButton, inputClass } from '@/components/ui';
import type { SectionProps } from './shared';

// Keep in step with CATEGORIES in supabase/functions/admin-api/destinations.ts.
const CATEGORIES = ['Beach', 'Hill Station', 'Heritage', 'Temple & Spiritual', 'Nature', 'Wildlife', 'Adventure', 'City', 'Museum', 'Food & Culture', 'Other'];
const MAX_IMAGES = 8;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const budget = (value: number | null) => (value === null ? '' : `₹${Number(value).toLocaleString('en-IN')}`);

type FormImage = (DestinationImage & { file?: undefined }) | { file: File; url: string };

function DestinationForm({ destination, onClose, onSaved }: { destination: Destination | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: destination?.name ?? '',
    description: destination?.description ?? '',
    state: destination?.state ?? '',
    city: destination?.city ?? '',
    country: destination?.country ?? 'India',
    latitude: destination ? String(destination.latitude) : '',
    longitude: destination ? String(destination.longitude) : '',
    category: destination?.category ?? '',
    best_season: destination?.best_season ?? '',
    estimated_budget: destination?.estimated_budget != null ? String(destination.estimated_budget) : '',
  });
  const [featured, setFeatured] = useState(destination?.is_featured ?? false);
  const [active, setActive] = useState(destination?.is_active ?? true);
  const [images, setImages] = useState<FormImage[]>(destination?.images ?? []);
  const [imageError, setImageError] = useState('');
  const { saving, error, fields, submit } = useSubmit();

  const previews = useRef<string[]>([]);
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });

  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const usable = files.filter((file) => file.size <= MAX_IMAGE_BYTES);
    const room = MAX_IMAGES - images.length;
    setImageError(usable.length < files.length ? 'Images can be up to 5 MB.' : usable.length > room ? `Use at most ${MAX_IMAGES} images.` : '');
    const added = usable.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }));
    previews.current.push(...added.map((image) => image.url));
    setImages([...images, ...added]);
  };

  const save = () => void submit(async () => {
    // Upload new images first, remembering each one so a retry does not upload it twice.
    const uploaded = [...images];
    for (const [index, image] of uploaded.entries()) {
      if (image.file) {
        uploaded[index] = await api.uploadDestinationImage(image.file);
        setImages([...uploaded]);
      }
    }
    const number = (value: string) => (value.trim() === '' ? undefined : Number(value));
    const body = {
      ...form,
      latitude: number(form.latitude),
      longitude: number(form.longitude),
      estimated_budget: number(form.estimated_budget) ?? null,
      is_featured: featured,
      is_active: active,
      image_paths: uploaded.flatMap((image) => (image.file ? [] : [image.path])),
    };
    if (destination) await api.patch(`/destinations/${destination.id}`, body);
    else await api.post('/destinations', body);
    onSaved();
  });

  // Checked before uploading so an incomplete form never leaves stray images behind.
  const missing = [form.name, form.description, form.city, form.state, form.country, form.latitude, form.longitude, form.category].some((value) => !value.trim());

  return (
    <FormModal title={destination ? 'Edit destination' : 'Add destination'} submitLabel={destination ? 'Save changes' : 'Add destination'} saving={saving} error={error} disabled={missing} onSubmit={save} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Destination name" required error={fields.name}><input {...bind('name')} /></FormField>
        <FormField label="Category" required error={fields.category}><select {...bind('category')}><option value="">Choose a category</option>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></FormField>
        <FormField label="Description" required wide error={fields.description}><textarea {...bind('description')} rows={3} maxLength={4000} /></FormField>
        <FormField label="City" required error={fields.city}><input {...bind('city')} /></FormField>
        <FormField label="State" required error={fields.state}><input {...bind('state')} /></FormField>
        <FormField label="Country" required error={fields.country}><input {...bind('country')} /></FormField>
        <FormField label="Best visiting season" error={fields.best_season}><input {...bind('best_season')} placeholder="October to March" /></FormField>
        <FormField label="Latitude" required error={fields.latitude}><input {...bind('latitude')} type="number" step="any" placeholder="17.7141" /></FormField>
        <FormField label="Longitude" required error={fields.longitude}><input {...bind('longitude')} type="number" step="any" placeholder="83.3236" /></FormField>
        <FormField label="Estimated budget (₹)" error={fields.estimated_budget}><input {...bind('estimated_budget')} type="number" min={0} step="any" /></FormField>
        <div className="flex items-end gap-5 pb-2.5 text-sm font-semibold text-[#5e554e]">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={featured} onChange={(event) => setFeatured(event.target.checked)} /> Featured</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={active} onChange={(event) => setActive(event.target.checked)} /> Active</label>
        </div>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs font-bold text-[#665c54]">Images</p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {images.map((image, index) => (
              <div key={image.url} className="relative">
                <img src={image.url} alt="" className="h-24 w-full rounded-xl object-cover" />
                {index === 0 && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#5e554e]">Cover</span>}
                <button type="button" aria-label="Remove image" disabled={saving} onClick={() => setImages(images.filter((_, other) => other !== index))} className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-[#5e554e] hover:text-[#b43e32]"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            {images.length < MAX_IMAGES && <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#e3cfbb] text-xs font-semibold text-[#8a7d72] hover:border-[#f39a4c]"><ImagePlus className="h-5 w-5 text-[#ef780d]" /> Add images<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={saving} className="sr-only" onChange={addFiles} /></label>}
          </div>
          <p className={`mt-1 text-xs ${imageError ? 'font-medium text-[#b43e32]' : 'text-[#94887e]'}`}>{imageError || fields.image_paths || 'JPG, PNG or WebP, up to 5 MB each. The first image is the cover.'}</p>
        </div>
      </div>
    </FormModal>
  );
}

function DestinationDrawer({ destination, onClose }: { destination: Destination; onClose: () => void }) {
  return (
    <Drawer eyebrow={destination.category} title={destination.name} subtitle={`${destination.city}, ${destination.state}, ${destination.country}`} onClose={onClose}>
      {destination.images.length > 0 && <div className="grid grid-cols-2 gap-2.5">{destination.images.map((image) => <img key={image.path} src={image.url} alt={destination.name} className="h-36 w-full rounded-xl object-cover" />)}</div>}
      <DetailCard title="About"><p className="whitespace-pre-line text-sm leading-6 text-[#5e554e]">{destination.description}</p></DetailCard>
      <DetailCard title="Details">
        <DetailRow label="Status" value={<Badge value={destination.is_active ? 'Active' : 'Inactive'} />} />
        <DetailRow label="Featured" value={destination.is_featured ? 'Yes' : 'No'} />
        <DetailRow label="Coordinates" value={`${destination.latitude}, ${destination.longitude}`} />
        <DetailRow label="Best visiting season" value={destination.best_season} />
        <DetailRow label="Estimated budget" value={budget(destination.estimated_budget)} />
        <DetailRow label="Created" value={formatDateTime(destination.created_at)} />
        <DetailRow label="Updated" value={formatDateTime(destination.updated_at)} />
      </DetailCard>
    </Drawer>
  );
}

export default function DestinationsSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<Destination | null>(null);
  const [form, setForm] = useState<{ destination: Destination | null } | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    onChanged();
    toast(message);
  };
  const patch = async (row: Destination, change: Partial<Destination>, message: string) => {
    try {
      await api.patch(`/destinations/${row.id}`, change);
      done(message);
    } catch (error) {
      toast(`Not saved: ${errorMessage(error)}`);
    }
  };
  const confirmDelete = (row: Destination) => setAction({
    title: 'Delete destination',
    message: `Permanently delete ${row.name} and its images? This cannot be undone. Destinations with buddy requests cannot be deleted; make them inactive instead.`,
    confirmLabel: 'Delete permanently',
    danger: true,
    run: async () => {
      await api.remove(`/destinations/${row.id}`);
      done('Destination deleted');
    },
  });

  return (
    <>
      <ListSection<Destination>
        title="Destinations" path="/destinations" version={version} initialSearch={initialSearch} onRefresh={onChanged} onAdd={() => setForm({ destination: null })}
        stats={[
          { value: stats?.destinations, label: 'Total destinations', note: 'Active and inactive' },
          { value: stats?.activeDestinations, label: 'Active destinations', note: 'Available for requests' },
          { value: stats?.featuredDestinations, label: 'Featured destinations', note: 'Highlighted' },
        ]}
        searchPlaceholder="Search by name or location"
        filters={[
          { name: 'category', label: 'All categories', options: CATEGORIES.map((category) => ({ value: category, label: category })) },
          { name: 'active', label: 'All statuses', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
        ]}
        emptyText="No destinations yet. Add the first one with Add new." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.images[0]?.url ?? null} icon={MapPin} />} title={row.name} onClick={() => setViewing(row)} lines={[`${row.city}, ${row.state}, ${row.country}`, [row.category, budget(row.estimated_budget), `Updated ${formatShortDate(row.updated_at)}`].filter(Boolean).join(' · ')]} />
            <RowSide>
              {row.is_featured && <Badge value="Featured" tone="pending" />}
              <Badge value={row.is_active ? 'Active' : 'Inactive'} />
              <IconButton label={row.is_featured ? 'Remove from featured' : 'Mark as featured'} icon={row.is_featured ? StarOff : Star} onClick={() => void patch(row, { is_featured: !row.is_featured }, row.is_featured ? 'Removed from featured' : 'Marked as featured')} />
              <IconButton label={row.is_active ? 'Make inactive' : 'Make active'} icon={row.is_active ? EyeOff : Eye} onClick={() => void patch(row, { is_active: !row.is_active }, row.is_active ? 'Destination is now inactive' : 'Destination is now active')} />
              <IconButton label="Edit destination" icon={Pencil} onClick={() => setForm({ destination: row })} />
              <IconButton label="Delete destination" icon={Trash2} danger onClick={() => confirmDelete(row)} />
            </RowSide>
          </>
        )}
      />
      {viewing && <DestinationDrawer destination={viewing} onClose={() => setViewing(null)} />}
      {form && <DestinationForm destination={form.destination} onClose={() => setForm(null)} onSaved={() => { setForm(null); done(form.destination ? 'Destination updated' : 'Destination added'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
