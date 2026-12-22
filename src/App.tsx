import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock3,
  Compass,
  FileText,
  Headphones,
  LayoutDashboard,
  LocateFixed,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Route,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TentTree,
  TrendingUp,
  UserCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { TravellerDetailsDrawer } from '@/components/TravellerDetailsDrawer';
import {
  computeBuddyPreferenceDistribution,
  fetchLiveAdminData,
  formatDuration,
  formatShortDate,
  type LiveAdminData,
  type PreferenceDimension,
  type TravellerProfile,
} from '@/lib/adminData';
import type { Session } from '@supabase/supabase-js';

type SectionKey =
  | 'Dashboard'
  | 'Travellers'
  | 'Local Buddies'
  | 'Buddy Requests'
  | 'Destinations'
  | 'Itinerary Management'
  | 'Bookings & Trips'
  | 'Live Trip Monitoring'
  | 'SOS & Emergency'
  | 'Reviews & Feedback'
  | 'Support Team'
  | 'Reports & Analytics'
  | 'Settings';

type NavItem = { label: SectionKey; icon: LucideIcon };

type AuthMode = 'signin' | 'signup';

type MapPosition = { lat: number; lng: number };
type GoogleSymbol = { path: number; fillColor: string; fillOpacity: number; scale: number; strokeColor: string; strokeWeight: number };
type GoogleMapInstance = { setCenter: (position: MapPosition) => void; setZoom: (zoom: number) => void };
type GoogleMarker = { addListener: (eventName: string, handler: () => void) => void };
type GoogleMapsApi = {
  maps: {
    Map: new (element: HTMLElement, options: { center: MapPosition; zoom: number; mapTypeControl: boolean; streetViewControl: boolean; fullscreenControl: boolean; zoomControl: boolean }) => GoogleMapInstance;
    Marker: new (options: { map: GoogleMapInstance; position: MapPosition; title: string; icon: GoogleSymbol }) => GoogleMarker;
    SymbolPath: { CIRCLE: number };
  };
};

declare global {
  interface Window {
    google?: GoogleMapsApi;
  }
}

const navigation: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Travellers', icon: Users },
  { label: 'Local Buddies', icon: UserCheck },
  { label: 'Buddy Requests', icon: UserRound },
  { label: 'Destinations', icon: MapPin },
  { label: 'Itinerary Management', icon: CalendarDays },
  { label: 'Bookings & Trips', icon: BookOpen },
  { label: 'Live Trip Monitoring', icon: Compass },
  { label: 'SOS & Emergency', icon: AlertTriangle },
  { label: 'Reviews & Feedback', icon: MessageSquare },
  { label: 'Support Team', icon: Headphones },
  { label: 'Reports & Analytics', icon: BarChart3 },
  { label: 'Settings', icon: Settings },
];

const statCards = [
  { label: 'Total Travellers', value: '12,480', change: '12%', positive: true, icon: Users, tone: 'orange' },
  { label: 'Verified Local Buddies', value: '892', change: '8%', positive: true, icon: UserCheck, tone: 'yellow' },
  { label: 'Total Trips', value: '3,256', change: '15%', positive: true, icon: MapPin, tone: 'peach' },
  { label: 'SOS Alerts', value: '24', change: '4%', positive: false, icon: ShieldCheck, tone: 'red' },
] as const;

const activityItems = [
  { title: 'New Traveller Registration', time: '2 min ago', status: 'New', color: 'orange', icon: Users },
  { title: 'Local Buddy Verification Approved', time: '5 min ago', status: 'Approved', color: 'green', icon: ShieldCheck },
  { title: 'SOS Alert Resolved', time: '12 min ago', status: 'Resolved', color: 'green', icon: AlertTriangle },
  { title: 'New Trip Booking – Vizag Tour', time: '15 min ago', status: 'Booking', color: 'yellow', icon: CalendarDays },
];

const destinations = [
  {
    name: 'Ramakrishna Beach',
    trips: '1,248 trips',
    growth: '18%',
    image: 'https://images.pexels.com/photos/27667777/pexels-photo-27667777.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    name: 'Simhachalam Temple',
    trips: '982 trips',
    growth: '14%',
    image: 'https://images.pexels.com/photos/32216145/pexels-photo-32216145.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    name: 'INS Kursura',
    trips: '740 trips',
    growth: '12%',
    image: 'https://images.pexels.com/photos/12763249/pexels-photo-12763249.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
];

const sectionDetails: Record<Exclude<SectionKey, 'Dashboard'>, { eyebrow: string; description: string; stats: [string, string, string][]; rows: [string, string, string][] }> = {
  Travellers: {
    eyebrow: 'People & profiles',
    description: 'Keep a close eye on traveller profiles, activity, and verification progress.',
    stats: [['12,480', 'Registered travellers', '+12% this month'], ['9,842', 'Active this month', '+8% this month'], ['1,284', 'New registrations', '+18% this month']],
    rows: [['Aarav Mehta', 'New Delhi · 4 trips', 'Active'], ['Meera Nair', 'Mumbai · 8 trips', 'Active'], ['Rohan Kapoor', 'Bengaluru · 2 trips', 'Review']],
  },
  'Local Buddies': {
    eyebrow: 'Community partners',
    description: 'Review your trusted local network and keep every buddy profile up to date.',
    stats: [['892', 'Verified buddies', '+8% this month'], ['74', 'Pending review', 'Needs attention'], ['96%', 'Response rate', '+3% this month']],
    rows: [['Ananya Rao', 'Visakhapatnam · Beach tours', 'Verified'], ['Karthik Sharma', 'Jaipur · Heritage', 'Verified'], ['Priya Das', 'Goa · Food & culture', 'Pending']],
  },
  'Buddy Requests': {
    eyebrow: 'Matching inbox',
    description: 'Route new traveller requests to the right local expert and track every response.',
    stats: [['186', 'Open requests', '-9% this week'], ['64', 'Matched today', '+16% today'], ['92%', 'Match success rate', '+5% this month']],
    rows: [['Beach & food in Vizag', 'Anika S. · 2 travellers', 'Waiting'], ['Old city walk', 'Kabir M. · 1 traveller', 'Matched'], ['Weekend in Goa', 'Sana P. · 3 travellers', 'Review']],
  },
  Destinations: {
    eyebrow: 'Places people love',
    description: 'Curate destinations and see which places are shaping the next great trip.',
    stats: [['146', 'Active destinations', '+12 this month'], ['3,256', 'Total trips', '+15% this month'], ['4.8/5', 'Average rating', '+0.2 this month']],
    rows: [['Ramakrishna Beach', 'Vizag · 1,248 trips', 'Trending'], ['Simhachalam Temple', 'Vizag · 982 trips', 'Popular'], ['INS Kursura', 'Vizag · 740 trips', 'Popular']],
  },
  'Itinerary Management': {
    eyebrow: 'Trip planning',
    description: 'Build thoughtful itineraries and make sure every trip detail is ready to go.',
    stats: [['284', 'Active itineraries', '+21% this month'], ['1,046', 'Stops planned', '+14% this month'], ['87%', 'Ready to travel', '+6% this month']],
    rows: [['Vizag coastal escape', '3 days · 12 stops', 'Published'], ['Golden triangle trail', '7 days · 24 stops', 'Draft'], ['Goa slow travel', '5 days · 16 stops', 'Published']],
  },
  'Bookings & Trips': {
    eyebrow: 'Travel operations',
    description: 'See bookings, schedules, and the health of every active trip from one place.',
    stats: [['3,256', 'Total trips', '+15% this month'], ['428', 'Upcoming trips', '+12% this month'], ['94%', 'Completion rate', '+2% this month']],
    rows: [['Vizag coastal escape', 'Starts tomorrow · 6 travellers', 'Confirmed'], ['Temple & textile trail', 'Starts Friday · 4 travellers', 'Confirmed'], ['Konkan weekend', 'Starts 24 Dec · 2 travellers', 'Pending']],
  },
  'Live Trip Monitoring': {
    eyebrow: 'On the road now',
    description: 'Monitor active journeys and step in quickly when travellers need support.',
    stats: [['86', 'Trips in progress', '+11% today'], ['98%', 'Safe check-ins', '+1% today'], ['3', 'Needs attention', 'Review now']],
    rows: [['Vizag coastal escape', 'Ramakrishna Beach · 6 travellers', 'On track'], ['Andaman highlights', 'Port Blair · 3 travellers', 'On track'], ['Old Goa walk', 'Panaji · 2 travellers', 'Check-in due']],
  },
  'SOS & Emergency': {
    eyebrow: 'Safety center',
    description: 'Resolve safety alerts with clarity and keep a calm record of every response.',
    stats: [['24', 'SOS alerts', '-4% this month'], ['22', 'Resolved', '92% resolution'], ['2', 'Under review', 'Needs attention']],
    rows: [['SOS-2048', 'Medical assistance · Goa', 'Resolved'], ['SOS-2047', 'Lost item · Vizag', 'Resolved'], ['SOS-2046', 'Late check-in · Jaipur', 'Review']],
  },
  'Reviews & Feedback': {
    eyebrow: 'Voice of the community',
    description: 'Spot patterns in traveller feedback and celebrate the experiences people remember.',
    stats: [['4.8/5', 'Average rating', '+0.2 this month'], ['342', 'New reviews', '+18% this month'], ['96%', 'Would recommend', '+3% this month']],
    rows: [['“Wonderful local guide”', 'Ramakrishna Beach · 5 stars', 'Positive'], ['“Smooth from start to finish”', 'Vizag tour · 5 stars', 'Positive'], ['“Could use more detail”', 'Goa trail · 3 stars', 'Review']],
  },
  'Support Team': {
    eyebrow: 'People behind the help',
    description: 'Balance the support queue and help your team keep response times feeling effortless.',
    stats: [['18', 'Team members', '+2 this month'], ['42', 'Open conversations', '-12% today'], ['7m', 'Average response', '-2m this month']],
    rows: [['General travel help', '12 open conversations', 'Assigned'], ['Buddy verification', '8 open conversations', 'Assigned'], ['Trip changes', '22 open conversations', 'Busy']],
  },
  'Reports & Analytics': {
    eyebrow: 'Signals & insights',
    description: 'Turn platform activity into a clear view of what is working and what comes next.',
    stats: [['12.4k', 'Monthly active users', '+12% this month'], ['3.2k', 'Trips completed', '+15% this month'], ['₹48.6L', 'Gross booking value', '+19% this month']],
    rows: [['Traveller growth', 'Weekly active users', '+12%'], ['Trip conversion', 'Requests to bookings', '+8%'], ['Buddy performance', 'Average rating', '4.8 / 5']],
  },
  Settings: {
    eyebrow: 'Workspace controls',
    description: 'Manage workspace preferences, notifications, and the details of your admin profile.',
    stats: [['12', 'Active team members', 'All protected'], ['4', 'Notification rules', 'Up to date'], ['100%', 'Account security', 'Healthy']],
    rows: [['Workspace profile', 'Travel Buddy admin panel', 'Configured'], ['Notifications', 'Email & in-app alerts', 'Configured'], ['Security', 'Password & sessions', 'Healthy']],
  },
};

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<SectionKey>('Dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [liveData, setLiveData] = useState<LiveAdminData>({ profiles: [], preferences: [], travelPlans: [] });
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');

  const isLive = Boolean(session && supabase);
  const isAdmin = session?.user.app_metadata?.role === 'admin';

  const refreshLiveData = useCallback(async () => {
    if (!supabase || !session) return;
    setDataLoading(true);
    setDataError('');
    try {
      const next = await fetchLiveAdminData();
      setLiveData(next);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load Supabase data.');
    } finally {
      setDataLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session && supabase) {
      void refreshLiveData();
    } else {
      setLiveData({ profiles: [], preferences: [], travelPlans: [] });
      setDataError('');
    }
  }, [session, refreshLiveData]);

  useEffect(() => {
    let mounted = true;

    if (!supabase) {
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setAuthLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async (): Promise<void> => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setDemoMode(false);
    setActiveSection('Dashboard');
  };

  if (authLoading) {
    return <LoadingScreen />;
  }

  if (!session && !demoMode) {
    return <AuthScreen onDemoMode={() => setDemoMode(true)} />;
  }

  return (
    <div className="min-h-screen bg-[#fbf8f4] text-[#1d1a17]">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-[#fff0dd] blur-3xl opacity-70" />
        <div className="absolute right-0 top-0 h-96 w-[36rem] bg-[radial-gradient(ellipse_at_top_right,_#fff0d8_0%,_transparent_68%)]" />
      </div>
      <Sidebar activeSection={activeSection} setActiveSection={setActiveSection} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="relative lg:pl-[250px]">
        <Topbar onMenu={() => setSidebarOpen(true)} onSignOut={handleSignOut} email={session?.user.email ?? 'preview@travelbuddy.app'} />
        <main className="px-4 pb-10 pt-5 sm:px-7 lg:px-9 xl:px-11">
          {activeSection === 'Dashboard' ? (
            <Dashboard isLive={isLive} isAdmin={isAdmin} liveData={liveData} dataLoading={dataLoading} dataError={dataError} onRefresh={refreshLiveData} />
          ) : activeSection === 'Live Trip Monitoring' ? (
            <LiveTripMonitoringView />
          ) : (
            <SectionView section={activeSection} isLive={isLive} isAdmin={isAdmin} liveData={liveData} dataLoading={dataLoading} dataError={dataError} onRefresh={refreshLiveData} />
          )}
        </main>
      </div>
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf8f4]">
      <div className="flex items-center gap-3 text-sm font-semibold text-[#6e665f]"><span className="h-3 w-3 animate-pulse rounded-full bg-[#f36d0b]" /> Loading Travel Buddy...</div>
    </div>
  );
}

function AuthScreen({ onDemoMode }: { onDemoMode: () => void }) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    if (!supabase) {
      setError('Sign-in is temporarily unavailable because the account service is not connected.');
      setLoading(false);
      return;
    }

    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });

    if (result.error) {
      setError(result.error.message);
    } else if (mode === 'signup' && !result.data.session) {
      setMessage('Your account is ready. Check your inbox to confirm your email, then sign in.');
      setMode('signin');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#fbf8f4] px-5 py-8 text-[#1d1a17] sm:px-8 lg:px-12">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1320px] overflow-hidden rounded-[34px] border border-[#eadfd5] bg-white shadow-[0_30px_90px_rgba(68,42,17,0.12)] lg:grid-cols-[1.05fr_0.95fr]">
        <div className="relative hidden overflow-hidden bg-[#fff2df] p-12 lg:flex lg:flex-col lg:justify-between xl:p-16">
          <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full border-[38px] border-[#f7a33c]/20" />
          <div className="absolute -bottom-32 -left-10 h-80 w-80 rounded-full bg-[#f5801a]/10 blur-2xl" />
          <BrandMark dark />
          <div className="relative max-w-[460px]">
            <p className="mb-5 text-xs font-bold uppercase tracking-[0.24em] text-[#db6c0b]">Explore India. Travel safely.</p>
            <h1 className="max-w-[440px] font-display text-6xl font-bold leading-[0.98] tracking-[-0.045em] text-[#231c17]">Every journey deserves a trusted companion.</h1>
            <p className="mt-7 max-w-[390px] text-base leading-7 text-[#786b60]">A calm command center for the people, places, and moments that make Travel Buddy special.</p>
          </div>
          <div className="relative flex items-center gap-3 text-sm font-medium text-[#826b58]"><Sparkles className="h-4 w-4 text-[#ef720e]" /> Good trips start with good people.</div>
        </div>
        <div className="flex items-center justify-center px-6 py-12 sm:px-12 lg:px-16 xl:px-24">
          <div className="w-full max-w-[390px]">
            <div className="mb-11 lg:hidden"><BrandMark dark /></div>
            <div className="mb-9">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#ee720e]">Admin workspace</p>
              <h2 className="font-display text-4xl font-bold tracking-[-0.035em] text-[#251e19]">{mode === 'signin' ? 'Welcome back.' : 'Create your access.'}</h2>
              <p className="mt-3 text-sm leading-6 text-[#81766e]">{mode === 'signin' ? 'Sign in to see what is happening across Travel Buddy.' : 'Set up your admin account to start managing your travel community.'}</p>
            </div>
            {!supabase && <div className="mb-5 rounded-xl bg-[#fff5e8] px-4 py-3 text-sm font-medium leading-5 text-[#99601d]"><p>Account sign-in is not connected in this preview.</p><button className="mt-2 font-bold text-[#d4650b] underline-offset-2 hover:underline" onClick={onDemoMode} type="button">Continue with preview account</button></div>}
            <form className="space-y-5" onSubmit={handleSubmit}>
              {mode === 'signup' && <Field label="Full name" value={name} onChange={setName} placeholder="Admin name" type="text" />}
              <Field label="Email address" value={email} onChange={setEmail} placeholder="you@travelbuddy.com" type="email" />
              <Field label="Password" value={password} onChange={setPassword} placeholder="At least 6 characters" type="password" />
              {error && <p className="rounded-xl bg-[#fff0ee] px-4 py-3 text-sm font-medium leading-5 text-[#b43e32]">{error}</p>}
              {message && <p className="rounded-xl bg-[#edf8ee] px-4 py-3 text-sm font-medium leading-5 text-[#35783d]">{message}</p>}
              <button disabled={loading} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#f47712] text-sm font-bold text-white shadow-[0_12px_24px_rgba(244,119,18,0.22)] transition hover:bg-[#dd6509] disabled:cursor-not-allowed disabled:opacity-60" type="submit">
                {loading ? 'Please wait...' : mode === 'signin' ? 'Enter dashboard' : 'Create admin account'}
                {!loading && <ArrowUpRight className="h-4 w-4" />}
              </button>
            </form>
            <div className="mt-8 flex items-center justify-between border-t border-[#eee5dc] pt-6 text-sm">
              <span className="text-[#857970]">{mode === 'signin' ? 'New to Travel Buddy?' : 'Already have access?'}</span>
              <button className="font-bold text-[#dc6509] hover:text-[#b84f03]" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setMessage(''); }} type="button">{mode === 'signin' ? 'Create account' : 'Sign in'}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type: string }) {
  return <label className="block"><span className="mb-2 block text-xs font-bold uppercase tracking-[0.13em] text-[#665c54]">{label}</span><input required value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type={type} className="h-13 w-full rounded-2xl border border-[#e7ded6] bg-[#fdfbf9] px-4 text-sm text-[#221d19] outline-none transition placeholder:text-[#b4aaa1] focus:border-[#f28a32] focus:ring-4 focus:ring-[#f28a32]/10" /></label>;
}

function BrandMark({ dark = false }: { dark?: boolean }) {
  return <div className="flex items-center gap-3"><div className="relative flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#f47712] text-white shadow-[0_8px_18px_rgba(244,119,18,0.22)]"><TentTree className="h-6 w-6" strokeWidth={2.5} /></div><div><p className={`font-display text-[20px] font-bold leading-none tracking-[-0.035em] ${dark ? 'text-[#2a211b]' : 'text-white'}`}>Travel Buddy</p><p className={`mt-1 text-[10px] font-semibold tracking-[0.03em] ${dark ? 'text-[#8c7360]' : 'text-white/75'}`}>Explore India. Travel Safely.</p></div></div>;
}

function Sidebar({ activeSection, setActiveSection, open, onClose }: { activeSection: SectionKey; setActiveSection: (section: SectionKey) => void; open: boolean; onClose: () => void }) {
  return <>
    {open && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-[#1d1712]/35 backdrop-blur-sm lg:hidden" onClick={onClose} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col border-r border-[#eee4db] bg-white px-4 py-5 transition-transform duration-300 lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center justify-between px-2"><BrandMark dark /><button className="rounded-lg p-2 text-[#847971] hover:bg-[#fbf4ed] lg:hidden" onClick={onClose}><X className="h-5 w-5" /></button></div>
      <div className="my-6 h-px bg-[#f1e8e0]" />
      <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
        {navigation.map(({ label, icon: Icon }) => <button key={label} onClick={() => { setActiveSection(label); onClose(); }} className={`group flex w-full items-center gap-3 rounded-xl px-3 py-[11px] text-left text-[13px] font-semibold transition ${activeSection === label ? 'bg-[#ff7714] text-white shadow-[0_8px_18px_rgba(242,106,9,0.18)]' : 'text-[#625b55] hover:bg-[#fff4e9] hover:text-[#dc6509]'}`}><Icon className={`h-[17px] w-[17px] shrink-0 ${activeSection === label ? 'text-white' : 'text-[#756b63] group-hover:text-[#dc6509]'}`} strokeWidth={activeSection === label ? 2.6 : 2} /><span>{label}</span>{label === 'SOS & Emergency' && <span className={`ml-auto h-2 w-2 rounded-full ${activeSection === label ? 'bg-white' : 'bg-[#ef6d3c]'}`} />}</button>)}
      </nav>
      <div className="mt-5 overflow-hidden rounded-2xl bg-[#fff0d7] p-4"><div className="flex items-center gap-2 text-[#2f251e]"><Compass className="h-4 w-4 text-[#e96d0b]" /><span className="text-xs font-bold">Travel Buddy</span></div><p className="mt-1 text-[11px] text-[#846c59]">Admin Panel</p><p className="mt-2 text-[11px] font-bold text-[#e96b0b]">v1.0.0</p></div>
    </aside>
  </>;
}

function Topbar({ onMenu, onSignOut, email }: { onMenu: () => void; onSignOut: () => Promise<void>; email: string }) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  return <header className="sticky top-0 z-20 border-b border-[#eee5dc]/80 bg-[#fbf8f4]/90 px-4 py-4 backdrop-blur-xl sm:px-7 lg:px-9 xl:px-11"><div className="flex items-center justify-between gap-4"><div className="flex min-w-0 items-center gap-3"><button className="rounded-xl border border-[#eadfd5] bg-white p-2.5 text-[#4f4741] lg:hidden" onClick={onMenu}><Menu className="h-5 w-5" /></button><div className="relative hidden w-full max-w-[420px] sm:block"><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8e8177]" /><input className="h-11 w-full rounded-full border border-[#eee4db] bg-white pl-11 pr-4 text-sm text-[#3d342d] outline-none placeholder:text-[#9c9086] focus:border-[#f1a265]" placeholder="Search users, destinations, or requests..." /></div><div className="flex items-center gap-2 sm:hidden"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f47712] text-white"><TentTree className="h-5 w-5" /></div><span className="font-display text-lg font-bold">Travel Buddy</span></div></div><div className="flex items-center gap-3"><div className="relative"><button aria-label="Notifications" className="relative rounded-xl p-2.5 text-[#332a24] transition hover:bg-white" onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell className="h-5 w-5" strokeWidth={2.2} /><span className="absolute right-1 top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#e0352e] px-1 text-[9px] font-bold text-white">3</span></button>{notificationsOpen && <div className="absolute right-0 top-12 w-[280px] rounded-2xl border border-[#eadfd5] bg-white p-3 shadow-[0_18px_40px_rgba(54,34,20,0.14)]"><div className="flex items-center justify-between px-2 pb-2"><p className="text-sm font-bold">Notifications</p><span className="rounded-full bg-[#fff0dd] px-2 py-1 text-[10px] font-bold text-[#dc6509]">3 new</span></div>{['New buddy request received', 'Trip check-in is due soon', 'Weekly report is ready'].map((item) => <div className="border-t border-[#f3ece6] px-2 py-3 text-xs text-[#665d56]" key={item}>{item}</div>)}</div>}</div><div className="relative"><button className="flex items-center gap-2 rounded-xl p-1.5 pr-1 transition hover:bg-white" onClick={() => setAccountOpen(!accountOpen)}><div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fee1bd] text-[#b95108]"><UserRound className="h-5 w-5" /></div><span className="hidden text-sm font-bold text-[#2c2621] sm:block">Admin</span><ChevronDown className="hidden h-4 w-4 text-[#544a43] sm:block" /></button>{accountOpen && <div className="absolute right-0 top-12 w-[230px] rounded-2xl border border-[#eadfd5] bg-white p-3 shadow-[0_18px_40px_rgba(54,34,20,0.14)]"><p className="truncate px-2 py-2 text-xs text-[#847970]">{email}</p><button onClick={() => void onSignOut()} className="flex w-full items-center gap-2 rounded-xl px-2 py-2.5 text-sm font-semibold text-[#554b44] hover:bg-[#fff4ea]"><LogOut className="h-4 w-4" /> Sign out</button></div>}</div></div></div></header>;
}

function Dashboard({ isLive, isAdmin, liveData, dataLoading, dataError, onRefresh }: { isLive: boolean; isAdmin: boolean; liveData: LiveAdminData; dataLoading: boolean; dataError: string; onRefresh: () => Promise<void> }) {
  const [range, setRange] = useState('Last 30 Days');
  const [chartMode, setChartMode] = useState('Trips');
  const cards = isLive
    ? [
        { label: 'Total Travellers', value: String(liveData.profiles.length), change: 'Live', positive: true, icon: Users, tone: 'orange' },
        { label: 'Buddy Preferences', value: String(liveData.preferences.length), change: 'Live', positive: true, icon: UserCheck, tone: 'yellow' },
        { label: 'Travel Plans', value: String(liveData.travelPlans.length), change: 'Live', positive: true, icon: MapPin, tone: 'peach' },
        { label: 'SOS Alerts', value: '—', change: 'Pending', positive: true, icon: ShieldCheck, tone: 'red' },
      ]
    : statCards;
  return <>
    <div className="relative mb-6 flex flex-col justify-between gap-5 overflow-hidden rounded-[26px] border border-[#f0e2d5] bg-[#fff3e4] px-5 py-6 sm:px-7 md:flex-row md:items-center lg:px-9"><div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f8b25b]/25 blur-3xl" /><div className="absolute right-28 -bottom-32 h-64 w-64 rounded-full border-[30px] border-[#f7c57d]/20" /><div className="relative"><p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#df6c0c]">Overview</p><h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.045em] text-[#211a15] sm:text-[40px]">Dashboard</h1><p className="mt-2 text-sm text-[#73675d]">Welcome back, Admin! Here&apos;s what&apos;s happening with Travel Buddy.</p>{isLive && <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#7b5330]"><span className="h-2 w-2 rounded-full bg-[#269443]" />{isAdmin ? 'Connected to Supabase · Admin access' : 'Connected to Supabase · Own rows only (RLS)'}</p>}</div><div className="relative flex flex-wrap items-center gap-2">{isLive && <button disabled={dataLoading} onClick={() => void onRefresh()} className="flex items-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-3 text-sm font-semibold text-[#3e342b] shadow-sm transition hover:border-[#f39a4c] disabled:opacity-60"><RefreshCw className={`h-4 w-4 text-[#e9700d] ${dataLoading ? 'animate-spin' : ''}`} /> Refresh</button>}<button className="flex items-center gap-3 rounded-xl border border-[#edd8c4] bg-white px-4 py-3 text-sm font-semibold text-[#3e342b] shadow-sm transition hover:border-[#f39a4c]" onClick={() => setRange(range === 'Last 30 Days' ? 'This Quarter' : 'Last 30 Days')}><CalendarDays className="h-4 w-4 text-[#e9700d]" /> {range}<ChevronDown className="h-4 w-4 text-[#74685e]" /></button></div></div>
    {isLive && dataError && <div className="mb-5 rounded-xl border border-[#f5c8c2] bg-[#fff0ee] px-4 py-3 text-sm font-medium text-[#b43e32]">{dataError}</div>}
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, change, positive, icon: Icon, tone }) => <StatCard key={label} label={label} value={value} change={change} positive={positive} icon={Icon} tone={tone} />)}</section>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]"><AnalyticsCard chartMode={chartMode} setChartMode={setChartMode} /><DistributionCard isLive={isLive} preferences={liveData.preferences} /></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_1fr]"><ActivityCard isLive={isLive} liveData={liveData} /><DestinationsCard /></div>
  </>;
}

function StatCard({ label, value, change, positive, icon: Icon, tone }: { label: string; value: string; change: string; positive: boolean; icon: LucideIcon; tone: string }) {
  return <div className="group relative overflow-hidden rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(64,41,21,0.08)]"><div className={`absolute -right-7 -top-8 h-24 w-24 rounded-full opacity-60 ${tone === 'orange' ? 'bg-[#ffe1b7]' : tone === 'yellow' ? 'bg-[#fff0ba]' : tone === 'peach' ? 'bg-[#ffe6cb]' : 'bg-[#ffe1df]'}`} /><div className="relative flex items-start justify-between"><div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tone === 'red' ? 'bg-[#fff0ed] text-[#ef5d35]' : 'bg-[#fff0de] text-[#ef780d]'}`}><Icon className="h-6 w-6" strokeWidth={2.2} /></div><span className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold ${positive ? 'bg-[#edf9ed] text-[#269443]' : 'bg-[#fff0ed] text-[#dc4436]'}`}>{positive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{change}</span></div><div className="relative mt-5"><p className="font-display text-[30px] font-bold leading-none tracking-[-0.04em] text-[#211c18]">{value}</p><p className="mt-2 text-xs font-medium text-[#82766c]">{label}</p></div><div className="mt-4 flex items-end gap-[3px] opacity-70">{[15, 9, 12, 8, 14, 10, 18, 12, 22, 16, 28, 21, 34, 26, 39].map((height, index) => <span key={index} className={`h-[${height}px] min-h-[8px] flex-1 rounded-full ${positive ? 'bg-[#f6b067]' : 'bg-[#f38b72]'}`} style={{ height: `${height}px` }} />)}</div></div>;
}

function AnalyticsCard({ chartMode, setChartMode }: { chartMode: string; setChartMode: (mode: string) => void }) {
  const points = chartMode === 'Users' ? '0,132 70,112 140,116 210,88 280,100 350,69 420,77 490,45 560,52 630,31' : chartMode === 'Revenue' ? '0,144 70,126 140,133 210,90 280,102 350,74 420,82 490,42 560,59 630,20' : '0,140 70,121 140,98 210,110 280,65 350,78 420,45 490,68 560,48 630,18';
  return <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><TrendingUp className="h-5 w-5" /></div><div><h2 className="font-display text-lg font-bold tracking-[-0.025em]">Platform Analytics</h2><p className="mt-0.5 text-xs text-[#92867c]">Performance overview</p></div></div><div className="flex rounded-full bg-[#faf6f1] p-1">{['Trips', 'Users', 'Revenue'].map((mode) => <button key={mode} onClick={() => setChartMode(mode)} className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${chartMode === mode ? 'bg-[#f47712] text-white shadow-sm' : 'text-[#756b63] hover:text-[#dc6509]'}`}>{mode}</button>)}</div></div><div className="mt-6 overflow-hidden"><div className="relative h-[190px] min-w-[620px] pl-8"><div className="absolute inset-x-8 top-0 bottom-7 flex flex-col justify-between text-[10px] text-[#847970]"><span>4k</span><span>3k</span><span>2k</span><span>1k</span><span>0</span></div><svg className="absolute inset-0 h-[164px] w-full overflow-visible" viewBox="0 0 650 164" preserveAspectRatio="none"><defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#f59a4b" stopOpacity=".32" /><stop offset="100%" stopColor="#f59a4b" stopOpacity=".02" /></linearGradient></defs>{[9, 42, 75, 108, 141].map((y) => <line key={y} x1="38" x2="645" y1={y} y2={y} stroke="#f0e8e0" strokeWidth="1" />)}<polygon points={`${points} 630,145 0,145`} fill="url(#areaFill)" /><polyline points={points} fill="none" stroke="#ee7412" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />{points.split(' ').map((point) => { const [cx, cy] = point.split(','); return <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4" fill="#ee7412" stroke="white" strokeWidth="2" />; })}</svg><div className="absolute inset-x-8 bottom-0 flex justify-between text-[10px] font-medium text-[#625950]"><span>Week 1</span><span>Week 2</span><span>Week 3</span><span>Week 4</span></div><div className="absolute left-[62%] top-0 rounded-lg bg-[#2a211c] px-3 py-2 text-[11px] font-bold text-white shadow-lg"><span>{chartMode === 'Trips' ? '3,250' : chartMode === 'Users' ? '2,910' : '₹3.2L'}</span> {chartMode}<span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#2a211c]" /></div></div></div></div>;
}

function DistributionCard({ isLive, preferences }: { isLive: boolean; preferences: LiveAdminData['preferences'] }) {
  const [dimension, setDimension] = useState<PreferenceDimension>('gender');

  const demoSlices = [
    { label: 'Family Trips', count: 40, percentage: 40, color: '#ef6908' },
    { label: 'Solo Trips', count: 32, percentage: 32, color: '#f5a623' },
    { label: 'Group Trips', count: 18, percentage: 18, color: '#f8d596' },
    { label: 'Others', count: 10, percentage: 10, color: '#dededc' },
  ];

  const liveDistribution = computeBuddyPreferenceDistribution(preferences, dimension);
  const slices = isLive ? liveDistribution.slices : demoSlices;
  const total = isLive ? liveDistribution.total : 100;
  const conicGradient = isLive
    ? liveDistribution.conicGradient
    : 'conic-gradient(#ef6908 0 40%, #f5a623 40% 72%, #f8d596 72% 90%, #dededc 90% 100%)';

  const centerSubLabel = !isLive
    ? 'Total Trips'
    : total === 0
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
            <h2 className="font-display text-lg font-bold tracking-[-0.025em]">{isLive ? 'Buddy Preference Distribution' : 'Trip Type Distribution'}</h2>
            <p className="mt-0.5 text-xs text-[#92867c]">{isLive ? `Live from buddy_preferences · by ${dimension}` : "This month's trip mix"}</p>
          </div>
        </div>
        {isLive && (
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
        )}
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
                {isLive && <span className="text-[10px] text-[#9b8f85]">({count})</span>}
                <strong className="min-w-[34px] text-right text-[#302923]">{percentage}%</strong>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function ActivityCard({ isLive, liveData }: { isLive: boolean; liveData: LiveAdminData }) {
  const liveItems = [
    ...liveData.profiles.map((profile) => ({
      title: `Traveller profile: ${profile.full_name}`,
      time: formatShortDate(profile.created_at),
      status: 'Profile',
      color: 'orange' as const,
      icon: Users,
    })),
    ...liveData.travelPlans.map((plan) => ({
      title: `Travel plan (${formatDuration(plan.duration)})`,
      time: formatShortDate(plan.created_at),
      status: plan.flexible_dates ? 'Flexible' : 'Planned',
      color: 'yellow' as const,
      icon: CalendarDays,
    })),
  ].slice(0, 6);
  const items = isLive ? liveItems : activityItems;
  return <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><Clock3 className="h-5 w-5" /></div><h2 className="font-display text-lg font-bold tracking-[-0.025em]">Recent Activities</h2></div><button className="flex items-center gap-1 text-xs font-bold text-[#dc6509] hover:text-[#b84f03]">View All <ArrowUpRight className="h-3.5 w-3.5" /></button></div><div>{items.length === 0 ? <p className="py-6 text-center text-xs text-[#8b7f76]">No Supabase activity yet.</p> : items.map(({ title, time, status, color, icon: Icon }, index) => <div key={`${title}-${index}`} className="flex items-center gap-3 border-t border-[#f3ece6] py-3.5 first:border-t-0"><div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${color === 'green' ? 'bg-[#edf9ed] text-[#37a04a]' : color === 'yellow' ? 'bg-[#fff6df] text-[#ec9b20]' : 'bg-[#fff0dd] text-[#ed720c]'}`}><Icon className="h-4 w-4" /></div><p className="min-w-0 flex-1 truncate text-xs font-semibold text-[#413831]">{title}</p><span className="hidden text-[11px] text-[#94887e] sm:block">{time}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${color === 'green' ? 'bg-[#edf9ed] text-[#318a3d]' : color === 'yellow' ? 'bg-[#fff4dd] text-[#cc7f12]' : 'bg-[#fff0dd] text-[#df6a0a]'}`}>{status}</span></div>)}</div></div>;
}

function DestinationsCard() {
  return <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ed720c]"><MapPin className="h-5 w-5" /></div><h2 className="font-display text-lg font-bold tracking-[-0.025em]">Top Destinations</h2></div><button className="flex items-center gap-1 text-xs font-bold text-[#dc6509] hover:text-[#b84f03]">View All <ArrowUpRight className="h-3.5 w-3.5" /></button></div><div className="grid grid-cols-3 gap-2.5">{destinations.map(({ name, trips, growth, image }) => <div className="min-w-0" key={name}><img src={image} alt={name} className="h-[72px] w-full rounded-lg object-cover sm:h-[86px]" /><p className="mt-2 truncate text-[11px] font-bold text-[#40372f]">{name}</p><div className="mt-1 flex items-center justify-between gap-1"><span className="text-[10px] text-[#8b7f76]">{trips}</span><span className="flex items-center text-[10px] font-bold text-[#e04b2f]"><ArrowUpRight className="h-3 w-3" />{growth}</span></div></div>)}</div></div>;
}

const monitoredTrips = [
  { name: 'Vizag Coastal Escape', area: 'Ramakrishna Beach', people: '6 travellers', status: 'On track', eta: '12 min ago', color: '#f47712', position: { lat: 17.7141, lng: 83.3236 } },
  { name: 'Andaman Highlights', area: 'Port Blair', people: '3 travellers', status: 'On track', eta: '8 min ago', color: '#37a04a', position: { lat: 11.6234, lng: 92.7265 } },
  { name: 'Old Goa Walk', area: 'Panaji', people: '2 travellers', status: 'Check-in due', eta: 'Due now', color: '#e5a125', position: { lat: 15.4909, lng: 73.8278 } },
];

function loadGoogleMaps(apiKey: string): Promise<GoogleMapsApi> {
  if (window.google?.maps) {
    return Promise.resolve(window.google);
  }

  const existingScript = document.querySelector<HTMLScriptElement>('#google-maps-script');
  if (existingScript) {
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Google Maps timed out.')), 10000);
      existingScript.addEventListener('load', () => {
        window.clearTimeout(timeout);
        if (window.google?.maps) resolve(window.google);
        else reject(new Error('Google Maps did not load.'));
      }, { once: true });
      existingScript.addEventListener('error', () => {
        window.clearTimeout(timeout);
        reject(new Error('Google Maps failed to load.'));
      }, { once: true });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = 'google-maps-script';
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google);
      else reject(new Error('Google Maps did not load.'));
    };
    script.onerror = () => reject(new Error('Google Maps failed to load.'));
    document.head.appendChild(script);
  });
}

function LiveTripMonitoringView() {
  const mapElement = useRef<HTMLDivElement | null>(null);
  const [mapStatus, setMapStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [selectedTrip, setSelectedTrip] = useState(monitoredTrips[0]);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  useEffect(() => {
    if (!apiKey || !mapElement.current) {
      setMapStatus('missing');
      return;
    }

    let cancelled = false;
    loadGoogleMaps(apiKey).then((googleMaps) => {
      if (cancelled || !mapElement.current) return;
      const map = new googleMaps.maps.Map(mapElement.current, {
        center: { lat: 17.6868, lng: 83.2185 },
        zoom: 5,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: true,
      });
      monitoredTrips.forEach((trip) => {
        const marker = new googleMaps.maps.Marker({
          map,
          position: trip.position,
          title: trip.name,
          icon: { path: googleMaps.maps.SymbolPath.CIRCLE, fillColor: trip.color, fillOpacity: 1, scale: 9, strokeColor: '#ffffff', strokeWeight: 3 },
        });
        marker.addListener('click', () => setSelectedTrip(trip));
      });
      setMapStatus('ready');
    }).catch(() => {
      if (!cancelled) setMapStatus('error');
    });

    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  return <div><div className="relative mb-6 overflow-hidden rounded-[26px] border border-[#f0e2d5] bg-[#fff3e4] px-5 py-7 sm:px-8 lg:px-10"><div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f8b25b]/25 blur-3xl" /><div className="relative"><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#df6c0c]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#ef5d35]" /> Live operations</p><div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.045em] text-[#211a15] sm:text-[40px]">Live Trip Monitoring</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#73675d]">Follow active journeys in real time and step in quickly when a traveller needs support.</p></div><button className="flex w-fit items-center gap-2 rounded-xl bg-[#f47712] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#db650b]"><LocateFixed className="h-4 w-4" /> Center all trips</button></div></div></div><div className="grid gap-4 md:grid-cols-3"><SectionStat value="86" label="Trips in progress" change="+11% today" /><SectionStat value="98%" label="Safe check-ins" change="+1% today" /><SectionStat value="3" label="Needs attention" change="Review now" /></div><div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_0.85fr]"><div className="rounded-2xl border border-[#eee5dc] bg-white p-4 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-5"><div className="mb-4 flex items-center justify-between gap-3"><div><div className="flex items-center gap-2"><Radio className="h-4 w-4 text-[#e36c0c]" /><h2 className="font-display text-lg font-bold">Live route map</h2></div><p className="mt-1 text-xs text-[#92867c]">{mapStatus === 'ready' ? 'Updates as travellers check in.' : 'Trip positions across India.'}</p></div><span className="flex items-center gap-2 rounded-full bg-[#edf9ed] px-3 py-1.5 text-[10px] font-bold text-[#318a3d]"><span className="h-1.5 w-1.5 rounded-full bg-[#37a04a]" /> Live</span></div><div className="relative min-h-[390px] overflow-hidden rounded-xl bg-[#f3ede6]"><div ref={mapElement} className="absolute inset-0" />{mapStatus !== 'ready' && <div className="absolute inset-0 z-10 flex items-center justify-center bg-[radial-gradient(circle_at_30%_30%,_#fff9f0_0%,_#f5e8d8_45%,_#e9d8c3_100%)] p-6 text-center"><div className="max-w-[300px]"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#ed720c] shadow-sm"><MapPin className="h-6 w-6" /></div><h3 className="mt-4 font-display text-lg font-bold text-[#3a2d24]">{mapStatus === 'missing' ? 'Map connection pending' : 'Map could not load'}</h3><p className="mt-2 text-xs leading-5 text-[#74675c]">{mapStatus === 'missing' ? 'The live trip list is ready while Google Maps finishes connecting.' : 'The trip list remains available while the map connection is retried.'}</p></div></div>}</div><div className="mt-4 flex flex-wrap gap-3 text-[11px] font-semibold text-[#756960]"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#f47712]" /> Active route</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#37a04a]" /> Safe check-in</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#e5a125]" /> Check-in due</span></div></div><div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)]"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-display text-lg font-bold">Active trips</h2><p className="mt-1 text-xs text-[#92867c]">{monitoredTrips.length} routes being watched</p></div><Route className="h-5 w-5 text-[#ed720c]" /></div><div className="space-y-2">{monitoredTrips.map((trip) => <button key={trip.name} onClick={() => setSelectedTrip(trip)} className={`w-full rounded-xl border p-3 text-left transition ${selectedTrip.name === trip.name ? 'border-[#f2a15f] bg-[#fff7ee]' : 'border-[#f1e8e0] hover:border-[#f2c49e]'}`}><div className="flex items-start gap-3"><span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: trip.color }} /><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-[#40372f]">{trip.name}</p><p className="mt-1 truncate text-[11px] text-[#8f8278]">{trip.area} · {trip.people}</p></div><span className="text-[10px] font-bold text-[#7a6d63]">{trip.eta}</span></div><div className="mt-3 flex items-center justify-between border-t border-[#f2e8df] pt-2.5"><span className={`text-[10px] font-bold ${trip.status === 'Check-in due' ? 'text-[#c48212]' : 'text-[#319044]'}`}>{trip.status}</span><span className="text-[10px] font-bold text-[#dc6509]">View route</span></div></button>)}</div><div className="mt-5 rounded-xl bg-[#fff4e8] p-4"><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#c36a17]">Selected trip</p><p className="mt-2 text-sm font-bold text-[#3c3027]">{selectedTrip.name}</p><p className="mt-1 text-xs leading-5 text-[#77695f]">Last check-in at {selectedTrip.area}. {selectedTrip.people} are currently being monitored.</p></div></div></div></div>;
}

function SectionView({ section, isLive, isAdmin, liveData, dataLoading, dataError, onRefresh }: { section: Exclude<SectionKey, 'Dashboard'>; isLive: boolean; isAdmin: boolean; liveData: LiveAdminData; dataLoading: boolean; dataError: string; onRefresh: () => Promise<void> }) {
  const [selectedTraveller, setSelectedTraveller] = useState<TravellerProfile | null>(null);
  const details = sectionDetails[section];
  const profileById = new Map(liveData.profiles.map((p) => [p.user_id, p]));
  const preferenceById = new Map(liveData.preferences.map((p) => [p.user_id, p]));
  const isBackedSection = isLive && (section === 'Travellers' || section === 'Buddy Requests' || section === 'Bookings & Trips');
  const isTravellersSection = isLive && section === 'Travellers';

  useEffect(() => {
    setSelectedTraveller(null);
  }, [section]);

  const activeTraveller = selectedTraveller
    ? profileById.get(selectedTraveller.user_id) ?? selectedTraveller
    : null;
  const activeTravellerPlans = activeTraveller
    ? liveData.travelPlans.filter((plan) => plan.user_id === activeTraveller.user_id)
    : [];

  const stats: [string, string, string][] = !isBackedSection
    ? details.stats
    : section === 'Travellers'
      ? [
          [String(liveData.profiles.length), 'Traveller profiles', isAdmin ? 'All accounts' : 'Visible to your account'],
          [String(liveData.profiles.filter((p) => Boolean(p.phone_number)).length), 'With phone number', 'From Supabase'],
          [String(liveData.profiles.filter((p) => Boolean(p.nationality)).length), 'With nationality', 'From Supabase'],
        ]
      : section === 'Buddy Requests'
        ? [
            [String(liveData.preferences.length), 'Preference records', isAdmin ? 'All accounts' : 'Visible to your account'],
            [String(liveData.preferences.filter((p) => (p.languages?.length ?? 0) > 0).length), 'Languages specified', 'From Supabase'],
            [String(liveData.preferences.filter((p) => (p.interests?.length ?? 0) > 0).length), 'Interests specified', 'From Supabase'],
          ]
        : [
            [String(liveData.travelPlans.length), 'Travel plans', isAdmin ? 'All accounts' : 'Visible to your account'],
            [String(liveData.travelPlans.filter((p) => Boolean(p.flexible_dates)).length), 'Flexible dates', 'From Supabase'],
            [String(liveData.travelPlans.filter((p) => (p.travel_purposes?.length ?? 0) > 0).length), 'With purposes', 'From Supabase'],
          ];

  const rows: [string, string, string][] = !isBackedSection
    ? details.rows
    : section === 'Travellers'
      ? liveData.profiles.map((p) => [
          p.full_name,
          [p.email || 'No email', p.nationality || 'No nationality', p.phone_number || 'No phone', `Joined ${formatShortDate(p.created_at)}`].join(' · '),
          p.gender ? p.gender.replace(/_/g, ' ') : 'Active',
        ])
      : section === 'Buddy Requests'
        ? liveData.preferences.map((pref) => {
            const owner = profileById.get(pref.user_id);
            const langs = pref.languages?.length ? pref.languages.join(', ') : 'Any language';
            const age = `${pref.preferred_age_min ?? 18}–${pref.preferred_age_max ?? 45}`;
            return [
              owner?.full_name ?? 'Traveller',
              `${langs} · Age ${age} · ${pref.preferred_gender ?? 'any'}`,
              pref.interests?.length ? `${pref.interests.length} interests` : 'Default',
            ];
          })
        : liveData.travelPlans.map((plan) => {
            const owner = profileById.get(plan.user_id);
            const purposes = plan.travel_purposes?.length ? plan.travel_purposes.join(', ') : 'No purpose listed';
            return [
              `${owner?.full_name ?? 'Traveller'} — ${formatDuration(plan.duration)}`,
              `${purposes} · Created ${formatShortDate(plan.created_at)}`,
              plan.flexible_dates ? 'Flexible' : 'Fixed',
            ];
          });

  const [first, second, third] = stats;
  return <div><div className="relative mb-6 overflow-hidden rounded-[26px] border border-[#f0e2d5] bg-[#fff3e4] px-5 py-7 sm:px-8 lg:px-10"><div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f8b25b]/25 blur-3xl" /><div className="relative"><p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#df6c0c]">{details.eyebrow}</p><div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.045em] text-[#211a15] sm:text-[40px]">{section}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#73675d]">{details.description}</p></div><div className="flex items-center gap-2">{isBackedSection && <button disabled={dataLoading} onClick={() => void onRefresh()} className="flex w-fit items-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-3 text-sm font-semibold text-[#3e342b] shadow-sm transition hover:border-[#f39a4c] disabled:opacity-60"><RefreshCw className={`h-4 w-4 text-[#e9700d] ${dataLoading ? 'animate-spin' : ''}`} /> Refresh</button>}<button className="flex w-fit items-center gap-2 rounded-xl bg-[#f47712] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#db650b]"><Sparkles className="h-4 w-4" /> Add new</button></div></div></div></div>{isBackedSection && dataError && <div className="mb-5 rounded-xl border border-[#f5c8c2] bg-[#fff0ee] px-4 py-3 text-sm font-medium text-[#b43e32]">{dataError}</div>}{isBackedSection && !isAdmin && <div className="mb-5 rounded-xl border border-[#f2dec6] bg-[#fff7ec] px-4 py-3 text-xs font-medium text-[#8a5d29]">Showing rows allowed by RLS for your signed-in account. Grant <code>app_metadata.role = &apos;admin&apos;</code> to view all users.</div>}<div className="grid gap-4 md:grid-cols-3"><SectionStat value={first[0]} label={first[1]} change={first[2]} /><SectionStat value={second[0]} label={second[1]} change={second[2]} /><SectionStat value={third[0]} label={third[1]} change={third[2]} /></div><div className="mt-5 rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-display text-lg font-bold">{isBackedSection ? 'Live records' : 'Latest updates'}</h2><p className="mt-1 text-xs text-[#92867c]">{isTravellersSection ? 'Click any traveller to view full profile, preferences, and travel plans.' : isBackedSection ? 'Loaded directly from your Supabase database.' : 'A quick look at what needs your attention.'}</p></div><button className="rounded-xl p-2 text-[#81756c] hover:bg-[#fff4ea]"><MoreHorizontal className="h-5 w-5" /></button></div><div className="overflow-x-auto"><div className="min-w-[540px]">{isBackedSection && dataLoading ? <p className="py-6 text-center text-sm text-[#8b7f76]">Loading from Supabase...</p> : rows.length === 0 ? <p className="py-6 text-center text-sm text-[#8b7f76]">No records in this table yet.</p> : rows.map(([title, meta, status], index) => isTravellersSection ? <button key={liveData.profiles[index].user_id} type="button" onClick={() => setSelectedTraveller(liveData.profiles[index])} className="group flex w-full items-center gap-4 border-t border-[#f3ece6] px-2 py-4 text-left transition first:border-t-0 hover:bg-[#fff9f2] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#f47712]/30"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ef770e] transition group-hover:bg-[#f47712] group-hover:text-white"><UserRound className="h-4 w-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[#40372f] group-hover:text-[#c75d08]">{title}</p><p className="mt-1 truncate text-xs text-[#94877d]">{meta}</p></div><span className="rounded-full bg-[#edf9ed] px-3 py-1.5 text-[11px] font-bold text-[#318a3d]">{status}</span><ChevronRight className="h-4 w-4 text-[#b7aaa0] transition group-hover:translate-x-0.5 group-hover:text-[#dc6509]" /></button> : <div key={`${title}-${index}`} className="flex items-center gap-4 border-t border-[#f3ece6] py-4 first:border-t-0"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ef770e]"><FileText className="h-4 w-4" /></div><div className="flex-1"><p className="text-sm font-bold text-[#40372f]">{title}</p><p className="mt-1 text-xs text-[#94877d]">{meta}</p></div><span className="rounded-full bg-[#edf9ed] px-3 py-1.5 text-[11px] font-bold text-[#318a3d]">{status}</span><ChevronRight className="h-4 w-4 text-[#b7aaa0]" /></div>)}</div></div></div><TravellerDetailsDrawer profile={isTravellersSection ? activeTraveller : null} preference={activeTraveller ? preferenceById.get(activeTraveller.user_id) ?? null : null} travelPlans={activeTravellerPlans} onClose={() => setSelectedTraveller(null)} /></div>;
}

function SectionStat({ value, label, change }: { value: string; label: string; change: string }) {
  return <div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)]"><div className="flex items-start justify-between"><span className="font-display text-3xl font-bold tracking-[-0.04em] text-[#211c18]">{value}</span><div className="rounded-xl bg-[#fff0dd] p-2 text-[#ed720c]"><TrendingUp className="h-4 w-4" /></div></div><p className="mt-3 text-xs font-semibold text-[#625950]">{label}</p><p className="mt-1 text-[11px] font-medium text-[#329241]">{change}</p></div>;
}

export default App;
