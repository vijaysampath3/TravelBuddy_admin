import { useState } from 'react';
import { Building2, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';
import { api, errorMessage, type Hotel } from '@/lib/adminApi';
import { formatDateTime } from '@/lib/adminData';
import { useSubmit, useToast } from '@/lib/hooks';
import { type FormImage, numberOrUndefined, uploadPhotos } from '@/lib/photos';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { PhotoPicker } from '@/components/PhotoPicker';
import { ActionModal, type ActionRequest, Avatar, Badge, DetailCard, DetailRow, Drawer, FormField, FormModal, IconButton, inputClass } from '@/components/ui';
import { type SectionProps, splitTags } from './shared';

const nightly = (value: number | null) => (value === null ? '' : `₹${value.toLocaleString('en-IN')} per night`);

function HotelForm({ hotel, onClose, onSaved }: { hotel: Hotel | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: hotel?.name ?? '',
    address: hotel?.address ?? '',
    city: hotel?.city ?? 'Visakhapatnam',
    latitude: hotel ? String(hotel.latitude) : '',
    longitude: hotel ? String(hotel.longitude) : '',
    description: hotel?.description ?? '',
    phone: hotel?.phone ?? '',
    website: hotel?.website ?? '',
    price_per_night: hotel?.price_per_night?.toString() ?? '',
    rating_label: hotel?.rating_label ?? '',
    amenities: hotel?.amenities.join(', ') ?? '',
  });
  const [active, setActive] = useState(hotel?.is_active ?? true);
  const [images, setImages] = useState<FormImage[]>(hotel?.images ?? []);
  const { saving, error, fields, submit } = useSubmit();

  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });
  const save = () => void submit(async () => {
    const image_paths = await uploadPhotos(images, api.uploadHotelImage, setImages);
    const body = {
      ...form,
      phone: form.phone.trim() || null,
      latitude: numberOrUndefined(form.latitude),
      longitude: numberOrUndefined(form.longitude),
      price_per_night: numberOrUndefined(form.price_per_night) ?? null,
      amenities: splitTags(form.amenities),
      is_active: active,
      image_paths,
    };
    if (hotel) await api.patch(`/hotels/${hotel.id}`, body);
    else await api.post('/hotels', body);
    onSaved();
  });
  // Checked before uploading so an incomplete form never leaves stray images behind.
  const missing = [form.name, form.city, form.latitude, form.longitude].some((value) => !value.trim());

  return (
    <FormModal title={hotel ? 'Edit hotel' : 'Add hotel'} submitLabel={hotel ? 'Save changes' : 'Add hotel'} saving={saving} error={error} disabled={missing} onSubmit={save} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Hotel name" required wide error={fields.name}><input {...bind('name')} maxLength={120} /></FormField>
        <FormField label="Address" error={fields.address}><input {...bind('address')} maxLength={200} placeholder="Beach Road" /></FormField>
        <FormField label="City" required error={fields.city}><input {...bind('city')} /></FormField>
        <FormField label="Latitude" required error={fields.latitude} hint="In Google Maps, right-click the hotel to copy both numbers."><input {...bind('latitude')} type="number" step="any" placeholder="17.7106" /></FormField>
        <FormField label="Longitude" required error={fields.longitude}><input {...bind('longitude')} type="number" step="any" placeholder="83.3160" /></FormField>
        <FormField label="Description" wide error={fields.description}><textarea {...bind('description')} rows={3} maxLength={4000} /></FormField>
        <FormField label="Price per night (₹)" error={fields.price_per_night}><input {...bind('price_per_night')} type="number" min={0} step={1} /></FormField>
        <FormField label="Rating" error={fields.rating_label}><input {...bind('rating_label')} maxLength={15} placeholder="4.5 (1.2K)" /></FormField>
        <FormField label="Phone" error={fields.phone}><input {...bind('phone')} type="tel" placeholder="+91 98765 43210" /></FormField>
        <FormField label="Website" error={fields.website}><input {...bind('website')} type="url" placeholder="https://" /></FormField>
        <FormField label="Amenities" wide error={fields.amenities} hint="Separate with commas."><input {...bind('amenities')} placeholder="Free Wi-Fi, Pool, Parking, Breakfast" /></FormField>
        <PhotoPicker images={images} onChange={setImages} disabled={saving} error={fields.image_paths} />
        <label className="flex items-center gap-2 text-sm font-semibold text-[#5e554e] sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={active} onChange={(event) => setActive(event.target.checked)} /> Show in the app</label>
      </div>
    </FormModal>
  );
}

function HotelDrawer({ hotel, onClose }: { hotel: Hotel; onClose: () => void }) {
  return (
    <Drawer eyebrow="Hotel" title={hotel.name} subtitle={[hotel.address, hotel.city].filter(Boolean).join(', ')} onClose={onClose}>
      {hotel.images.length > 0 && <div className="grid grid-cols-2 gap-2.5">{hotel.images.map((image) => <img key={image.path} src={image.url} alt={hotel.name} className="h-36 w-full rounded-xl object-cover" />)}</div>}
      {hotel.description && <DetailCard title="About"><p className="whitespace-pre-line text-sm leading-6 text-[#5e554e]">{hotel.description}</p></DetailCard>}
      <DetailCard title="Details">
        <DetailRow label="Status" value={<Badge value={hotel.is_active ? 'Active' : 'Inactive'} />} />
        <DetailRow label="Price" value={nightly(hotel.price_per_night)} />
        <DetailRow label="Rating" value={hotel.rating_label} />
        <DetailRow label="Phone" value={hotel.phone} />
        <DetailRow label="Website" value={hotel.website && <a href={hotel.website} target="_blank" rel="noreferrer" className="break-all text-[#dc6509] underline">{hotel.website}</a>} />
        <DetailRow label="Amenities" value={hotel.amenities.join(', ')} />
        <DetailRow label="Coordinates" value={`${hotel.latitude}, ${hotel.longitude}`} />
        <DetailRow label="Updated" value={formatDateTime(hotel.updated_at)} />
      </DetailCard>
    </Drawer>
  );
}

export default function HotelsSection({ initialSearch }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<Hotel | null>(null);
  const [form, setForm] = useState<{ hotel: Hotel | null } | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    toast(message);
  };
  const toggle = async (row: Hotel) => {
    try {
      await api.patch(`/hotels/${row.id}`, { is_active: !row.is_active });
      done(row.is_active ? 'Hidden from the app' : 'Showing in the app');
    } catch (error) {
      toast(`Not saved: ${errorMessage(error)}`);
    }
  };
  const confirmDelete = (row: Hotel) => setAction({
    title: 'Delete hotel',
    message: `Permanently delete ${row.name} and its images? This cannot be undone. To take it out of the app for now, hide it instead.`,
    confirmLabel: 'Delete permanently',
    danger: true,
    run: async () => {
      await api.remove(`/hotels/${row.id}`);
      done('Hotel deleted');
    },
  });

  return (
    <>
      <ListSection<Hotel>
        title="Hotels" path="/hotels" version={version} initialSearch={initialSearch} onRefresh={() => undefined} onAdd={() => setForm({ hotel: null })} addLabel="Add hotel" stats={[]}
        searchPlaceholder="Search by name, address or city"
        filters={[{ name: 'active', label: 'All statuses', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] }]}
        note="Hotels appear on the app's map. One with photos, a description or other details opens a page with all of it. One with only a name and address is just shown on the map."
        emptyText="No hotels yet. Add the first one with Add hotel." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.images[0]?.url ?? null} icon={Building2} />} title={row.name} onClick={() => setViewing(row)} lines={[[row.address, row.city].filter(Boolean).join(', '), [nightly(row.price_per_night), row.rating_label, row.images.length ? `${row.images.length} ${row.images.length === 1 ? 'photo' : 'photos'}` : 'No photos'].filter(Boolean).join(' · ')]} />
            <RowSide>
              <Badge value={row.is_active ? 'Active' : 'Inactive'} />
              <IconButton label={row.is_active ? 'Hide from the app' : 'Show in the app'} icon={row.is_active ? EyeOff : Eye} onClick={() => void toggle(row)} />
              <IconButton label="Edit hotel" icon={Pencil} onClick={() => setForm({ hotel: row })} />
              <IconButton label="Delete hotel" icon={Trash2} danger onClick={() => confirmDelete(row)} />
            </RowSide>
          </>
        )}
      />
      {viewing && <HotelDrawer hotel={viewing} onClose={() => setViewing(null)} />}
      {form && <HotelForm hotel={form.hotel} onClose={() => setForm(null)} onSaved={() => { setForm(null); done(form.hotel ? 'Hotel updated' : 'Hotel added'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
