import { useState } from 'react';
import { Ban, CirclePause, CirclePlay, Pencil, Trash2, Undo2 } from 'lucide-react';
import { api, type AccountStatus, type Traveller, type TravellerDetails } from '@/lib/adminApi';
import { formatShortDate } from '@/lib/adminData';
import { useAsync, useSubmit, useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { TravellerDetailsDrawer } from '@/components/TravellerDetailsDrawer';
import { ActionModal, type ActionRequest, Avatar, Badge, FormField, FormModal, IconButton, inputClass } from '@/components/ui';
import { accountStatusAction, accountStatusOptions, type SectionProps } from './shared';

function TravellerDrawer({ profile, onClose }: { profile: Traveller; onClose: () => void }) {
  const { data, loading, error } = useAsync(profile.uid, () => api.get<TravellerDetails>(`/travellers/${profile.uid}`));
  return <TravellerDetailsDrawer profile={data?.profile ?? profile} preference={data?.preference ?? null} travelPlans={data?.travelPlans ?? []} requests={data?.requests ?? []} loading={loading} error={error} onClose={onClose} />;
}

function TravellerForm({ profile, onClose, onSaved }: { profile: Traveller; onClose: () => void; onSaved: () => void }) {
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
  return (
    <FormModal title="Edit traveller" submitLabel="Save changes" saving={saving} error={error} onClose={onClose} onSubmit={() => void submit(async () => { await api.patch(`/travellers/${profile.uid}`, form); onSaved(); })}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Full name" required error={fields.full_name}><input {...bind('full_name')} /></FormField>
        <FormField label="Email" hint="This is the traveller's login, so it can't be changed here."><input className={inputClass} value={profile.email ?? ''} disabled /></FormField>
        <FormField label="Phone number" error={fields.phone_number}><input {...bind('phone_number')} type="tel" placeholder="+91 98765 43210" /></FormField>
        <FormField label="Nationality" error={fields.nationality}><input {...bind('nationality')} /></FormField>
        <FormField label="Gender" error={fields.gender}><select {...bind('gender')}><option value="">Not specified</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option><option value="prefer_not_to_say">Prefer not to say</option></select></FormField>
        <FormField label="Date of birth" error={fields.date_of_birth}><input {...bind('date_of_birth')} type="date" /></FormField>
        <FormField label="Profile image link" wide error={fields.avatar_url}><input {...bind('avatar_url')} type="url" placeholder="https://" /></FormField>
      </div>
    </FormModal>
  );
}

export default function TravellersSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<Traveller | null>(null);
  const [editing, setEditing] = useState<Traveller | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();

  const done = (message: string) => {
    setVersion((current) => current + 1);
    onChanged();
    toast(message);
  };
  const changeStatus = (row: Traveller, status: AccountStatus) => setAction(accountStatusAction(
    `/travellers/${row.uid}`, row.full_name, status,
    status === 'active' ? 'They will be able to sign in to the mobile app again.' : 'They will not be able to sign in to the mobile app. A session that is already open can last up to an hour.',
    () => done('Account status updated'),
  ));
  const unassign = (row: Traveller) => setAction({
    title: 'Reset account type',
    message: `Stop treating ${row.full_name} as a traveller? They leave this list, and become a traveller or a local buddy depending on which portal they use when they next sign in to the app.`,
    confirmLabel: 'Reset',
    run: async () => {
      await api.post(`/app-users/${row.uid}/role`, { role: null });
      done('Account type reset');
    },
  });
  const confirmDelete = (row: Traveller) => setAction({
    title: 'Delete traveller',
    message: 'This permanently deletes their Firebase login, profile, preferences and travel plans. It cannot be undone. Travellers with buddy requests cannot be deleted.',
    confirmLabel: 'Delete permanently',
    danger: true,
    typeToConfirm: row.full_name,
    run: async () => {
      await api.remove(`/travellers/${row.uid}`);
      done('Traveller deleted');
    },
  });

  return (
    <>
      <ListSection<Traveller>
        title="Travellers" path="/travellers" version={version} initialSearch={initialSearch} onRefresh={onChanged} beforeRefresh={() => api.post('/app-users/sync', {})}
        stats={[
          { value: stats?.travellers, label: 'Registered travellers', note: 'All accounts' },
          { value: stats?.activeTravellers, label: 'Active accounts', note: 'Not deactivated or suspended' },
          { value: stats?.newTravellers, label: 'New registrations', note: 'Last 30 days' },
        ]}
        note={stats?.unassignedUsers ? `App accounts not listed yet: ${stats.unassignedUsers}. They appear under Travellers or Local Buddies after their next sign-in to the app.` : "Travellers appear here by themselves when they sign in to the mobile app, so they can't be added here."}
        searchPlaceholder="Search by name, email or phone"
        filters={[{ name: 'status', label: 'All statuses', options: accountStatusOptions }]}
        emptyText="No travellers yet." rowKey={(row) => row.uid}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.avatar_url} />} title={row.full_name} onClick={() => setViewing(row)} lines={[[row.email ?? 'No email', row.phone_number ?? 'No phone'].join(' · '), `Registered ${formatShortDate(row.created_at)} · Last sign-in ${formatShortDate(row.last_sign_in_at)}`]} />
            <RowSide>
              <Badge value={row.account_status} />
              <IconButton label="Edit traveller" icon={Pencil} onClick={() => setEditing(row)} />
              {row.account_status !== 'active' && <IconButton label="Activate account" icon={CirclePlay} onClick={() => changeStatus(row, 'active')} />}
              {row.account_status !== 'inactive' && <IconButton label="Deactivate account" icon={CirclePause} onClick={() => changeStatus(row, 'inactive')} />}
              {row.account_status !== 'suspended' && <IconButton label="Suspend account" icon={Ban} onClick={() => changeStatus(row, 'suspended')} />}
              <IconButton label="Reset account type" icon={Undo2} onClick={() => unassign(row)} />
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
