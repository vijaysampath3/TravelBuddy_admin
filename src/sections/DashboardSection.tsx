import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight, BarChart3, CalendarDays, ChevronDown, Clock3, MapPin, RefreshCw, ShieldCheck, TrendingUp, UserCheck, UserRound, Users } from 'lucide-react';
import { api, type DashboardData, type SeriesPoint } from '@/lib/adminApi';
import { computeDistribution, formatDateTime, formatShortDate, type PreferenceDimension } from '@/lib/adminData';
import { useAsync, useAutoRefresh } from '@/lib/hooks';
import { type SectionKey, sectionIntro } from '@/lib/sections';
import type { Navigate } from '@/components/Shell';
import { Badge, cardClass, ErrorNote, Loading, SectionHeader, SectionStat } from '@/components/ui';

function useDashboard(days: number) {
  const result = useAsync(`dashboard-${days}`, () => api.get<DashboardData>('/dashboard', { days }));
  useAutoRefresh(result.reload);
  return result;
}

export function Dashboard({ onNavigate, onChanged }: { onNavigate: Navigate; onChanged: () => void }) {
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useDashboard(days);
  const refresh = () => {
    void reload();
    onChanged();
  };
  const stats = data?.stats;
  const cards: { label: string; value: number | undefined; icon: LucideIcon; tone: string; section: SectionKey }[] = [
    { label: 'Total Travellers', value: stats?.travellers, icon: Users, tone: 'orange', section: 'Travellers' },
    { label: 'Total Local Buddies', value: stats?.buddies, icon: UserRound, tone: 'yellow', section: 'Local Buddies' },
    { label: 'Verified Buddies', value: stats?.verifiedBuddies, icon: UserCheck, tone: 'peach', section: 'Local Buddies' },
    { label: 'Active Users', value: stats?.activeUsers, icon: ShieldCheck, tone: 'orange', section: 'Travellers' },
    { label: 'Total Buddy Requests', value: stats?.requests, icon: CalendarDays, tone: 'yellow', section: 'Buddy Requests' },
    { label: 'Pending Buddy Requests', value: stats?.pendingRequests, icon: Clock3, tone: 'red', section: 'Buddy Requests' },
    { label: 'Total Destinations', value: stats?.destinations, icon: MapPin, tone: 'peach', section: 'Destinations' },
  ];
  return <>
    <div className="relative mb-6 flex flex-col justify-between gap-5 overflow-hidden rounded-[26px] border border-[#f0e2d5] bg-[#fff3e4] px-5 py-6 sm:px-7 md:flex-row md:items-center lg:px-9"><div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f8b25b]/25 blur-3xl" /><div className="absolute right-28 -bottom-32 h-64 w-64 rounded-full border-[30px] border-[#f7c57d]/20" /><div className="relative"><p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#df6c0c]">Overview</p><h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.045em] text-[#211a15] sm:text-[40px]">Dashboard</h1><p className="mt-2 text-sm text-[#73675d]">Welcome back, Admin! Here&apos;s what&apos;s happening with Travel Buddy.</p></div><div className="relative flex flex-wrap items-center gap-2"><button type="button" disabled={loading} onClick={refresh} className="flex items-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-3 text-sm font-semibold text-[#3e342b] shadow-sm transition hover:border-[#f39a4c] disabled:opacity-60"><RefreshCw className={`h-4 w-4 text-[#e9700d] ${loading ? 'animate-spin' : ''}`} /> Refresh</button><button className="flex items-center gap-3 rounded-xl border border-[#edd8c4] bg-white px-4 py-3 text-sm font-semibold text-[#3e342b] shadow-sm transition hover:border-[#f39a4c]" type="button" onClick={() => setDays(days === 30 ? 90 : 30)}><CalendarDays className="h-4 w-4 text-[#e9700d]" /> Last {days} days<ChevronDown className="h-4 w-4 text-[#74685e]" /></button></div></div>
    {error && <div className="mb-5"><ErrorNote message={error} onRetry={refresh} /></div>}
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ section, ...card }) => <StatCard key={card.label} {...card} onClick={() => onNavigate(section)} />)}</section>
    {data ? <>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]"><AnalyticsCard series={data.series} /><DistributionCard preferences={data.preferences} /></div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_1fr]"><ActivityCard activity={data.activity} onNavigate={onNavigate} /><DestinationsCard destinations={data.topDestinations} onNavigate={onNavigate} /></div>
    </> : loading && <Loading />}
  </>;
}

export function ReportsSection() {
  const { data, loading, error, reload } = useDashboard(90);
  return (
    <div>
      <SectionHeader title="Reports & Analytics" {...sectionIntro['Reports & Analytics']} loading={loading} onRefresh={() => void reload()} />
      {error && <div className="mb-5"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      <div className="grid gap-4 md:grid-cols-3"><SectionStat value={data?.stats.activeUsers} label="Active users" note="Travellers and buddies with active accounts" /><SectionStat value={data?.stats.completedRequests} label="Completed trips" note="All time" /><SectionStat value={data?.stats.newTravellers} label="New travellers" note="Last 30 days" /></div>
      {data ? <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]"><AnalyticsCard series={data.series} /><DistributionCard preferences={data.preferences} /></div> : loading && <Loading />}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, tone, onClick }: { label: string; value: number | undefined; onClick: () => void; icon: LucideIcon; tone: string }) {
  return <button type="button" onClick={onClick} className="group relative text-left overflow-hidden rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(64,41,21,0.08)]"><div className={`absolute -right-7 -top-8 h-24 w-24 rounded-full opacity-60 ${tone === 'orange' ? 'bg-[#ffe1b7]' : tone === 'yellow' ? 'bg-[#fff0ba]' : tone === 'peach' ? 'bg-[#ffe6cb]' : 'bg-[#ffe1df]'}`} /><div className="relative flex items-start justify-between"><div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone === 'red' ? 'bg-[#fff0ed] text-[#ef5d35]' : 'bg-[#fff0de] text-[#ef780d]'}`}><Icon className="h-6 w-6" strokeWidth={2.2} /></div></div><div className="relative mt-5"><p className="font-display text-[30px] font-bold leading-none tracking-[-0.04em] text-[#211c18]">{value === undefined ? '—' : value.toLocaleString('en-IN')}</p><p className="mt-2 text-xs font-medium text-[#82766c]">{label}</p></div></button>;
}

type SeriesKey = 'requests' | 'travellers' | 'buddies';

export function AnalyticsCard({ series }: { series: SeriesPoint[] }) {
  const [mode, setMode] = useState<SeriesKey>('requests');
  const values = series.map((point) => point[mode]);
  // A multiple of 4 keeps the axis labels whole numbers.
  const top = Math.max(4, Math.ceil(Math.max(0, ...values) / 4) * 4);
  const points = values.map((value, index) => ({
    x: 38 + (index * 604) / Math.max(1, values.length - 1),
    y: 141 - (value / top) * 132,
    value,
    period: `${formatShortDate(series[index].from)} – ${formatShortDate(series[index].to)}`,
  }));
  const line = points.map(({ x, y }) => `${x},${y}`).join(' ');
  const total = values.reduce((sum, value) => sum + value, 0);
  const labels = [0, 3, 6, 9].filter((index) => series[index]);
  return (
    <div className={`p-5 sm:p-6 ${cardClass}`}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><TrendingUp className="h-5 w-5" /></div><div><h2 className="font-display text-lg font-bold tracking-[-0.025em]">Platform Analytics</h2><p className="mt-0.5 text-xs text-[#92867c]">{total.toLocaleString('en-IN')} new {mode} in this period</p></div></div>
        <div className="flex rounded-full bg-[#faf6f1] p-1">{(['requests', 'travellers', 'buddies'] as const).map((key) => <button type="button" key={key} onClick={() => setMode(key)} className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize transition ${mode === key ? 'bg-[#f47712] text-white shadow-sm' : 'text-[#756b63] hover:text-[#dc6509]'}`}>{key}</button>)}</div>
      </div>
      <div className="mt-6 overflow-x-auto">
        <svg className="w-full min-w-[520px]" viewBox="0 0 660 170" role="img" aria-label={`New ${mode} over time`}>
          <defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#f59a4b" stopOpacity=".32" /><stop offset="100%" stopColor="#f59a4b" stopOpacity=".02" /></linearGradient></defs>
          {[0, 1, 2, 3, 4].map((step) => <g key={step}><line x1="38" x2="645" y1={9 + step * 33} y2={9 + step * 33} stroke="#f0e8e0" /><text x="30" y={12 + step * 33} textAnchor="end" fontSize="10" fill="#847970">{(top * (4 - step)) / 4}</text></g>)}
          {points.length > 0 && <polygon points={`${line} ${points[points.length - 1].x},141 38,141`} fill="url(#areaFill)" />}
          <polyline points={line} fill="none" stroke="#ee7412" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((point) => <circle key={point.x} cx={point.x} cy={point.y} r="4" fill="#ee7412" stroke="white" strokeWidth="2"><title>{`${point.period}: ${point.value}`}</title></circle>)}
          {labels.map((index) => <text key={index} x={points[index].x} y="162" textAnchor={index === 0 ? 'start' : index === 9 ? 'end' : 'middle'} fontSize="10" fill="#625950">{formatShortDate(series[index].to)}</text>)}
        </svg>
      </div>
    </div>
  );
}

function DistributionCard({ preferences }: { preferences: DashboardData['preferences'] }) {
  const [dimension, setDimension] = useState<PreferenceDimension>('gender');

  const { slices, total, conicGradient } = computeDistribution(preferences.filter((item) => item.dimension === dimension));

  const centerSubLabel = total === 0
      ? 'No data yet'
      : dimension === 'gender'
        ? `${total} ${total === 1 ? 'pref' : 'prefs'}`
        : `${total} ${total === 1 ? 'pick' : 'picks'}`;

  return (
    <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><BarChart3 className="h-5 w-5" /></div>
          <div>
            <h2 className="font-display text-lg font-bold tracking-[-0.025em]">Buddy Preference Distribution</h2>
            <p className="mt-0.5 text-xs text-[#92867c]">What travellers look for, by {dimension}</p>
          </div>
        </div>
                  <div className="flex rounded-full bg-[#faf6f1] p-1">
            {([
              ['gender', 'Gender'],
              ['interests', 'Interests'],
              ['languages', 'Languages'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDimension(key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${dimension === key ? 'bg-[#f47712] text-white shadow-sm' : 'text-[#756b63] hover:text-[#dc6509]'}`}
              >
                {label}
              </button>
            ))}
          </div>
      </div>
      <div className="mt-7 flex flex-col items-center justify-center gap-7 sm:flex-row">
        <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: conicGradient }}>
          <div className="absolute inset-[28px] flex flex-col items-center justify-center rounded-full bg-white text-center">
            <span className="font-display text-xl font-bold">{total > 0 ? '100%' : '0%'}</span>
            <span className="text-[11px] text-[#746a62]">{centerSubLabel}</span>
          </div>
        </div>
        <div className="w-full max-w-[210px] space-y-3">
          {slices.length === 0 ? (
            <p className="text-center text-xs text-[#8b7f76] sm:text-left">No {dimension} selected yet.</p>
          ) : (
            slices.map(({ label, count, percentage, color }) => (
              <div className="flex items-center gap-2 text-xs" key={label}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="min-w-0 flex-1 truncate text-[#5e554e]">{label}</span>
                <span className="text-[10px] text-[#9b8f85]">({count})</span>
                <strong className="min-w-[34px] text-right text-[#302923]">{percentage}%</strong>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

const ACTIVITY_ICONS = { traveller: Users, buddy: UserCheck, request: CalendarDays };

function ActivityCard({ activity, onNavigate }: { activity: DashboardData['activity']; onNavigate: Navigate }) {
  return <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><Clock3 className="h-5 w-5" /></div><h2 className="font-display text-lg font-bold tracking-[-0.025em]">Recent Activities</h2></div><button type="button" onClick={() => onNavigate('Buddy Requests')} className="flex items-center gap-1 text-xs font-bold text-[#dc6509] hover:text-[#b84f03]">View requests <ArrowUpRight className="h-3.5 w-3.5" /></button></div><div>{activity.length === 0 ? <p className="py-6 text-center text-xs text-[#8b7f76]">No activity yet.</p> : activity.map(({ kind, title, status, at }) => { const Icon = ACTIVITY_ICONS[kind]; return <div key={`${kind}-${at}-${title}`} className="flex items-center gap-3 border-t border-[#f3ece6] py-3.5 first:border-t-0"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><Icon className="h-4 w-4" /></div><p className="min-w-0 flex-1 truncate text-xs font-semibold text-[#413831]">{title}</p><span className="hidden text-[11px] text-[#94887e] sm:block">{formatDateTime(at)}</span><Badge value={status} /></div>; })}</div></div>;
}

function DestinationsCard({ destinations, onNavigate }: { destinations: DashboardData['topDestinations']; onNavigate: Navigate }) {
  return <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><MapPin className="h-5 w-5" /></div><h2 className="font-display text-lg font-bold tracking-[-0.025em]">Top Destinations</h2></div><button type="button" onClick={() => onNavigate('Destinations')} className="flex items-center gap-1 text-xs font-bold text-[#dc6509] hover:text-[#b84f03]">View All <ArrowUpRight className="h-3.5 w-3.5" /></button></div>{destinations.length === 0 ? <p className="py-6 text-center text-xs text-[#8b7f76]">No active destinations yet.</p> : <div className="grid grid-cols-3 gap-2.5">{destinations.map(({ id, name, requests, image_url }) => <div className="min-w-0" key={id}>{image_url ? <img src={image_url} alt={name} className="h-[72px] w-full rounded-lg object-cover sm:h-[86px]" /> : <div className="flex h-[72px] items-center justify-center rounded-lg bg-[#fff0dd] text-[#ed720c] sm:h-[86px]"><MapPin className="h-5 w-5" /></div>}<p className="mt-2 truncate text-[11px] font-bold text-[#40372f]">{name}</p><p className="mt-1 text-[10px] text-[#8b7f76]">{requests} {requests === 1 ? 'request' : 'requests'}</p></div>)}</div>}</div>;
}
