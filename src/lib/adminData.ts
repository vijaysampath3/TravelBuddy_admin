import type { Tables } from '@/lib/database.types';

export type TravellerProfile = Tables<'traveller_profiles'>;
export type BuddyPreference = Tables<'buddy_preferences'>;
export type TravelPlan = Tables<'travel_plans'>;

export function formatDuration(duration: string | null): string {
  switch (duration) {
    case 'few_hours':
      return 'Few hours';
    case 'half_day':
      return 'Half day';
    case 'one_day':
      return 'One day';
    case 'two_three_days':
      return '2–3 days';
    case 'customizable':
      return 'Customizable';
    default:
      // The mobile app stores its own labels, such as "Half a day".
      return duration?.trim() || 'Unspecified';
  }
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso;
  const date = new Date(dateOnly);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export type PreferenceDimension = 'gender' | 'interests' | 'languages';

export interface DistributionSlice {
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface PreferenceDistribution {
  slices: DistributionSlice[];
  total: number;
  conicGradient: string;
}

const DISTRIBUTION_COLORS = ['#ef6908', '#f5a623', '#f8d596', '#dededc'];

function formatLabel(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Unspecified';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).replace(/_/g, ' ');
}

function roundPercentages(counts: number[], total: number): number[] {
  if (total === 0) return counts.map(() => 0);
  const raw = counts.map((count) => (count / total) * 100);
  const floors = raw.map((val) => Math.floor(val));
  let remainder = 100 - floors.reduce((sum, val) => sum + val, 0);

  const order = raw
    .map((val, index) => ({ index, frac: val - floors[index] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floors[order[i].index] += 1;
    remainder -= 1;
  }

  return floors;
}

export function computeDistribution(items: { label: string; count: number }[]): PreferenceDistribution {
  const sorted = items
    .map((item) => ({ label: formatLabel(item.label), count: item.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const total = sorted.reduce((sum, item) => sum + item.count, 0);

  if (total === 0) {
    return {
      slices: [],
      total: 0,
      conicGradient: '#eee5dc 0% 100%',
    };
  }

  const grouped = sorted.length > 4
    ? [
        ...sorted.slice(0, 3),
        {
          label: 'Others',
          count: sorted.slice(3).reduce((sum, item) => sum + item.count, 0),
        },
      ]
    : sorted;

  const percentages = roundPercentages(grouped.map((g) => g.count), total);

  let cursor = 0;
  const stops: string[] = [];
  const slices: DistributionSlice[] = grouped.map((item, index) => {
    const color = DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length];
    const start = cursor;
    const share = (item.count / total) * 100;
    cursor = index === grouped.length - 1 ? 100 : cursor + share;
    stops.push(`${color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`);
    return {
      label: item.label,
      count: item.count,
      percentage: percentages[index],
      color,
    };
  });

  return {
    slices,
    total,
    conicGradient: `conic-gradient(${stops.join(', ')})`,
  };
}
