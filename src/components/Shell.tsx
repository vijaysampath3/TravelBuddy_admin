import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  BookOpen,
  ChevronDown,
  Clapperboard,
  Compass,
  Headphones,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Search,
  Settings,
  Smartphone,
  TentTree,
  UserCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { type AdminStats, api, type BuddyRequest, type Destination, type Hotel, type LocalBuddy, type Page, type Traveller } from '@/lib/adminApi';
import { useAsync, useDebounced } from '@/lib/hooks';
import type { SectionKey } from '@/lib/sections';
import { BrandMark } from '@/components/BrandMark';

type NavItem = { label: SectionKey; icon: LucideIcon } | { label: string; icon: LucideIcon; tabs: SectionKey[] };

type Counts = Partial<Record<SectionKey, number>>;

/** Shown as tabs under one "Buddies" entry in the menu. */
const buddyTabs: SectionKey[] = ['Local Buddies', 'Buddy Requests'];

const navigation: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Travellers', icon: Users },
  { label: 'Buddies', icon: UserCheck, tabs: buddyTabs },
  { label: 'Destinations', icon: MapPin },
  { label: 'Hotels', icon: Building2 },
  { label: 'Reels', icon: Clapperboard },
  { label: 'App Content', icon: Smartphone },
  { label: 'Bookings & Trips', icon: BookOpen },
  { label: 'Live Trip Monitoring', icon: Compass },
  { label: 'SOS & Emergency', icon: AlertTriangle },
  { label: 'Reviews & Feedback', icon: MessageSquare },
  { label: 'Support Team', icon: Headphones },
  { label: 'Reports & Analytics', icon: BarChart3 },
  { label: 'Settings', icon: Settings },
];

export type Navigate = (section: SectionKey, search?: string) => void;

export function Sidebar({ activeSection, setActiveSection, counts, open, onClose }: { counts: Counts; activeSection: SectionKey; setActiveSection: (section: SectionKey) => void; open: boolean; onClose: () => void }) {
  return <>
    {open && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-[#1d1712]/35 backdrop-blur-sm lg:hidden" onClick={onClose} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col border-r border-[#eee4db] bg-white px-4 py-5 transition-transform duration-300 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center justify-between px-2"><BrandMark dark /><button className="rounded-lg p-2 text-[#847971] hover:bg-[#fbf4ed] lg:hidden" onClick={onClose}><X className="h-5 w-5" /></button></div>
      <div className="my-6 h-px bg-[#f1e8e0]" />
      <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
        {navigation.map((item) => {
          const { label, icon: Icon } = item;
          const sections = 'tabs' in item ? item.tabs : [item.label];
          const active = sections.includes(activeSection);
          const count = sections.reduce((sum, section) => sum + (counts[section] ?? 0), 0);
          return <button key={label} onClick={() => { setActiveSection(sections[0]); onClose(); }} className={`group flex w-full items-center gap-3 rounded-xl px-3 py-[11px] text-left text-[13px] font-semibold transition ${active ? 'bg-[#ff7714] text-white shadow-[0_8px_18px_rgba(242,106,9,0.18)]' : 'text-[#625b55] hover:bg-[#fff4e9] hover:text-[#dc6509]'}`}><Icon className={`h-[17px] w-[17px] shrink-0 ${active ? 'text-white' : 'text-[#756b63] group-hover:text-[#dc6509]'}`} strokeWidth={active ? 2.6 : 2} /><span>{label}</span>{count > 0 && <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? 'bg-white text-[#dc6509]' : 'bg-[#fff0dd] text-[#dc6509]'}`}>{count}</span>}</button>;
        })}
      </nav>
      <div className="mt-5 overflow-hidden rounded-2xl bg-[#fff0d7] p-4"><div className="flex items-center gap-2 text-[#2f251e]"><Compass className="h-4 w-4 text-[#e96d0b]" /><span className="text-xs font-bold">Travel Buddy</span></div><p className="mt-1 text-[11px] text-[#846c59]">Admin Panel</p><p className="mt-2 text-[11px] font-bold text-[#e96b0b]">v1.0.0</p></div>
    </aside>
  </>;
}

/** Switches between the two buddy lists. Shows nothing in other sections. */
export function BuddyTabs({ activeSection, counts, onNavigate }: { activeSection: SectionKey; counts: Counts; onNavigate: Navigate }) {
  if (!buddyTabs.includes(activeSection)) return null;
  return (
    <nav aria-label="Buddies" className="mb-5 flex w-fit max-w-full gap-1 rounded-2xl border border-[#eee5dc] bg-white p-1">
      {buddyTabs.map((section) => {
        const active = section === activeSection;
        return (
          <button key={section} type="button" aria-current={active ? 'page' : undefined} onClick={() => onNavigate(section)} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${active ? 'bg-[#f47712] text-white' : 'text-[#625b55] hover:bg-[#fff4e9] hover:text-[#dc6509]'}`}>
            {section}
            {Boolean(counts[section]) && <span className={`rounded-full px-2 py-0.5 text-[10px] ${active ? 'bg-white text-[#dc6509]' : 'bg-[#fff0dd] text-[#dc6509]'}`}>{counts[section]}</span>}
          </button>
        );
      })}
    </nav>
  );
}

interface SearchResult {
  key: string;
  section: SectionKey;
  title: string;
  /** Prefills the section's own search. */
  search: string;
}

async function searchEverything(search: string): Promise<SearchResult[]> {
  const params = { search, pageSize: 3 };
  const [travellers, buddies, requests, destinations, hotels] = await Promise.all([
    api.get<Page<Traveller>>('/travellers', params),
    api.get<Page<LocalBuddy>>('/buddies', params),
    api.get<Page<BuddyRequest>>('/requests', params),
    api.get<Page<Destination>>('/destinations', params),
    api.get<Page<Hotel>>('/hotels', params),
  ]);
  return [
    ...travellers.rows.map((row) => ({ key: row.uid, section: 'Travellers' as const, title: row.full_name, search: row.full_name })),
    ...buddies.rows.map((row) => ({ key: row.id, section: 'Local Buddies' as const, title: row.full_name, search: row.full_name })),
    ...requests.rows.map((row) => ({ key: row.id, section: 'Buddy Requests' as const, title: `${row.request_code} · ${row.destination_name}`, search: row.request_code })),
    ...destinations.rows.map((row) => ({ key: row.id, section: 'Destinations' as const, title: row.name, search: row.name })),
    ...hotels.rows.map((row) => ({ key: row.id, section: 'Hotels' as const, title: row.name, search: row.name })),
  ];
}

function GlobalSearch({ onNavigate }: { onNavigate: Navigate }) {
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const active = term.length >= 2;
  const { data, loading, error } = useAsync(term, () => (active ? searchEverything(term) : Promise.resolve([])));
  return (
    <div className="relative hidden w-full max-w-[420px] sm:block">
      <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8e8177]" />
      <input aria-label="Search everything" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setSearch(''); }} className="h-11 w-full rounded-full border border-[#eee4db] bg-white pl-11 pr-4 text-sm text-[#3d342d] outline-none placeholder:text-[#9c9086] focus:border-[#f1a265]" placeholder="Search users, destinations, or requests..." />
      {active && search.trim() && (
        <div className="absolute left-0 right-0 top-12 rounded-2xl border border-[#eadfd5] bg-white p-2 shadow-[0_18px_40px_rgba(54,34,20,0.14)]">
          {error ? <p className="px-3 py-3 text-xs text-[#b43e32]">{error}</p> : loading ? <p className="px-3 py-3 text-xs text-[#8b7f76]">Searching...</p> : !data?.length ? <p className="px-3 py-3 text-xs text-[#8b7f76]">No matches.</p> : data.map((result) => (
            <button type="button" key={result.key} onClick={() => { setSearch(''); onNavigate(result.section, result.search); }} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[#fff4ea]"><span className="truncate text-sm font-semibold text-[#40372f]">{result.title}</span><span className="shrink-0 text-[11px] text-[#94877d]">{result.section}</span></button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Topbar({ stats, onNavigate, onMenu, onSignOut, email }: { stats: AdminStats | null; onNavigate: Navigate; onMenu: () => void; onSignOut: () => Promise<void>; email: string }) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const pendingRequests = stats?.pendingRequests ?? 0;
  const pendingBuddies = stats?.pendingBuddies ?? 0;
  const activeSos = stats?.activeSos ?? 0;
  const total = activeSos + pendingRequests + pendingBuddies;
  const notifications: { section: SectionKey; text: string }[] = [];
  if (activeSos) notifications.push({ section: 'SOS & Emergency', text: `SOS alerts waiting for a response: ${activeSos}` });
  if (pendingRequests) notifications.push({ section: 'Buddy Requests', text: `Buddy requests waiting for a response: ${pendingRequests}` });
  if (pendingBuddies) notifications.push({ section: 'Local Buddies', text: `Local buddies awaiting verification: ${pendingBuddies}` });
  return <header className="sticky top-0 z-20 border-b border-[#eee5dc]/80 bg-[#fbf8f4]/90 px-4 py-4 backdrop-blur-xl sm:px-7 lg:px-9 xl:px-11"><div className="flex items-center justify-between gap-4"><div className="flex min-w-0 items-center gap-3"><button className="rounded-xl border border-[#eadfd5] bg-white p-2.5 text-[#4f4741] lg:hidden" onClick={onMenu}><Menu className="h-5 w-5" /></button><GlobalSearch onNavigate={onNavigate} /><div className="flex items-center gap-2 sm:hidden"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f47712] text-white"><TentTree className="h-5 w-5" /></div><span className="font-display text-lg font-bold">Travel Buddy</span></div></div><div className="flex items-center gap-3"><div className="relative"><button aria-label="Notifications" className="relative rounded-xl p-2.5 text-[#332a24] transition hover:bg-white" onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell className="h-5 w-5" strokeWidth={2.2} />{total > 0 && <span className="absolute right-1 top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#e0352e] px-1 text-[9px] font-bold text-white">{total > 99 ? '99+' : total}</span>}</button>{notificationsOpen && <div className="absolute right-0 top-12 w-[280px] rounded-2xl border border-[#eadfd5] bg-white p-3 shadow-[0_18px_40px_rgba(54,34,20,0.14)]"><div className="flex items-center justify-between px-2 pb-2"><p className="text-sm font-bold">Notifications</p></div>{notifications.length === 0 ? <p className="border-t border-[#f3ece6] px-2 py-3 text-xs text-[#665d56]">Nothing needs your attention.</p> : notifications.map(({ section, text }) => <button type="button" key={section} onClick={() => { setNotificationsOpen(false); onNavigate(section); }} className="block w-full border-t border-[#f3ece6] px-2 py-3 text-left text-xs text-[#665d56] hover:text-[#dc6509]">{text}</button>)}</div>}</div><div className="relative"><button className="flex items-center gap-2 rounded-xl p-1.5 pr-1 transition hover:bg-white" onClick={() => setAccountOpen(!accountOpen)}><div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fee1bd] text-[#b95108]"><UserRound className="h-5 w-5" /></div><span className="hidden text-sm font-bold text-[#2c2621] sm:block">Admin</span><ChevronDown className="hidden h-4 w-4 text-[#544a43] sm:block" /></button>{accountOpen && <div className="absolute right-0 top-12 w-[230px] rounded-2xl border border-[#eadfd5] bg-white p-3 shadow-[0_18px_40px_rgba(54,34,20,0.14)]"><p className="truncate px-2 py-2 text-xs text-[#847970]">{email}</p><button onClick={() => void onSignOut()} className="flex w-full items-center gap-2 rounded-xl px-2 py-2.5 text-sm font-semibold text-[#554b44] hover:bg-[#fff4ea]"><LogOut className="h-4 w-4" /> Sign out</button></div>}</div></div></div></header>;
}
