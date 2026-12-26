import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, type AppContent, type ContentItem, type ContentSection, errorMessage, type PlaceTag } from '@/lib/adminApi';
import { CATEGORY_ICONS, categoryIcon } from '@/lib/categoryIcons';
import { useAsync, useSubmit, useToast } from '@/lib/hooks';
import { sectionIntro } from '@/lib/sections';
import { HomePreview } from '@/components/HomePreview';
import { ActionModal, type ActionRequest, Badge, cardClass, ErrorNote, FormField, FormModal, IconButton, inputClass, Loading, SectionHeader } from '@/components/ui';
import { fromLocalInput, publishStatus, scheduleText, splitTags, STATUS_TONE, toLocalInput } from './shared';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type TextField = 'subtitle' | 'badge_text' | 'caption' | 'slogan' | 'distance_label' | 'rating_label' | 'duration_label';

interface FieldConfig {
  name: TextField;
  label: string;
  max: number;
  placeholder?: string;
  hint?: string;
  lines?: boolean;
}

const caption: FieldConfig = { name: 'caption', label: 'Category and place', max: 80, placeholder: 'Nature & Hills • Araku', hint: 'Shown under the title on the booking page.' };
const rating: FieldConfig = { name: 'rating_label', label: 'Rating', max: 15, placeholder: '4.8 (2.1K)' };
const duration: FieldConfig = { name: 'duration_label', label: 'Duration', max: 30, placeholder: '2 – 3 hours' };

interface SectionConfig {
  /** What one entry is called, for buttons and messages. */
  noun: string;
  about: string;
  fields: FieldConfig[];
  bookable: boolean;
  tags?: boolean;
  /** A category: an icon or picture, and what it opens. */
  category?: boolean;
  /** The app shows no heading above this section. */
  noHeading?: boolean;
}

// Limits match itemBody in supabase/functions/admin-api/content.ts.
const SECTIONS: Record<string, SectionConfig> = {
  category: {
    noun: 'category', about: 'The row of icons at the top of Home. Manage what they open under Destinations and Hotels.', bookable: false, category: true, noHeading: true, fields: [],
  },
  hero_banner: {
    noun: 'banner', about: 'The large sliding banners at the top of Home.', bookable: true, noHeading: true,
    fields: [
      { name: 'badge_text', label: 'Tag', max: 30, placeholder: 'NATURE & HILL RESORT' },
      { name: 'subtitle', label: 'Subtitle', max: 100 },
      { name: 'slogan', label: 'Slogan', max: 50, lines: true, hint: 'Up to two lines, on the right of the banner.' },
      { name: 'distance_label', label: 'Distance', max: 15, placeholder: '6.2 km' },
      rating, duration, caption,
    ],
  },
  featured_experience: {
    noun: 'experience', about: 'Two cards side by side. With more than two, travellers swipe sideways.', bookable: true,
    fields: [{ name: 'subtitle', label: 'Subtitle', max: 100, placeholder: '3 Days • Beach • Food' }, caption, duration, rating],
  },
  destination: {
    noun: 'trending card', about: 'Small cards, four in a row. With more than four, travellers swipe sideways.', bookable: true,
    fields: [{ name: 'subtitle', label: 'Type of place', max: 100, placeholder: 'Beach & Water Sports' }, caption, duration, rating],
  },
  recommendation: {
    noun: 'recommendation', about: 'Wide cards, one below the other.', bookable: true, tags: true,
    fields: [{ name: 'subtitle', label: 'Short description', max: 100 }, caption, duration, rating],
  },
  plan_trip_banner: {
    noun: 'trip banner', about: 'The app shows only the first one that is live, so put a seasonal banner above the usual one.', bookable: false,
    fields: [{ name: 'badge_text', label: 'Tag', max: 30 }, { name: 'subtitle', label: 'Subtitle', max: 100 }],
  },
};

const LINKS = [
  { value: 'explore', label: 'Explore map: all places' },
  { value: 'hotels', label: 'Explore map: hotels' },
  { value: 'plan_trip', label: 'Plan a Trip' },
  { value: 'my_plans', label: 'My Plans: booked trips' },
  { value: 'coming_soon', label: 'A "coming soon" message' },
];
const linkLabel = (link: string | null, tags: PlaceTag[]) =>
  LINKS.find(({ value }) => value === link)?.label
  ?? (link?.startsWith('tag:') ? `Explore map: ${tags.find((tag) => `tag:${tag.id}` === link)?.name ?? 'all places (its tag was deleted)'}` : '');

const oneLine = (title: string) => title.replace(/\n/g, ' ');

function ItemForm({ placement, item, tags, onClose, onSaved }: { placement: string; item: ContentItem | null; tags: PlaceTag[]; onClose: () => void; onSaved: () => void }) {
  const config = SECTIONS[placement];
  const [form, setForm] = useState({
    title: item?.title ?? '',
    subtitle: item?.subtitle ?? '',
    badge_text: item?.badge_text ?? '',
    caption: item?.caption ?? '',
    slogan: item?.slogan ?? '',
    distance_label: item?.distance_label ?? '',
    rating_label: item?.rating_label ?? '',
    duration_label: item?.duration_label ?? '',
    adult_price: item?.adult_price?.toString() ?? '',
    child_price: item?.child_price?.toString() ?? '',
    tags: item?.tags.join(', ') ?? '',
    icon: item?.icon ?? '',
    color: item?.color ?? '#FF5E36',
    link: item?.link ?? '',
    starts_at: toLocalInput(item?.starts_at ?? null),
    ends_at: toLocalInput(item?.ends_at ?? null),
  });
  const [active, setActive] = useState(item?.is_active ?? true);
  const [image, setImage] = useState<{ url: string; path?: string; file?: File } | null>(item?.storage_path ? { url: item.image_url, path: item.storage_path } : null);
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

  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError('Images can be up to 5 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    previews.current.push(url);
    setImageError('');
    setImage({ file, url });
  };

  const save = () => void submit(async () => {
    let path = image?.path;
    if (image?.file) {
      const uploaded = await api.uploadContentImage(image.file);
      path = uploaded.path;
      // Remembered, so trying again after an error does not upload it twice.
      setImage(uploaded);
    }
    const text = (value: string) => value.trim() || null;
    const price = (value: string) => (config.bookable && value.trim() ? Number(value) : null);
    const body = {
      title: form.title,
      ...Object.fromEntries(config.fields.map(({ name }) => [name, text(form[name])])),
      adult_price: price(form.adult_price),
      child_price: price(form.child_price),
      tags: config.tags ? splitTags(form.tags) : [],
      ...(config.category ? { icon: form.icon, color: form.color, link: form.link } : {}),
      storage_path: path ?? null,
      is_active: active,
      starts_at: fromLocalInput(form.starts_at),
      ends_at: fromLocalInput(form.ends_at),
    };
    if (item) await api.patch(`/content/${item.id}`, body);
    else await api.post('/content', { placement, ...body });
    onSaved();
  });

  return (
    <FormModal title={`${item ? 'Edit' : 'Add'} ${config.noun}`} submitLabel={item ? 'Save changes' : `Add ${config.noun}`} saving={saving} error={error} disabled={!form.title.trim() || (config.category ? !form.icon || !form.link : !image)} onSubmit={save} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={config.category ? 'Your own picture' : 'Image'} group required={!config.category} wide error={imageError || fields.storage_path} hint={config.category ? 'Optional. A square picture that is shown instead of the icon.' : 'JPG, PNG or WebP, up to 5 MB. A wide photo works best.'}>
          <label className={`flex ${config.category ? 'h-24' : 'h-40'} cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-[#e3cfbb] text-sm font-semibold text-[#8a7d72] focus-within:border-[#f28a32] hover:border-[#f39a4c]`}>
            {image ? <img src={image.url} alt="Chosen" title="Click to choose another image" className={config.category ? 'h-16 w-16 rounded-2xl object-cover' : 'h-full w-full object-cover'} /> : <><ImagePlus className="h-5 w-5 text-[#ef780d]" /> Choose an image</>}
            <input type="file" aria-label={image ? 'Change image' : 'Choose an image'} accept="image/jpeg,image/png,image/webp" disabled={saving} className="sr-only" onChange={chooseImage} />
          </label>
          {image && <p className="mt-1 text-xs text-[#94887e]">Click the image to change it.{config.category && <> <button type="button" disabled={saving} onClick={() => setImage(null)} className="font-bold text-[#dc6509] underline">Use the icon instead</button></>}</p>}
        </FormField>
        <FormField label="Title" required wide error={fields.title} hint={placement === 'hero_banner' ? 'Up to two lines. Press Enter to choose where it breaks.' : undefined}>
          {placement === 'hero_banner' ? <textarea {...bind('title')} rows={2} maxLength={60} /> : <input {...bind('title')} maxLength={config.category ? 14 : 60} />}
        </FormField>
        {config.category && <>
          <FormField label="Icon" group required wide error={fields.icon}>
            <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
              {Object.entries(CATEGORY_ICONS).map(([name, { label, icon: Icon }]) => (
                <button key={name} type="button" title={label} aria-label={label} aria-pressed={form.icon === name} onClick={() => setForm({ ...form, icon: name })} className={`flex h-11 items-center justify-center rounded-xl border transition ${form.icon === name ? 'border-[#f47712] bg-[#fff0dd]' : 'border-[#e7ded6] hover:border-[#f39a4c]'}`}><Icon className="h-5 w-5" style={{ color: form.color }} /></button>
              ))}
            </div>
          </FormField>
          <FormField label="Icon colour" error={fields.color}><input type="color" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} className="h-11 w-full cursor-pointer rounded-xl border border-[#e7ded6] bg-[#fdfbf9] p-1.5" /></FormField>
          <FormField label="Opens" required error={fields.link}>
            <select {...bind('link')}>
              <option value="">Choose what it opens</option>
              {LINKS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              {tags.map((tag) => <option key={tag.id} value={`tag:${tag.id}`}>Explore map: {tag.name}</option>)}
            </select>
          </FormField>
        </>}
        {config.fields.map((field) => (
          <FormField key={field.name} label={field.label} hint={field.hint} error={fields[field.name]}>
            {field.lines ? <textarea {...bind(field.name)} rows={2} maxLength={field.max} /> : <input {...bind(field.name)} maxLength={field.max} placeholder={field.placeholder} />}
          </FormField>
        ))}
        {config.tags && <FormField label="Tags" wide error={fields.tags} hint="Separate with commas. Up to 6."><input {...bind('tags')} placeholder="Beaches, Hills, Culture" /></FormField>}
        {config.bookable && <>
          <FormField label="Adult price (₹)" error={fields.adult_price} hint="Leave empty if it can't be booked. It then opens the Explore map."><input {...bind('adult_price')} type="number" min={0} step={1} /></FormField>
          <FormField label="Child price (₹)" error={fields.child_price} hint="If empty, children pay the adult price."><input {...bind('child_price')} type="number" min={0} step={1} /></FormField>
        </>}
        <FormField label="Show from" error={fields.starts_at} hint="Leave empty to show it now."><input {...bind('starts_at')} type="datetime-local" /></FormField>
        <FormField label="Show until" error={fields.ends_at} hint="Leave empty for no end."><input {...bind('ends_at')} type="datetime-local" /></FormField>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#5e554e] sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={active} onChange={(event) => setActive(event.target.checked)} /> Show in the app</label>
      </div>
    </FormModal>
  );
}

function HeadingForm({ section, onClose, onSaved }: { section: ContentSection; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(section.title);
  const { saving, error, fields, submit } = useSubmit();
  const save = () => void submit(async () => {
    await api.patch('/content/sections', { key: section.key, title });
    onSaved();
  });
  return (
    <FormModal title="Edit heading" submitLabel="Save heading" saving={saving} error={error} disabled={!title.trim()} onSubmit={save} onClose={onClose}>
      <FormField label="Heading in the app" required error={fields.title}><input className={inputClass} value={title} maxLength={40} onChange={(event) => setTitle(event.target.value)} /></FormField>
    </FormModal>
  );
}

function ItemThumb({ item }: { item: ContentItem }) {
  if (item.image_url) return <img src={item.image_url} alt="" className="h-12 w-20 shrink-0 rounded-lg bg-[#fff0dd] object-cover" />;
  const Icon = categoryIcon(item.icon);
  return <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#eedcca] bg-[#fff7ef]"><Icon className="h-5 w-5" style={{ color: item.color ?? undefined }} /></div>;
}

export default function AppContentSection() {
  const { data, loading, error, reload } = useAsync('content', () => api.get<AppContent>('/content'));
  const { data: tagData } = useAsync('place-tags', () => api.get<PlaceTag[]>('/place-tags'));
  const tags = tagData ?? [];
  const [form, setForm] = useState<{ placement: string; item: ContentItem | null } | null>(null);
  const [heading, setHeading] = useState<ContentSection | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const done = (message: string) => {
    void reload();
    toast(message);
  };
  const change = async (run: () => Promise<unknown>, message: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await run();
      await reload();
      toast(message);
    } catch (caught) {
      toast(`Not saved: ${errorMessage(caught)}`);
    } finally {
      setBusy(false);
    }
  };
  const move = (items: ContentItem[], index: number, step: 1 | -1) => {
    const ids = items.map((item) => item.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    void change(() => api.post('/content/order', { placement: items[index].placement, ids }), 'Order updated');
  };
  const confirmDelete = (item: ContentItem) => setAction({
    title: `Delete ${SECTIONS[item.placement].noun}`,
    message: `Permanently delete "${oneLine(item.title)}"? This cannot be undone. To take it out of the app for now, hide it instead.`,
    confirmLabel: 'Delete permanently',
    danger: true,
    run: async () => {
      await api.remove(`/content/${item.id}`);
      done('Deleted');
    },
  });

  const sections = (data?.sections ?? []).filter((section) => section.screen === 'home' && SECTIONS[section.key]);
  const itemsIn = (key: string) => (data?.items ?? []).filter((item) => item.placement === key);
  const live = Object.fromEntries(sections.map((section) => [section.key, section.is_visible ? itemsIn(section.key).filter((item) => publishStatus(item) === 'Live') : []]));

  return (
    <>
      <SectionHeader title="App Content" {...sectionIntro['App Content']} loading={loading} onRefresh={() => void reload()} />
      {error && <div className="mb-5"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {!data ? loading && <Loading /> : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <h2 className="font-display text-xl font-bold text-[#211a15]">Home screen</h2>
            {sections.map((section) => {
              const config = SECTIONS[section.key];
              const items = itemsIn(section.key);
              return (
                <section key={section.key} className={`${cardClass} p-5`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><h3 className="font-display text-base font-bold text-[#2a221b]">{section.title}</h3>{!section.is_visible && <Badge value="Hidden" />}</div>
                      <p className="mt-0.5 text-xs text-[#8b7f76]">{config.about}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      {!config.noHeading && <IconButton label="Edit heading" icon={Pencil} onClick={() => setHeading(section)} />}
                      <IconButton label={section.is_visible ? 'Hide this section' : 'Show this section'} icon={section.is_visible ? EyeOff : Eye} onClick={() => void change(() => api.patch('/content/sections', { key: section.key, is_visible: !section.is_visible }), section.is_visible ? 'Section hidden' : 'Section is showing again')} />
                      <button type="button" onClick={() => setForm({ placement: section.key, item: null })} className="ml-1 flex items-center gap-1.5 rounded-xl bg-[#fff0dd] px-3 py-2 text-xs font-bold text-[#dc6509] transition hover:bg-[#ffe4c4]"><Plus className="h-3.5 w-3.5" /> Add {config.noun}</button>
                    </div>
                  </div>
                  <ul className="mt-3 divide-y divide-[#f3ece6]">
                    {items.length === 0 && <li className="py-4 text-sm text-[#8b7f76]">Nothing here yet, so the app leaves this section out.</li>}
                    {items.map((item, index) => {
                      const status = publishStatus(item);
                      return (
                        <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                          <ItemThumb item={item} />
                          <div className="min-w-[140px] flex-1">
                            <button type="button" onClick={() => setForm({ placement: section.key, item })} className="block max-w-full truncate text-left text-sm font-bold text-[#2a221b] hover:text-[#dc6509]">{oneLine(item.title)}</button>
                            <p className="truncate text-xs text-[#8b7f76]">{[config.category && `Opens ${linkLabel(item.link, tags)}`, scheduleText(item) || item.subtitle].filter(Boolean).join(' · ')}</p>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <Badge value={status} tone={STATUS_TONE[status]} />
                            {index > 0 && <IconButton label="Move up" icon={ArrowUp} onClick={() => move(items, index, -1)} />}
                            {index < items.length - 1 && <IconButton label="Move down" icon={ArrowDown} onClick={() => move(items, index, 1)} />}
                            <IconButton label={item.is_active ? 'Hide from the app' : 'Show in the app'} icon={item.is_active ? EyeOff : Eye} onClick={() => void change(() => api.patch(`/content/${item.id}`, { is_active: !item.is_active }), item.is_active ? 'Hidden from the app' : 'Switched on')} />
                            <IconButton label="Edit" icon={Pencil} onClick={() => setForm({ placement: section.key, item })} />
                            <IconButton label="Delete" icon={Trash2} danger onClick={() => confirmDelete(item)} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
          <HomePreview sections={sections} live={live} onEdit={(item) => setForm({ placement: item.placement, item })} />
        </div>
      )}
      {form && <ItemForm placement={form.placement} item={form.item} tags={tags} onClose={() => setForm(null)} onSaved={() => { setForm(null); done(form.item ? 'Changes saved' : 'Added'); }} />}
      {heading && <HeadingForm section={heading} onClose={() => setHeading(null)} onSaved={() => { setHeading(null); done('Heading saved'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
