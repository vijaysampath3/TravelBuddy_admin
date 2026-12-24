import { useState } from 'react';
import { Ban, CirclePause, CirclePlay, Pencil, Trash2 } from 'lucide-react';
import { api, type AccountStatus, type TravellerDetails } from '@/lib/adminApi';
import { formatShortDate, type TravellerProfile } from '@/lib/adminData';
import { useAsync, useSubmit, useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { TravellerDetailsDrawer } from '@/components/TravellerDetailsDrawer';
import { ActionModal, type ActionRequest, Avatar, Badge, FormField, FormModal, IconButton, inputClass } from '@/components/ui';
import { accountStatusAction, accountStatusOptions, type SectionProps } from './shared';

function TravellerDrawer({ profile, onClose }: { profile: TravellerProfile; onClose: () => void }) {
  const { data, loading, error } = useAsync(profile.user_id, () => api.get<TravellerDetails>(`/travellers/${profile.user_id}`));
  return <TravellerDetailsDrawer profile={data?.profile ?? profile} preference={data?.preference ?? null} travelPlans={data?.travelPlans ?? []} requests={data?.requests ?? []} loading={loading} error={error} onClose={onClose} />;
}

function TravellerForm({ profile, onClose, onSaved }: { profile: TravellerProfile; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    full_name: profile.full_name,
    phone_number: profile.phone_number ?? '',
    nationality: profile.nationality ?? '',
    gender: profile.gender ?? '',
    date_of_birth: profile.date_of_birth ?? '',
    avatar_url: profile.avatar_url ?? '',
  });
  const { saving, error, fields, submit } = useSubmit();
  const bind = (name: keyof typeof form) => ({
    className: inputClass,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });
  const genders = [...new Set(['Male', 'Female', ...(profile.gender ? [profile.gender] : [])])];
  return (
    <FormModal title="Edit traveller" submitLabel="Save changes" saving={saving} error={error} onClose={onClose} onSubmit={() => void submit(async () => { await api.patch(`/travellers/${profile.user_id}`, form); onSaved(); })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" required error={fields.full_name}><input {...bind('full_name')} /></FormField>
        <FormField label="Email" hint="This is the traveller's login, so it can't be changed here."><input className={inputClass} value={profile.email ?? ''} disabled /></FormField>
        <FormField label="Phone number" error={fields.phone_number}><input {...bind('phone_number')} type="tel" placeholder="+91 98765 43210" /></FormField>
        <FormField label="Nationality" error={fields.nationality}><input {...bind('nationality')} /></FormField>
        <FormField label="Gender" error={fields.gender}><select {...bind('gender')}><option value="">Not specified</option>{genders.map((gender) => <option key={gender}>{gender}</option>)}</select></FormField>
        <FormField label="Date of birth" error={fields.date_of_birth}><input {...bind('date_of_birth')} type="date" /></FormField>
        <FormField label="Profile image link" wide error={fields.avatar_url}><input {...bind('avatar_url')} type="url" placeholder="https://" /></FormField>
      </div>
    </FormModal>
  );
}

export default function TravellersSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<TravellerProfile | null>(null);
  const [editing, setEditing] = useState<TravellerProfile | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    onChanged();
    toast(message);
  };
  const changeStatus = (row: TravellerProfile, status: AccountStatus) => setAction(accountStatusAction(
    `/travellers/${row.user_id}`, row.full_name, status,
    status === 'active' ? 'Their Supabase login will work again.' : 'Their Supabase login will be blocked. Any session already open can last up to an hour.',
    () => done('Account status updated'),
  ));
  const confirmDelete = (row: TravellerProfile) => setAction({
    title: 'Delete traveller',
    message: 'This permanently deletes the profile, preferences, travel plans and Supabase login. It cannot be undone. Travellers with buddy requests cannot be deleted.',
    confirmLabel: 'Delete permanently',
    danger: true,
    typeToConfirm: row.full_name,
    run: async () => {
      await api.remove(`/travellers/${row.user_id}`);
      done('Traveller deleted');
    },
  });

  return (
    <>
      <ListSection<TravellerProfile>
        title="Travellers" path="/travellers" version={version} initialSearch={initialSearch} onRefresh={onChanged}
        stats={[
          { value: stats?.travellers, label: 'Registered travellers', note: 'All accounts' },
          { value: stats?.activeTravellers, label: 'Active accounts', note: 'Not deactivated or suspended' },
          { value: stats?.newTravellers, label: 'New registrations', note: 'Last 30 days' },
        ]}
        note="Travellers register in the mobile app, which creates their Firebase and Supabase logins together, so accounts can't be added here."
        searchPlaceholder="Search by name, email or phone"
        filters={[{ name: 'status', label: 'All statuses', options: accountStatusOptions }]}
        emptyText="No travellers have registered yet." rowKey={(row) => row.user_id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.avatar_url} />} title={row.full_name} onClick={() => setViewing(row)} lines={[[row.email ?? 'No email', row.phone_number ?? 'No phone'].join(' · '), `Registered ${formatShortDate(row.created_at)}`]} />
            <RowSide>
              <Badge value={row.account_status} />
              <IconButton label="Edit traveller" icon={Pencil} onClick={() => setEditing(row)} />
              {row.account_status !== 'active' && <IconButton label="Activate account" icon={CirclePlay} onClick={() => changeStatus(row, 'active')} />}
              {row.account_status !== 'inactive' && <IconButton label="Deactivate account" icon={CirclePause} onClick={() => changeStatus(row, 'inactive')} />}
              {row.account_status !== 'suspended' && <IconButton label="Suspend account" icon={Ban} onClick={() => changeStatus(row, 'suspended')} />}
              <IconButton label="Delete traveller" icon={Trash2} danger onClick={() => confirmDelete(row)} />
            </RowSide>
          </>
        )}
      />
      {viewing && <TravellerDrawer profile={viewing} onClose={() => setViewing(null)} />}
      {editing && <TravellerForm profile={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); done('Traveller updated'); }} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
