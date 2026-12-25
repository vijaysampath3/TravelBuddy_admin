import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2, Video, X } from 'lucide-react';
import { api, errorMessage, type Reel, type ReelFact } from '@/lib/adminApi';
import { FACT_ICONS } from '@/lib/factIcons';
import { useAsync, useSubmit, useToast } from '@/lib/hooks';
import { sectionIntro } from '@/lib/sections';
import { MAX_VIDEO_BYTES, readVideo } from '@/lib/video';
import { ActionModal, type ActionRequest, Badge, cardClass, ErrorNote, FormField, FormModal, IconButton, inputClass, Loading, SectionHeader } from '@/components/ui';
import { fromLocalInput, publishStatus, scheduleText, splitTags, STATUS_TONE, toLocalInput } from './shared';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FACTS = 6;

/** A saved file has a path; a newly chosen one has the file, and gets its path when it is uploaded. */
interface Media {
  url: string;
  path?: string;
  file?: File;
}

const splitLines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);

function ReelForm({ reel, onClose, onSaved }: { reel: Reel | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    title: reel?.title ?? '',
    location: reel?.location ?? '',
    description: reel?.description ?? '',
    tags: reel?.tags.join(', ') ?? '',
    highlights: reel?.highlights.join('\n') ?? '',
    tips: reel?.tips.join('\n') ?? '',
    starts_at: toLocalInput(reel?.starts_at ?? null),
    ends_at: toLocalInput(reel?.ends_at ?? null),
  });
  const [facts, setFacts] = useState<ReelFact[]>(reel?.facts ?? []);
  const [active, setActive] = useState(reel?.is_active ?? true);
  const [cover, setCover] = useState<Media | null>(reel ? { url: reel.image_url, path: reel.image_path } : null);
  const [video, setVideo] = useState<Media | null>(reel?.video_url && reel.video_path ? { url: reel.video_url, path: reel.video_path } : null);
  const [mediaError, setMediaError] = useState({ cover: '', video: '' });
  const [reading, setReading] = useState(false);
  const { saving, error, fields, submit } = useSubmit();
  const busy = saving || reading;

  const urls = useRef<string[]>([]);
  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  const preview = (file: File) => {
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    return url;
  };

  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });
  const takeFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    return file;
  };
  const chooseCover = (event: ChangeEvent<HTMLInputElement>) => {
    const file = takeFile(event);
    if (!file) return;
    const tooBig = file.size > MAX_IMAGE_BYTES;
    setMediaError({ ...mediaError, cover: tooBig ? 'Images can be up to 5 MB.' : '' });
    if (!tooBig) setCover({ file, url: preview(file) });
  };
  const chooseVideo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = takeFile(event);
    if (!file) return;
    if (file.type !== 'video/mp4') {
      setMediaError({ ...mediaError, video: 'Use an MP4 video. iPhone MOV videos need to be converted first.' });
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setMediaError({ ...mediaError, video: `This video is ${Math.round(file.size / 1024 / 1024)} MB. Videos can be up to 30 MB.` });
      return;
    }
    setReading(true);
    setMediaError({ cover: '', video: '' });
    try {
      const url = preview(file);
      const { cover: frame } = await readVideo(url);
      setVideo({ file, url });
      // Shown until the video starts, so it should come from the same video.
      setCover({ file: frame, url: preview(frame) });
    } catch (caught) {
      setMediaError({ cover: '', video: errorMessage(caught) });
    } finally {
      setReading(false);
    }
  };
  const setFact = (index: number, change: Partial<ReelFact>) => setFacts(facts.map((fact, other) => (other === index ? { ...fact, ...change } : fact)));

  const save = () => void submit(async () => {
    // Each file is remembered once uploaded, so trying again does not upload it twice.
    let imagePath = cover?.path;
    if (cover?.file) {
      imagePath = (await api.uploadReelImage(cover.file)).path;
      setCover({ url: cover.url, path: imagePath });
    }
    let videoPath = video?.path ?? null;
    if (video?.file) {
      videoPath = await api.uploadReelVideo(video.file);
      setVideo({ url: video.url, path: videoPath });
    }
    const body = {
      title: form.title,
      location: form.location,
      description: form.description,
      image_path: imagePath,
      video_path: videoPath,
      tags: splitTags(form.tags),
      facts: facts.filter((fact) => fact.label.trim() || fact.value.trim()),
      highlights: splitLines(form.highlights),
      tips: splitLines(form.tips),
      is_active: active,
      starts_at: fromLocalInput(form.starts_at),
      ends_at: fromLocalInput(form.ends_at),
    };
    if (reel) await api.patch(`/reels/${reel.id}`, body);
    else await api.post('/reels', body);
    onSaved();
  });

  // Checked before uploading so an incomplete form never leaves stray files behind.
  const halfFact = facts.some((fact) => !fact.label.trim() !== !fact.value.trim());
  const missing = !cover || [form.title, form.location, form.description].some((value) => !value.trim());
  const pickerClass = 'flex aspect-[9/16] w-full cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-dashed border-[#e3cfbb] p-2 text-center text-xs font-semibold text-[#8a7d72] focus-within:border-[#f28a32] hover:border-[#f39a4c]';

  return (
    <FormModal title={reel ? 'Edit reel' : 'Add reel'} submitLabel={reel ? 'Save changes' : 'Add reel'} saving={saving} error={error} disabled={missing || halfFact || reading} onSubmit={save} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Video" group error={mediaError.video || fields.video_path} hint="MP4, up to 30 MB. Short upright videos work best.">
          <div className="mx-auto max-w-[190px]">
            {video
              ? <video key={video.url} src={video.url} poster={cover?.url} controls playsInline preload="metadata" className="aspect-[9/16] w-full rounded-2xl bg-black object-cover" />
              : <label className={pickerClass}><Video className="h-6 w-6 text-[#ef780d]" /> {reading ? 'Checking the video...' : 'Choose a video'}<input type="file" accept="video/mp4,.mp4" disabled={busy} className="sr-only" onChange={(event) => void chooseVideo(event)} /></label>}
            {video && <div className="mt-2 flex justify-center gap-4 text-xs font-bold text-[#dc6509]">
              <label className="cursor-pointer underline">{reading ? 'Checking...' : 'Change'}<input type="file" aria-label="Change video" accept="video/mp4,.mp4" disabled={busy} className="sr-only" onChange={(event) => void chooseVideo(event)} /></label>
              <button type="button" disabled={busy} onClick={() => setVideo(null)} className="underline">Remove</button>
            </div>}
          </div>
        </FormField>
        <FormField label="Cover image" group required error={mediaError.cover || fields.image_path} hint="Taken from the video by itself. You can choose another. Without a video, the reel is this picture.">
          <div className="mx-auto max-w-[190px]">
            <label className={cover ? 'block cursor-pointer' : pickerClass}>
              {cover ? <img src={cover.url} alt="Cover" title="Click to choose another image" className="aspect-[9/16] w-full rounded-2xl object-cover" /> : <><ImagePlus className="h-6 w-6 text-[#ef780d]" /> Choose an image</>}
              {cover && <span className="mt-2 block text-center text-xs font-bold text-[#dc6509] underline">Change</span>}
              <input type="file" aria-label="Choose cover image" accept="image/jpeg,image/png,image/webp" disabled={busy} className="sr-only" onChange={chooseCover} />
            </label>
          </div>
        </FormField>
        <FormField label="Title" required error={fields.title} hint="If a travel guide in Destinations has the same name, the map opens this reel's details."><input {...bind('title')} maxLength={60} /></FormField>
        <FormField label="Location" required error={fields.location}><input {...bind('location')} maxLength={100} placeholder="Beach Road, Visakhapatnam" /></FormField>
        <FormField label="Description" required wide error={fields.description}><textarea {...bind('description')} rows={3} maxLength={600} /></FormField>
        <FormField label="Tags" wide error={fields.tags} hint="Separate with commas. Up to 8."><input {...bind('tags')} placeholder="Sea View, Sunrise, Photography" /></FormField>
        <FormField label="Quick facts" group wide error={halfFact ? 'Fill in both boxes of each fact.' : fields.facts} hint={`Up to ${MAX_FACTS}. Shown when a traveller taps "Explore this place".`}>
          <div className="space-y-2">
            {facts.map((fact, index) => (
              <div key={index} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <select aria-label="Icon" className={`${inputClass} sm:!w-40`} value={fact.icon} onChange={(event) => setFact(index, { icon: event.target.value })}>{Object.entries(FACT_ICONS).map(([name, label]) => <option key={name} value={name}>{label}</option>)}</select>
                <input aria-label="Fact name" className={`${inputClass} sm:!w-36`} value={fact.label} maxLength={30} placeholder="Entry" onChange={(event) => setFact(index, { label: event.target.value })} />
                <input aria-label="Fact" className={inputClass} value={fact.value} maxLength={60} placeholder="About ₹20" onChange={(event) => setFact(index, { value: event.target.value })} />
                <IconButton label="Remove fact" icon={X} danger onClick={() => setFacts(facts.filter((_, other) => other !== index))} />
              </div>
            ))}
            {facts.length < MAX_FACTS && <button type="button" onClick={() => setFacts([...facts, { icon: 'info', label: '', value: '' }])} className="flex items-center gap-1.5 rounded-xl bg-[#fff0dd] px-3 py-2 text-xs font-bold text-[#dc6509] hover:bg-[#ffe4c4]"><Plus className="h-3.5 w-3.5" /> Add fact</button>}
          </div>
        </FormField>
        <FormField label="Highlights" wide error={fields.highlights} hint="One per line. Up to 10."><textarea {...bind('highlights')} rows={3} /></FormField>
        <FormField label="Good to know" wide error={fields.tips} hint="One tip per line. Up to 10."><textarea {...bind('tips')} rows={3} /></FormField>
        <FormField label="Show from" error={fields.starts_at} hint="Leave empty to show it now."><input {...bind('starts_at')} type="datetime-local" /></FormField>
        <FormField label="Show until" error={fields.ends_at} hint="Leave empty for no end."><input {...bind('ends_at')} type="datetime-local" /></FormField>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#5e554e] sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[#f47712]" checked={active} onChange={(event) => setActive(event.target.checked)} /> Show in the app</label>
      </div>
    </FormModal>
  );
}

export default function ReelsSection() {
  const { data: reels, loading, error, reload } = useAsync('reels', () => api.get<Reel[]>('/reels'));
  const [form, setForm] = useState<{ reel: Reel | null } | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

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
  const move = (rows: Reel[], index: number, step: 1 | -1) => {
    const ids = rows.map((row) => row.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    void change(() => api.post('/reels/order', { ids }), 'Order updated');
  };
  const confirmDelete = (reel: Reel) => setAction({
    title: 'Delete reel',
    message: `Permanently delete "${reel.title}" and its video? This cannot be undone. To take it out of the app for now, hide it instead.`,
    confirmLabel: 'Delete permanently',
    danger: true,
    run: async () => {
      await api.remove(`/reels/${reel.id}`);
      void reload();
      toast('Reel deleted');
    },
  });

  return (
    <>
      <SectionHeader title="Reels" {...sectionIntro.Reels} loading={loading} onRefresh={() => void reload()} onAdd={() => setForm({ reel: null })} addLabel="Add reel" />
      {error && <div className="mb-5"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {!reels ? loading && <Loading /> : (
        <section className={`${cardClass} p-5 sm:p-6`}>
          <p className="text-xs text-[#8b7f76]">Travellers see the reels in this order. The first one plays when the app opens.</p>
          <ul className="mt-3 divide-y divide-[#f3ece6]">
            {reels.length === 0 && <li className="py-10 text-center text-sm text-[#8b7f76]">No reels yet. Add the first one with Add reel.</li>}
            {reels.map((reel, index) => {
              const status = publishStatus(reel);
              return (
                <li key={reel.id} className="flex flex-wrap items-center gap-4 py-3.5">
                  <button type="button" aria-label={`Edit ${reel.title}`} onClick={() => setForm({ reel })} className="relative h-24 w-[54px] shrink-0 overflow-hidden rounded-xl bg-[#2a211c]"><img src={reel.image_url} alt="" className="h-full w-full object-cover" />{reel.video_path && <Video className="absolute bottom-1 right-1 h-4 w-4 text-white drop-shadow" />}</button>
                  <div className="min-w-[160px] flex-1">
                    <button type="button" onClick={() => setForm({ reel })} className="block max-w-full truncate text-left text-sm font-bold text-[#2a221b] hover:text-[#dc6509]">{reel.title}</button>
                    <p className="mt-0.5 truncate text-xs text-[#8b7f76]">{reel.location}</p>
                    <p className="mt-0.5 truncate text-xs text-[#8b7f76]">{[reel.video_path ? 'Video' : 'Picture only', scheduleText(reel) || reel.tags.join(', ')].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Badge value={status} tone={STATUS_TONE[status]} />
                    {index > 0 && <IconButton label="Move up" icon={ArrowUp} onClick={() => move(reels, index, -1)} />}
                    {index < reels.length - 1 && <IconButton label="Move down" icon={ArrowDown} onClick={() => move(reels, index, 1)} />}
                    <IconButton label={reel.is_active ? 'Hide from the app' : 'Show in the app'} icon={reel.is_active ? EyeOff : Eye} onClick={() => void change(() => api.patch(`/reels/${reel.id}`, { is_active: !reel.is_active }), reel.is_active ? 'Hidden from the app' : 'Switched on')} />
                    <IconButton label="Edit reel" icon={Pencil} onClick={() => setForm({ reel })} />
                    <IconButton label="Delete reel" icon={Trash2} danger onClick={() => confirmDelete(reel)} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {form && <ReelForm reel={form.reel} onClose={() => setForm(null)} onSaved={() => { setForm(null); void reload(); toast(form.reel ? 'Reel updated' : 'Reel added'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
