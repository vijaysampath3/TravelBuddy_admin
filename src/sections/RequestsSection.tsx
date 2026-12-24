import { useState } from 'react';
import { Check, CircleCheckBig, CircleSlash, UserRound, X } from 'lucide-react';
import { api, type BuddyRequest, type Destination, type LocalBuddy, type Page, type RequestDetails, type RequestStatus, type Traveller } from '@/lib/adminApi';
import { formatDateTime, formatShortDate } from '@/lib/adminData';
import { useAsync, useDebounced, useSubmit, useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { ActionModal, type ActionRequest, Avatar, Badge, DetailCard, DetailRow, Drawer, ErrorNote, FormField, FormModal, IconButton, inputClass, Loading } from '@/components/ui';
import type { SectionProps } from './shared';

const travelDates = (request: BuddyRequest) => `${formatShortDate(request.start_date)} – ${formatShortDate(request.end_date)}`;

function RequestDrawer({ request: initial, onClose }: { request: BuddyRequest; onClose: () => void }) {
  const { data, loading, error } = useAsync(initial.id, () => api.get<RequestDetails>(`/requests/${initial.id}`));
  const request = data?.request ?? initial;
  return (
    <Drawer eyebrow="Buddy request" title={request.request_code} subtitle={`${request.destination_name}, ${request.destination_city}`} onClose={onClose}>
      {error && <ErrorNote message={error} />}
      <DetailCard title="Trip">
        <DetailRow label="Status" value={<Badge value={request.status} />} />
        <DetailRow label="Destination" value={`${request.destination_name}, ${request.destination_city}, ${request.destination_state}`} />
        <DetailRow label="Travel dates" value={travelDates(request)} />
        <DetailRow label="Group size" value={String(request.group_size)} />
        <DetailRow label="Message" value={request.message} />
        <DetailRow label="Requested" value={formatDateTime(request.created_at)} />
      </DetailCard>
      <DetailCard title="Traveller">
        <DetailRow label="Name" value={request.traveller_name} />
        <DetailRow label="Email" value={request.traveller_email} />
        <DetailRow label="Phone" value={request.traveller_phone} />
      </DetailCard>
      <DetailCard title="Local buddy">
        <DetailRow label="Name" value={request.buddy_name} />
        <DetailRow label="Email" value={request.buddy_email} />
        <DetailRow label="Phone" value={request.buddy_phone} />
      </DetailCard>
      <DetailCard title="History">
        {loading && !data ? <Loading /> : data?.history.map((entry) => (
          <div key={entry.id} className="border-t border-[#f3ece6] py-3 first:border-t-0">
            <div className="flex items-center justify-between gap-3"><Badge value={entry.to_status} /><span className="text-xs text-[#8a7d72]">{formatDateTime(entry.created_at)}</span></div>
            {entry.note && <p className="mt-2 text-xs leading-5 text-[#5e554e]">{entry.note}</p>}
          </div>
        ))}
      </DetailCard>
    </Drawer>
  );
}

interface Choice {
  id: string;
  label: string;
  detail: string;
}

function Picker<T>({ path, params, toChoice, value, onChange, placeholder, emptyText }: { path: string; params: Record<string, string>; toChoice: (row: T) => Choice; value: Choice | null; onChange: (choice: Choice | null) => void; placeholder: string; emptyText: string }) {
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const { data, error } = useAsync(`${path}:${term}`, () => api.get<Page<T>>(path, { ...params, search: term, pageSize: 5 }));
  if (value) {
    return <span className="flex items-center justify-between gap-2 rounded-xl border border-[#f2a15f] bg-[#fff7ee] px-3.5 py-2"><span className="min-w-0"><span className="block truncate text-sm font-bold text-[#40372f]">{value.label}</span><span className="block truncate text-xs text-[#8f8278]">{value.detail}</span></span><button type="button" aria-label="Choose another" onClick={() => onChange(null)} className="rounded-lg p-1.5 text-[#81756c] hover:text-[#dc6509]"><X className="h-4 w-4" /></button></span>;
  }
  return (
    <span className="block">
      <input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={placeholder} />
      <span className="mt-1.5 block overflow-hidden rounded-xl border border-[#f1e8e0]">
        {error ? <span className="block px-3.5 py-2 text-xs text-[#b43e32]">{error}</span> : !data ? <span className="block px-3.5 py-2 text-xs text-[#8b7f76]">Loading...</span> : data.rows.length === 0 ? <span className="block px-3.5 py-2 text-xs text-[#8b7f76]">{term ? 'No matches.' : emptyText}</span> : data.rows.map((row) => {
          const choice = toChoice(row);
          return <button key={choice.id} type="button" onClick={() => onChange(choice)} className="block w-full border-t border-[#f3ece6] px-3.5 py-2 text-left first:border-t-0 hover:bg-[#fff9f2]"><span className="block truncate text-sm font-semibold text-[#40372f]">{choice.label}</span><span className="block truncate text-xs text-[#8f8278]">{choice.detail}</span></button>;
        })}
      </span>
    </span>
  );
}

function RequestForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [traveller, setTraveller] = useState<Choice | null>(null);
  const [buddy, setBuddy] = useState<Choice | null>(null);
  const [destination, setDestination] = useState<Choice | null>(null);
  const [form, setForm] = useState({ start_date: '', end_date: '', group_size: '1', message: '' });
  const { saving, error, fields, submit } = useSubmit();
  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });
  const save = () => void submit(async () => {
    await api.post('/requests', {
      ...form,
      group_size: form.group_size === '' ? null : Number(form.group_size),
      traveller_id: traveller?.id ?? '',
      buddy_id: buddy?.id ?? '',
      destination_id: destination?.id ?? '',
    });
    onSaved();
  });
  return (
    <FormModal title="Create buddy request" submitLabel="Create request" saving={saving} error={error} onSubmit={save} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField wide group label="Traveller" required error={fields.traveller_id}><Picker<Traveller> path="/travellers" params={{ status: 'active' }} value={traveller} onChange={setTraveller} placeholder="Search active travellers" emptyText="There are no active travellers yet." toChoice={(row) => ({ id: row.uid, label: row.full_name, detail: row.email ?? row.phone_number ?? '' })} /></FormField>
        <FormField wide group label="Local buddy" required error={fields.buddy_id}><Picker<LocalBuddy> path="/buddies" params={{ status: 'active', verification: 'verified' }} value={buddy} onChange={setBuddy} placeholder="Search verified buddies" emptyText="There are no verified, active buddies yet." toChoice={(row) => ({ id: row.id, label: row.full_name, detail: [row.city, row.languages.join(', ')].filter(Boolean).join(' · ') })} /></FormField>
        <FormField wide group label="Destination" required error={fields.destination_id}><Picker<Destination> path="/destinations" params={{ active: 'true' }} value={destination} onChange={setDestination} placeholder="Search active destinations" emptyText="There are no active destinations yet." toChoice={(row) => ({ id: row.id, label: row.name, detail: `${row.city}, ${row.state}` })} /></FormField>
        <FormField label="Start date" required error={fields.start_date}><input {...bind('start_date')} type="date" /></FormField>
        <FormField label="End date" required error={fields.end_date}><input {...bind('end_date')} type="date" min={form.start_date} /></FormField>
        <FormField label="Group size" required error={fields.group_size}><input {...bind('group_size')} type="number" min={1} max={50} /></FormField>
        <FormField label="Message" wide error={fields.message}><textarea {...bind('message')} rows={3} maxLength={1000} /></FormField>
      </div>
    </FormModal>
  );
}

const ACTIONS: Record<Exclude<RequestStatus, 'pending'>, { title: string; label: string; message: string; icon: typeof Check; reason: 'optional' | 'required' }> = {
  accepted: { title: 'Accept request', label: 'Accept', message: 'Accept this request on behalf of the buddy?', icon: Check, reason: 'optional' },
  rejected: { title: 'Reject request', label: 'Reject', message: 'Reject this request? This cannot be undone.', icon: X, reason: 'required' },
  cancelled: { title: 'Cancel request', label: 'Cancel request', message: 'Cancel this request? This cannot be undone.', icon: CircleSlash, reason: 'required' },
  completed: { title: 'Complete request', label: 'Mark completed', message: 'Mark this trip as completed? This cannot be undone.', icon: CircleCheckBig, reason: 'optional' },
};

// Mirrors the database rule, which has the final say.
const NEXT: Record<RequestStatus, (keyof typeof ACTIONS)[]> = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['completed', 'cancelled'],
  rejected: [],
  cancelled: [],
  completed: [],
};

export default function RequestsSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<BuddyRequest | null>(null);
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    onChanged();
    toast(message);
  };
  const changeStatus = (row: BuddyRequest, status: keyof typeof ACTIONS) => {
    const copy = ACTIONS[status];
    setAction({
      title: `${copy.title} ${row.request_code}`,
      message: copy.message,
      confirmLabel: copy.label,
      danger: status === 'rejected' || status === 'cancelled',
      reason: copy.reason,
      run: async (note) => {
        await api.post(`/requests/${row.id}/status`, { status, note });
        done(`Request ${status}`);
      },
    });
  };

  return (
    <>
      <ListSection<BuddyRequest>
        title="Buddy Requests" path="/requests" version={version} initialSearch={initialSearch} onRefresh={onChanged} onAdd={() => setCreating(true)}
        stats={[
          { value: stats?.requests, label: 'Total requests', note: 'All time' },
          { value: stats?.pendingRequests, label: 'Pending requests', note: 'Waiting for a response' },
          { value: stats?.acceptedRequests, label: 'Accepted requests', note: 'Upcoming or in progress' },
        ]}
        searchPlaceholder="Search by request ID, traveller, buddy or destination"
        filters={[{ name: 'status', label: 'All statuses', options: ['Pending', 'Accepted', 'Rejected', 'Cancelled', 'Completed'].map((label) => ({ value: label.toLowerCase(), label })) }]}
        emptyText="No buddy requests yet." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={null} icon={UserRound} />} title={`${row.request_code} · ${row.destination_name}`} onClick={() => setViewing(row)} lines={[`${row.traveller_name} with ${row.buddy_name}`, `${travelDates(row)} · Requested ${formatShortDate(row.created_at)}`]} />
            <RowSide>
              <Badge value={row.status} />
              {NEXT[row.status].map((status) => <IconButton key={status} label={ACTIONS[status].title} icon={ACTIONS[status].icon} danger={status === 'rejected' || status === 'cancelled'} onClick={() => changeStatus(row, status)} />)}
            </RowSide>
          </>
        )}
      />
      {viewing && <RequestDrawer request={viewing} onClose={() => setViewing(null)} />}
      {creating && <RequestForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); done('Request created'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
