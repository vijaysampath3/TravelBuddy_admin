import { useState } from 'react';
import { Eye, EyeOff, MapPin, Pencil, Star, StarOff, Trash2 } from 'lucide-react';
import { api, type Destination, errorMessage, type PlaceTag } from '@/lib/adminApi';
import { formatDateTime, formatShortDate } from '@/lib/adminData';
import { useAsync, useSubmit, useToast } from '@/lib/hooks';
import { type FormImage, numberOrUndefined, uploadPhotos } from '@/lib/photos';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { PhotoPicker } from '@/components/PhotoPicker';
import { TagManager } from '@/components/TagManager';
import { ActionModal, type ActionRequest, Avatar, Badge, DetailCard, DetailRow, Drawer, ErrorNote, FormField, FormModal, IconButton, inputClass } from '@/components/ui';
import type { SectionProps } from './shared';

const budget = (value: number | null) => (value === null ? '' : `₹${Number(value).toLocaleString('en-IN')}`);

function DestinationForm({ destination, tags, onClose, onSaved }: { destination: Destination | null; tags: PlaceTag[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: destination?.name ?? '',
    description: destination?.description ?? '',
    state: destination?.state ?? '',
    city: destination?.city ?? '',
    country: destination?.country ?? 'India',
    latitude: destination ? String(destination.latitude) : '',
    longitude: destination ? String(destination.longitude) : '',
    category: destination?.category ?? '',
    subtitle: destination?.subtitle ?? '',
    rating_label: destination?.rating_label ?? '',
    duration_label: destination?.duration_label ?? '',
    distance_label: destination?.distance_label ?? '',
    adult_price: destination?.adult_price?.toString() ?? '',
    child_price: destination?.child_price?.toString() ?? '',
    best_season: destination?.best_season ?? '',
    estimated_budget: destination?.estimated_budget != null ? String(destination.estimated_budget) : '',
  });
  const [featured, setFeatured] = useState(destination?.is_featured ?? false);
  const [active, setActive] = useState(destination?.is_active ?? true);
  const [images, setImages] = useState<FormImage[]>(destination?.images ?? []);
  const { saving, error, fields, submit } = useSubmit();

  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });

  const save = () => void submit(async () => {
    const image_paths = await uploadPhotos(images, api.uploadDestinationImage, setImages);
    const body = {
      ...form,
      latitude: numberOrUndefined(form.latitude),
      longitude: numberOrUndefined(form.longitude),
      adult_price: numberOrUndefined(form.adult_price) ?? null,
      child_price: numberOrUndefined(form.child_price) ?? null,
      estimated_budget: numberOrUndefined(form.estimated_budget) ?? null,
      is_featured: featured,
      is_active: active,
      image_paths,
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
        <FormField label="Category" required error={fields.category} hint="Add more under Categories, below the list."><select {...bind('category')}><option value="">Choose a category</option>{tags.map((tag) => <option key={tag.id}>{tag.name}</option>)}</select></FormField>
        <FormField label="Short line" wide error={fields.subtitle} hint="Shown under the name on the map card."><input {...bind('subtitle')} maxLength={60} placeholder="Golden Sands • Hidden Cove" /></FormField>
        <FormField label="Description" required wide error={fields.description}><textarea {...bind('description')} rows={3} maxLength={4000} /></FormField>
        <FormField label="City" required error={fields.city}><input {...bind('city')} /></FormField>
        <FormField label="State" required error={fields.state}><input {...bind('state')} /></FormField>
        <FormField label="Country" required error={fields.country}><input {...bind('country')} /></FormField>
        <FormField label="Best visiting season" error={fields.best_season}><input {...bind('best_season')} placeholder="October to March" /></FormField>
        <FormField label="Latitude" required error={fields.latitude} hint="In Google Maps, right-click the place to copy both numbers."><input {...bind('latitude')} type="number" step="any" placeholder="17.7141" /></FormField>
        <FormField label="Longitude" required error={fields.longitude}><input {...bind('longitude')} type="number" step="any" placeholder="83.3236" /></FormField>
        <FormField label="Adult price (₹)" error={fields.adult_price} hint="Leave empty for a travel guide without booking."><input {...bind('adult_price')} type="number" min={0} step={1} /></FormField>
        <FormField label="Child price (₹)" error={fields.child_price} hint="If empty, children pay the adult price."><input {...bind('child_price')} type="number" min={0} step={1} /></FormField>
        <FormField label="Duration" error={fields.duration_label}><input {...bind('duration_label')} maxLength={30} placeholder="2 – 3 hours" /></FormField>
        <FormField label="Rating" error={fields.rating_label}><input {...bind('rating_label')} maxLength={15} placeholder="4.8 (2.1K)" /></FormField>
        <FormField label="Distance" error={fields.distance_label} hint="If empty, the app works it out from the city centre."><input {...bind('distance_label')} maxLength={20} placeholder="12 km" /></FormField>
        <FormField label="Estimated budget (₹)" error={fields.estimated_budget}><input {...bind('estimated_budget')} type="number" min={0} step="any" /></FormField>
        <div className="flex items-end gap-5 pb-2.5 text-sm font-semibold text-[#5e554e]">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={featured} onChange={(event) => setFeatured(event.target.checked)} /> Featured</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={active} onChange={(event) => setActive(event.target.checked)} /> Active</label>
        </div>
        <PhotoPicker images={images} onChange={setImages} disabled={saving} error={fields.image_paths} />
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
        <DetailRow label="Short line" value={destination.subtitle} />
        <DetailRow label="Adult price" value={budget(destination.adult_price)} />
        <DetailRow label="Child price" value={budget(destination.child_price)} />
        <DetailRow label="Duration" value={destination.duration_label} />
        <DetailRow label="Rating" value={destination.rating_label} />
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
  const { data: tags, error: tagError, reload: reloadTags } = useAsync('place-tags', () => api.get<PlaceTag[]>('/place-tags'));
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    void reloadTags();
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
        title="Destinations" path="/destinations" version={version} initialSearch={initialSearch} onRefresh={() => { onChanged(); void reloadTags(); }} onAdd={() => setForm({ destination: null })}
        stats={[
          { value: stats?.destinations, label: 'Total destinations', note: 'Active and inactive' },
          { value: stats?.activeDestinations, label: 'Active destinations', note: 'On the Explore map' },
          { value: stats?.featuredDestinations, label: 'Featured destinations', note: 'Shown first on the map' },
        ]}
        searchPlaceholder="Search by name or location"
        filters={[
          { name: 'category', label: 'All categories', options: (tags ?? []).map((tag) => ({ value: tag.name, label: tag.name })) },
          { name: 'active', label: 'All statuses', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
        ]}
        emptyText="No destinations yet. Add the first one with Add new." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.images[0]?.url ?? null} icon={MapPin} />} title={row.name} onClick={() => setViewing(row)} lines={[`${row.city}, ${row.state}, ${row.country}`, [row.category, row.adult_price === null ? 'Travel guide' : `From ${budget(row.adult_price)}`, `Updated ${formatShortDate(row.updated_at)}`].filter(Boolean).join(' · ')]} />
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
      {tagError && <div className="mt-5"><ErrorNote message={tagError} onRetry={() => void reloadTags()} /></div>}
      {tags && <TagManager tags={tags} onChanged={async () => { await reloadTags(); setVersion((current) => current + 1); }} />}
      {viewing && <DestinationDrawer destination={viewing} onClose={() => setViewing(null)} />}
      {form && <DestinationForm destination={form.destination} tags={tags ?? []} onClose={() => setForm(null)} onSaved={() => { setForm(null); done(form.destination ? 'Destination updated' : 'Destination added'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
