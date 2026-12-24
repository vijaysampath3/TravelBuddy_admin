import { CalendarDays, Unplug } from 'lucide-react';
import { api, type TravelPlanRow } from '@/lib/adminApi';
import { formatDuration, formatShortDate } from '@/lib/adminData';
import { useAsync } from '@/lib/hooks';
import { sectionIntro } from '@/lib/sections';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { Avatar, Badge, cardClass, DetailCard, DetailRow, SectionHeader } from '@/components/ui';
import type { SectionProps } from './shared';

export function TravelPlansSection({ stats, initialSearch, onChanged }: SectionProps) {
  return (
    <ListSection<TravelPlanRow>
      title="Bookings & Trips" path="/travel-plans" initialSearch={initialSearch} onRefresh={onChanged}
      stats={[
        { value: stats?.plans, label: 'Travel plans', note: 'Saved in the app' },
        { value: stats?.planTravellers, label: 'Travellers with a plan', note: 'Unique travellers' },
        { value: stats?.flexiblePlans, label: 'Flexible dates', note: 'Plans without fixed dates' },
      ]}
      note="These are the travel plans saved by the mobile app. The app does not store bookings in Supabase yet, so none appear here."
      searchPlaceholder="Search by traveller or duration" emptyText="No travel plans yet." rowKey={(row) => row.id}
      renderRow={(row) => (
        <>
          <RowMain media={<Avatar url={null} icon={CalendarDays} />} title={`${row.traveller_name ?? 'Unknown traveller'} · ${formatDuration(row.duration)}`} lines={[row.travel_purposes?.join(', ') || 'No purpose listed', `Created ${formatShortDate(row.created_at)}`]} />
          <RowSide><Badge value={row.flexible_dates ? 'Flexible dates' : 'Fixed dates'} /></RowSide>
        </>
      )}
    />
  );
}

type UnconnectedTitle = 'Itinerary Management' | 'SOS & Emergency' | 'Reviews & Feedback' | 'Support Team';

const MISSING: Record<UnconnectedTitle, string> = {
  'Itinerary Management': 'Itineraries are not stored in Supabase yet.',
  'SOS & Emergency': 'SOS alerts raised in the mobile app are not sent to Supabase, so they will not appear here. Do not rely on this page for emergencies.',
  'Reviews & Feedback': 'Reviews are not stored in Supabase yet.',
  'Support Team': 'Support conversations are not stored in Supabase yet.',
};

export function UnconnectedSection({ title }: { title: UnconnectedTitle }) {
  return (
    <div>
      <SectionHeader title={title} {...sectionIntro[title]} />
      <div className={`flex flex-col items-center px-6 py-16 text-center ${cardClass}`}>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff0dd] text-[#ed720c]"><Unplug className="h-6 w-6" /></div>
        <h2 className="mt-4 font-display text-lg font-bold text-[#3a2d24]">Not connected yet</h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-[#74675c]">{MISSING[title]}</p>
      </div>
    </div>
  );
}

export function SettingsSection({ email }: { email: string }) {
  const { data, loading, error, reload } = useAsync('me', () => api.get<{ id: string; email: string | null }>('/me'));
  return (
    <div>
      <SectionHeader title="Settings" {...sectionIntro.Settings} loading={loading} onRefresh={() => void reload()} />
      <DetailCard title="Your account">
        <DetailRow label="Email" value={email} />
        <DetailRow label="Role" value={data ? 'Admin' : loading ? 'Checking...' : 'Not confirmed'} />
        <DetailRow label="Admin API" value={error || (data ? 'Connected' : 'Checking...')} />
      </DetailCard>
    </div>
  );
}
