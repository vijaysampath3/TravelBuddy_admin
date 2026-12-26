import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage, type PlaceTag } from '@/lib/adminApi';
import { useSubmit, useToast } from '@/lib/hooks';
import { ActionModal, type ActionRequest, Badge, cardClass, FormField, FormModal, IconButton, inputClass } from '@/components/ui';

function TagForm({ tag, onClose, onSaved }: { tag: PlaceTag | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(tag?.name ?? '');
  const { saving, error, fields, submit } = useSubmit();
  const save = () => void submit(async () => {
    if (tag) await api.patch(`/place-tags/${tag.id}`, { name });
    else await api.post('/place-tags', { name });
    onSaved();
  });
  return (
    <FormModal title={tag ? 'Rename category' : 'Add category'} submitLabel={tag ? 'Save name' : 'Add category'} saving={saving} error={error} disabled={!name.trim()} onSubmit={save} onClose={onClose}>
      <FormField label="Category name" required error={fields.name} hint={tag ? 'Every destination in this category gets the new name.' : undefined}><input className={inputClass} value={name} maxLength={24} placeholder="Waterfalls" onChange={(event) => setName(event.target.value)} /></FormField>
    </FormModal>
  );
}

/** The filter buttons above the app's Explore map. */
export function TagManager({ tags, onChanged }: { tags: PlaceTag[]; onChanged: () => Promise<unknown> }) {
  const [form, setForm] = useState<{ tag: PlaceTag | null } | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const change = async (run: () => Promise<unknown>, message: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await run();
      await onChanged();
      toast(message);
    } catch (caught) {
      toast(`Not saved: ${errorMessage(caught)}`);
    } finally {
      setBusy(false);
    }
  };
  const move = (index: number, step: 1 | -1) => {
    const ids = tags.map((tag) => tag.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    void change(() => api.post('/place-tags/order', { ids }), 'Order updated');
  };
  const confirmDelete = (tag: PlaceTag) => setAction({
    title: 'Delete category',
    message: `Delete the category "${tag.name}"? Categories that destinations still use cannot be deleted.`,
    confirmLabel: 'Delete category',
    danger: true,
    run: async () => {
      await api.remove(`/place-tags/${tag.id}`);
      void onChanged();
      toast('Category deleted');
    },
  });

  return (
    <section className={`mt-5 p-5 sm:p-6 ${cardClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-display text-base font-bold text-[#2a221b]">Categories</h2><p className="mt-0.5 max-w-xl text-xs leading-5 text-[#8b7f76]">The filter buttons above the Explore map. The app shows a category once an active destination uses it. Hiding a category also hides its destinations in the app.</p></div>
        <button type="button" onClick={() => setForm({ tag: null })} className="flex items-center gap-1.5 rounded-xl bg-[#fff0dd] px-3 py-2 text-xs font-bold text-[#dc6509] transition hover:bg-[#ffe4c4]"><Plus className="h-3.5 w-3.5" /> Add category</button>
      </div>
      <ul className="mt-3 divide-y divide-[#f3ece6]">
        {tags.map((tag, index) => (
          <li key={tag.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-[120px] flex-1 text-sm font-bold text-[#2a221b]">{tag.name} <span className="ml-1 text-xs font-medium text-[#8b7f76]">{tag.places} {tag.places === 1 ? 'destination' : 'destinations'}</span></span>
            <div className="flex items-center gap-0.5">
              {!tag.is_active && <Badge value="Hidden" />}
              {index > 0 && <IconButton label="Move up" icon={ArrowUp} onClick={() => move(index, -1)} />}
              {index < tags.length - 1 && <IconButton label="Move down" icon={ArrowDown} onClick={() => move(index, 1)} />}
              <IconButton label={tag.is_active ? 'Hide from the app' : 'Show in the app'} icon={tag.is_active ? EyeOff : Eye} onClick={() => void change(() => api.patch(`/place-tags/${tag.id}`, { is_active: !tag.is_active }), tag.is_active ? 'Category hidden' : 'Category is showing again')} />
              <IconButton label="Rename category" icon={Pencil} onClick={() => setForm({ tag })} />
              <IconButton label="Delete category" icon={Trash2} danger onClick={() => confirmDelete(tag)} />
            </div>
          </li>
        ))}
      </ul>
      {form && <TagForm tag={form.tag} onClose={() => setForm(null)} onSaved={() => { setForm(null); void onChanged(); toast(form.tag ? 'Category renamed' : 'Category added'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </section>
  );
}
