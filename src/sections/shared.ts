import type { AccountStatus, AdminStats } from '@/lib/adminApi';
import { api } from '@/lib/adminApi';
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
