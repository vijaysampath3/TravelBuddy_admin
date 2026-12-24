import { useState } from 'react';
import { api, type AppUser, errorMessage } from '@/lib/adminApi';
import { formatShortDate } from '@/lib/adminData';
import { useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { Avatar, Badge } from '@/components/ui';
import type { SectionProps } from './shared';

export default function NewUsersSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const toast = useToast();

  const assign = async (user: AppUser, role: 'traveller' | 'buddy') => {
    setSavingUid(user.uid);
    try {
      await api.post(`/app-users/${user.uid}/role`, { role });
      toast(role === 'traveller' ? `${user.full_name} is now a traveller` : `${user.full_name} is now a local buddy awaiting verification`);
      setVersion((current) => current + 1);
      onChanged();
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      setSavingUid(null);
    }
  };

  const button = 'rounded-lg border border-[#edd8c4] px-3 py-2 text-xs font-bold text-[#dc6509] transition hover:bg-[#fff4ea] disabled:opacity-50';
  return (
    <ListSection<AppUser>
      title="New Users" path="/app-users/unassigned" version={version} initialSearch={initialSearch} onRefresh={onChanged}
      beforeRefresh={() => api.post('/app-users/sync', {})}
      stats={[
        { value: stats?.unassignedUsers, label: 'Waiting to be sorted', note: 'From the mobile app' },
        { value: stats?.travellers, label: 'Travellers', note: 'All accounts' },
        { value: stats?.buddies, label: 'Local buddies', note: 'All records' },
      ]}
      note="People are sorted automatically when they sign in to the updated mobile app. Anyone listed here has not done that yet, so you can sort them yourself."
      searchPlaceholder="Search by name, email or phone" emptyText="Everyone has been sorted." rowKey={(row) => row.uid}
      renderRow={(row) => (
        <>
          <RowMain media={<Avatar url={row.avatar_url} />} title={row.full_name} lines={[[row.email ?? 'No email', row.phone_number].filter(Boolean).join(' · '), `Signed up ${formatShortDate(row.created_at)} · Last sign-in ${formatShortDate(row.last_sign_in_at)}`]} />
          <RowSide>
            {row.account_status !== 'active' && <Badge value={row.account_status} />}
            <button type="button" className={button} disabled={savingUid !== null} onClick={() => void assign(row, 'traveller')}>Traveller</button>
            <button type="button" className={button} disabled={savingUid !== null} onClick={() => void assign(row, 'buddy')}>Local buddy</button>
          </RowSide>
        </>
      )}
    />
  );
}
