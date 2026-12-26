import { useState } from 'react';
import { BadgeCheck, BadgeX, Ban, CirclePause, CirclePlay, Pencil, Trash2 } from 'lucide-react';
import { api, type AccountStatus, type BuddyDetails, type LocalBuddy } from '@/lib/adminApi';
import { formatDateTime, formatShortDate } from '@/lib/adminData';
import { useAsync, useSubmit, useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { ActionModal, type ActionRequest, Avatar, Badge, DetailCard, DetailRow, Drawer, ErrorNote, FormField, FormModal, IconButton, inputClass, Loading } from '@/components/ui';
import { accountStatusAction, accountStatusOptions, type SectionProps, splitTags } from './shared';

const location = (buddy: LocalBuddy) => [buddy.city, buddy.state, buddy.country].filter(Boolean).join(', ');

function BuddyDrawer({ buddy, onClose }: { buddy: LocalBuddy; onClose: () => void }) {
  const { data, loading, error } = useAsync(buddy.id, () => api.get<BuddyDetails>(`/buddies/${buddy.id}`));
  const profile = data?.profile ?? buddy;
  return (
    <Drawer eyebrow="Local buddy" title={profile.full_name} subtitle={profile.email} onClose={onClose}>
      {error && <ErrorNote message={error} />}
      <DetailCard title="Profile">
        <DetailRow label="Email" value={profile.email} />
        <DetailRow label="Phone number" value={profile.phone_number} />
        <DetailRow label="Location" value={location(profile)} />
        <DetailRow label="Areas covered" value={profile.areas_covered.join(', ')} />
        <DetailRow label="Languages" value={profile.languages.join(', ')} />
        <DetailRow label="Interests" value={profile.interests.join(', ')} />
        <DetailRow label="Guide experience" value={profile.guide_experience} />
        <DetailRow label="About" value={profile.about} />
      </DetailCard>
      <DetailCard title="Account">
        <DetailRow label="Account status" value={<Badge value={profile.account_status} />} />
        <DetailRow label="Verification" value={<Badge value={profile.verification_status} />} />
        {profile.verification_note && <DetailRow label="Verification note" value={profile.verification_note} />}
        {profile.verified_at && <DetailRow label="Verified on" value={formatDateTime(profile.verified_at)} />}
        <DetailRow label="App login" value={profile.firebase_uid ? 'Linked' : 'Not linked'} />
        <DetailRow label="Registered" value={formatDateTime(profile.created_at)} />
        <DetailRow label="Updated" value={formatDateTime(profile.updated_at)} />
      </DetailCard>
      <DetailCard title="Recent requests">
        {loading && !data ? <Loading /> : !data?.requests.length ? <p className="py-3 text-xs text-[#8b7f76]">{error ? 'Requests could not be loaded.' : 'No requests yet.'}</p> : data.requests.map((request) => <DetailRow key={request.id} label={`${request.request_code} · ${request.destination_name}`} value={<Badge value={request.status} />} />)}
      </DetailCard>
    </Drawer>
  );
}

function BuddyForm({ buddy, onClose, onSaved }: { buddy: LocalBuddy | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    full_name: buddy?.full_name ?? '',
    email: buddy?.email ?? '',
    phone_number: buddy?.phone_number ?? '',
    avatar_url: buddy?.avatar_url ?? '',
    city: buddy?.city ?? '',
    state: buddy?.state ?? '',
    country: buddy?.country ?? 'India',
    guide_experience: buddy?.guide_experience ?? '',
    about: buddy?.about ?? '',
    languages: buddy?.languages.join(', ') ?? '',
    areas_covered: buddy?.areas_covered.join(', ') ?? '',
    interests: buddy?.interests.join(', ') ?? '',
  });
  const { saving, error, fields, submit } = useSubmit();
  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });
  const save = () => void submit(async () => {
    const body = { ...form, languages: splitTags(form.languages), areas_covered: splitTags(form.areas_covered), interests: splitTags(form.interests) };
    if (buddy) await api.patch(`/buddies/${buddy.id}`, body);
    else await api.post('/buddies', body);
    onSaved();
  });
  return (
    <FormModal title={buddy ? 'Edit local buddy' : 'Add local buddy'} submitLabel={buddy ? 'Save changes' : 'Add buddy'} saving={saving} error={error} onSubmit={save} onClose={onClose}>
      {!buddy && <p className="rounded-xl bg-[#fff7ec] px-4 py-3 text-xs leading-5 text-[#8a5d29]">This adds a buddy record that needs verification. It does not create a login for the mobile app. The two are linked when the buddy verifies the same email there and signs in through the Buddy portal.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" required error={fields.full_name}><input {...bind('full_name')} /></FormField>
        <FormField label="Email" required error={fields.email}><input {...bind('email')} type="email" /></FormField>
        <FormField label="Phone number" required error={fields.phone_number}><input {...bind('phone_number')} type="tel" placeholder="+91 98765 43210" /></FormField>
        <FormField label="Languages" required hint="Separate with commas" error={fields.languages}><input {...bind('languages')} placeholder="Telugu, English" /></FormField>
        <FormField label="City" required error={fields.city}><input {...bind('city')} /></FormField>
        <FormField label="State" error={fields.state}><input {...bind('state')} /></FormField>
        <FormField label="Country" required error={fields.country}><input {...bind('country')} /></FormField>
        <FormField label="Guide experience" error={fields.guide_experience}><input {...bind('guide_experience')} placeholder="3 years" /></FormField>
        <FormField label="Areas covered" hint="Separate with commas" error={fields.areas_covered}><input {...bind('areas_covered')} /></FormField>
        <FormField label="Interests" hint="Separate with commas" error={fields.interests}><input {...bind('interests')} /></FormField>
        <FormField label="Profile image link" wide error={fields.avatar_url}><input {...bind('avatar_url')} type="url" placeholder="https://" /></FormField>
        <FormField label="About" wide error={fields.about}><textarea {...bind('about')} rows={3} maxLength={2000} /></FormField>
      </div>
    </FormModal>
  );
}

export default function BuddiesSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<LocalBuddy | null>(null);
  const [form, setForm] = useState<{ buddy: LocalBuddy | null } | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    onChanged();
    toast(message);
  };
  const changeStatus = (row: LocalBuddy, status: AccountStatus) => setAction(accountStatusAction(
    `/buddies/${row.id}`, row.full_name, status,
    status === 'active' ? 'They can be matched with travellers again once verified.' : 'They can no longer be matched with travellers. If they have an app login, it will be blocked too.',
    () => done('Account status updated'),
  ));
  const verify = (row: LocalBuddy, status: 'verified' | 'rejected') => setAction({
    title: status === 'verified' ? 'Approve verification' : 'Reject verification',
    message: status === 'verified' ? `Mark ${row.full_name} as a verified local buddy?` : `Reject ${row.full_name}'s verification? They cannot be matched with travellers until approved.`,
    confirmLabel: status === 'verified' ? 'Approve' : 'Reject',
    danger: status === 'rejected',
    reason: status === 'rejected' ? 'required' : 'optional',
    run: async (note) => {
      await api.post(`/buddies/${row.id}/verification`, { status, note });
      done(status === 'verified' ? 'Buddy approved' : 'Verification rejected');
    },
  });
  const confirmDelete = (row: LocalBuddy) => setAction({
    title: 'Delete local buddy',
    message: 'This permanently deletes the buddy record. If they have an app login, it stays, and they are listed again when they next sign in to the app. Buddies with requests cannot be deleted.',
    confirmLabel: 'Delete permanently',
    danger: true,
    typeToConfirm: row.full_name,
    run: async () => {
      await api.remove(`/buddies/${row.id}`);
      done('Buddy deleted');
    },
  });

  return (
    <>
      <ListSection<LocalBuddy>
        title="Local Buddies" path="/buddies" version={version} initialSearch={initialSearch} onRefresh={onChanged} onAdd={() => setForm({ buddy: null })}
        stats={[
          { value: stats?.buddies, label: 'Local buddies', note: 'All records' },
          { value: stats?.verifiedBuddies, label: 'Verified buddies', note: 'Approved by an admin' },
          { value: stats?.pendingBuddies, label: 'Awaiting verification', note: 'Needs review' },
        ]}
        searchPlaceholder="Search by name, email, phone or city"
        filters={[
          { name: 'verification', label: 'All verification', options: [{ value: 'pending', label: 'Pending' }, { value: 'verified', label: 'Verified' }, { value: 'rejected', label: 'Rejected' }] },
          { name: 'status', label: 'All statuses', options: accountStatusOptions },
        ]}
        emptyText="No local buddies yet. Add the first one with Add new." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.avatar_url} />} title={row.full_name} onClick={() => setViewing(row)} lines={[`${row.email} · ${row.phone_number ?? 'No phone'}`, [row.city ? location(row) : 'No location', row.languages.join(', '), `Registered ${formatShortDate(row.created_at)}`].filter(Boolean).join(' · ')]} />
            <RowSide>
              <Badge value={row.verification_status} />
              {row.account_status !== 'active' && <Badge value={row.account_status} />}
              {row.verification_status !== 'verified' && <IconButton label="Approve verification" icon={BadgeCheck} onClick={() => verify(row, 'verified')} />}
              {row.verification_status !== 'rejected' && <IconButton label="Reject verification" icon={BadgeX} onClick={() => verify(row, 'rejected')} />}
              <IconButton label="Edit buddy" icon={Pencil} onClick={() => setForm({ buddy: row })} />
              {row.account_status !== 'active' && <IconButton label="Activate account" icon={CirclePlay} onClick={() => changeStatus(row, 'active')} />}
              {row.account_status !== 'inactive' && <IconButton label="Deactivate account" icon={CirclePause} onClick={() => changeStatus(row, 'inactive')} />}
              {row.account_status !== 'suspended' && <IconButton label="Suspend account" icon={Ban} onClick={() => changeStatus(row, 'suspended')} />}
              <IconButton label="Delete buddy" icon={Trash2} danger onClick={() => confirmDelete(row)} />
            </RowSide>
          </>
        )}
      />
      {viewing && <BuddyDrawer buddy={viewing} onClose={() => setViewing(null)} />}
      {form && <BuddyForm buddy={form.buddy} onClose={() => setForm(null)} onSaved={() => { setForm(null); done(form.buddy ? 'Buddy updated' : 'Buddy added'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
