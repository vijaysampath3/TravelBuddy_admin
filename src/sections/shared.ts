import type { AccountStatus, AdminStats } from '@/lib/adminApi';
import { api } from '@/lib/adminApi';
import { formatDateTime } from '@/lib/adminData';
import type { ActionRequest } from '@/components/ui';

export interface SectionProps {
  stats: AdminStats | null;
  initialSearch: string;
  /** Call after any change so dashboard numbers and notifications update. */
  onChanged: () => void;
}

export const accountStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];

const STATUS_COPY: Record<AccountStatus, { title: string; verb: string }> = {
  active: { title: 'Activate account', verb: 'Activate' },
  inactive: { title: 'Deactivate account', verb: 'Deactivate' },
  suspended: { title: 'Suspend account', verb: 'Suspend' },
};

export function accountStatusAction(path: string, name: string, status: AccountStatus, effect: string, done: () => void): ActionRequest {
  const { title, verb } = STATUS_COPY[status];
  return {
    title,
    message: `${verb} ${name}'s account? ${effect}`,
    confirmLabel: verb,
    danger: status !== 'active',
    reason: 'optional',
    run: async (reason) => {
      await api.post(`${path}/status`, { status, reason });
      done();
    },
  };
}

export const splitTags = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean);

interface Publishable {
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export type PublishStatus = 'Live' | 'Hidden' | 'Scheduled' | 'Ended';
export const STATUS_TONE: Record<PublishStatus, string> = { Live: 'active', Hidden: 'inactive', Scheduled: 'pending', Ended: 'inactive' };

export function publishStatus(item: Publishable): PublishStatus {
  const now = Date.now();
  if (!item.is_active) return 'Hidden';
  if (item.ends_at && new Date(item.ends_at).getTime() <= now) return 'Ended';
  if (item.starts_at && new Date(item.starts_at).getTime() > now) return 'Scheduled';
  return 'Live';
}

export const scheduleText = (item: Publishable) => [
  item.starts_at && `From ${formatDateTime(item.starts_at)}`,
  item.ends_at && `Until ${formatDateTime(item.ends_at)}`,
].filter(Boolean).join(' · ');

/** ISO time -> the local "YYYY-MM-DDTHH:mm" a datetime-local input needs. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);
