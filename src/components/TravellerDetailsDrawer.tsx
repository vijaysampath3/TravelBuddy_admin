import { useEffect } from 'react';
import {
  CalendarDays,
  Clock3,
  Globe,
  Heart,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  formatDateTime,
  formatDuration,
  formatShortDate,
  type BuddyPreference,
  type TravelPlan,
} from '@/lib/adminData';
import type { BuddyRequest, Traveller } from '@/lib/adminApi';
import { Badge, DetailCard, DetailRow as Row, ErrorNote, Loading } from '@/components/ui';

interface TravellerDetailsDrawerProps {
  profile: Traveller | null;
  preference: BuddyPreference | null;
  travelPlans: TravelPlan[];
  requests: BuddyRequest[];
  loading: boolean;
  error: string;
  onClose: () => void;
}

function formatEnum(value: string | null): string {
  if (!value) return 'Not specified';
  const cleaned = value.replace(/_/g, ' ');
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'T';
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-[#f3ece6] py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-xs font-medium text-[#8a7d72]">{label}</span>
      <span className="break-all text-sm font-semibold text-[#2a221b] sm:text-right">{value}</span>
    </div>
  );
}

function TagList({ label, items, emptyText }: { label: string; items: string[] | null | undefined; emptyText: string }) {
  const clean = (items ?? []).filter((item) => item.trim().length > 0);
  return (
    <div className="border-t border-[#f3ece6] py-3 first:border-t-0">
      <p className="mb-2 text-xs font-medium text-[#8a7d72]">{label}</p>
      {clean.length === 0 ? (
        <p className="text-xs italic text-[#a3968b]">{emptyText}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {clean.map((item) => (
            <span
              key={item}
              className="rounded-full bg-[#fff1df] px-2.5 py-1 text-xs font-semibold text-[#c55d0a]"
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function TravellerDetailsDrawer({
  profile,
  preference,
  travelPlans,
  requests,
  loading,
  error,
  onClose,
}: TravellerDetailsDrawerProps) {
  useEffect(() => {
    if (!profile) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profile, onClose]);

  if (!profile) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Traveller details">
      <button
        type="button"
        aria-label="Close traveller details"
        onClick={onClose}
        className="fixed inset-0 bg-[#1d1712]/35 backdrop-blur-sm transition-opacity"
      />
      <aside className="relative z-10 flex h-full w-full max-w-[500px] flex-col bg-[#fbf8f4] shadow-[-20px_0_60px_rgba(40,24,10,0.18)]">
        <div className="border-b border-[#eee4db] bg-white px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#f47712] font-display text-lg font-bold text-white shadow-[0_8px_18px_rgba(244,119,18,0.25)]">
                {getInitials(profile.full_name)}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#df6c0c]">Traveller details</p>
                <h2 className="truncate font-display text-xl font-bold text-[#211a15]">{profile.full_name}</h2>
                <p className="truncate text-xs text-[#7d7066]">{profile.email || 'No email recorded'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-xl p-2 text-[#7e7269] transition hover:bg-[#fff3e5] hover:text-[#dc6509]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {profile.email && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf4ec] px-3 py-1 text-[11px] font-semibold text-[#6a5a4d]">
                <Mail className="h-3.5 w-3.5 text-[#ef780d]" /> {profile.email}
              </span>
            )}
            {profile.phone_number && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf4ec] px-3 py-1 text-[11px] font-semibold text-[#6a5a4d]">
                <Phone className="h-3.5 w-3.5 text-[#ef780d]" /> {profile.phone_number}
              </span>
            )}
            {profile.nationality && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbf4ec] px-3 py-1 text-[11px] font-semibold text-[#6a5a4d]">
                <Globe className="h-3.5 w-3.5 text-[#ef780d]" /> {profile.nationality}
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <section className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_6px_18px_rgba(64,41,21,0.03)]">
            <div className="mb-2 flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]">
                <UserRound className="h-4 w-4" />
              </div>
              <h3 className="font-display text-base font-bold text-[#2a221b]">Profile Information</h3>
            </div>
            <div>
              <DetailRow label="Account status" value={formatEnum(profile.account_status)} />
              <DetailRow label="Firebase UID" value={profile.uid} />
              <DetailRow label="Full name" value={profile.full_name} />
              <DetailRow label="Email" value={profile.email ?? 'Not provided'} />
              <DetailRow label="Phone number" value={profile.phone_number ?? 'Not provided'} />
              <DetailRow label="Nationality" value={profile.nationality ?? 'Not provided'} />
              <DetailRow label="Date of birth" value={formatShortDate(profile.date_of_birth)} />
              <DetailRow label="Gender" value={formatEnum(profile.gender)} />
              <DetailRow label="Created at" value={formatDateTime(profile.created_at)} />
              <DetailRow label="Last sign-in" value={formatDateTime(profile.last_sign_in_at)} />
              <DetailRow label="Email verified" value={profile.email_verified ? 'Yes' : 'No'} />
              <DetailRow label="Details saved by the app" value={profile.supabase_user_id ? 'Yes' : 'No'} />
            </div>
          </section>

          {loading ? <Loading /> : error ? <ErrorNote message={error} /> : <>
          <section className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_6px_18px_rgba(64,41,21,0.03)]">
            <div className="mb-2 flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]">
                <Heart className="h-4 w-4" />
              </div>
              <h3 className="font-display text-base font-bold text-[#2a221b]">Buddy Preferences</h3>
            </div>
            {!preference ? (
              <p className="py-3 text-xs text-[#8b7f76]">No buddy preference record found for this traveller.</p>
            ) : (
              <div>
                <DetailRow label="Preferred gender" value={formatEnum(preference.preferred_gender)} />
                <DetailRow
                  label="Preferred age range"
                  value={`${preference.preferred_age_min ?? 18} – ${preference.preferred_age_max ?? 45} years`}
                />
                <TagList label="Languages" items={preference.languages} emptyText="No languages specified" />
                <TagList label="Interests" items={preference.interests} emptyText="No interests specified" />
                <TagList
                  label="Preferred backgrounds"
                  items={preference.preferred_backgrounds}
                  emptyText="No background preferences specified"
                />
                <DetailRow label="Last updated" value={formatDateTime(preference.updated_at)} />
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_6px_18px_rgba(64,41,21,0.03)]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <h3 className="font-display text-base font-bold text-[#2a221b]">Travel Plans</h3>
              </div>
              <span className="rounded-full bg-[#fff1df] px-2.5 py-1 text-[11px] font-bold text-[#c55d0a]">
                {travelPlans.length} {travelPlans.length === 1 ? 'plan' : 'plans'}
              </span>
            </div>
            {travelPlans.length === 0 ? (
              <p className="py-3 text-xs text-[#8b7f76]">This traveller hasn&apos;t created any travel plans yet.</p>
            ) : (
              <div className="space-y-3">
                {travelPlans.map((plan) => (
                  <div key={plan.id} className="rounded-xl border border-[#f1e7dd] bg-[#fdfaf6] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#2e241d]">
                        {formatDuration(plan.duration)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          plan.flexible_dates
                            ? 'bg-[#edf9ed] text-[#2d8a3a]'
                            : 'bg-[#fff0dd] text-[#c7640c]'
                        }`}
                      >
                        {plan.flexible_dates ? 'Flexible dates' : 'Fixed dates'}
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <TagList
                        label="Travel purposes"
                        items={plan.travel_purposes}
                        emptyText="No travel purposes specified"
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#f1e7dd] pt-2 text-[11px] text-[#8a7d72]">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" /> Created {formatDateTime(plan.created_at)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" /> Updated {formatDateTime(plan.updated_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 break-all font-mono text-[10px] text-[#a69a8f]">ID: {plan.id}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
          <DetailCard title="Buddy Requests">
            {requests.length === 0 ? <p className="py-3 text-xs text-[#8b7f76]">No buddy requests yet.</p> : requests.map((request) => <Row key={request.id} label={`${request.request_code} · ${request.destination_name}`} value={<Badge value={request.status} />} />)}
          </DetailCard>
          </>}
        </div>

        <div className="flex items-center justify-between border-t border-[#eee4db] bg-white px-6 py-4">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8a7d72]">
            <ShieldCheck className="h-4 w-4 text-[#269443]" /> Traveller record
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#f47712] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#dc6509]"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
}
