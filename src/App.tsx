import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ShieldCheck, Siren } from 'lucide-react';
import { type AdminStats, api, errorMessage } from '@/lib/adminApi';
import { useAsync, useAutoRefresh } from '@/lib/hooks';
import type { SectionKey } from '@/lib/sections';
import { supabase } from '@/lib/supabase';
import { AuthScreen } from '@/components/AuthScreen';
import { BuddyTabs, Sidebar, Topbar } from '@/components/Shell';
import { ErrorNote, ToastProvider } from '@/components/ui';
import AppContentSection from '@/sections/AppContentSection';
import BookingsSection from '@/sections/BookingsSection';
import BuddiesSection from '@/sections/BuddiesSection';
import { Dashboard, ReportsSection } from '@/sections/DashboardSection';
import DestinationsSection from '@/sections/DestinationsSection';
import HotelsSection from '@/sections/HotelsSection';
import LiveTripsSection from '@/sections/LiveTripsSection';
import { SettingsSection, UnconnectedSection } from '@/sections/OtherSections';
import ReelsSection from '@/sections/ReelsSection';
import RequestsSection from '@/sections/RequestsSection';
import SosSection from '@/sections/SosSection';
import type { SectionProps } from '@/sections/shared';
import TravellersSection from '@/sections/TravellersSection';

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return undefined;
    // Fires straight away with the stored session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (authLoading) return <LoadingScreen />;
  if (!session) return <AuthScreen />;
  // Only decides what to show. The admin API checks the role itself on every request.
  if (session.user.app_metadata?.role !== 'admin') return <NoAccess email={session.user.email ?? ''} />;
  return <ToastProvider><AdminPanel key={session.user.id} email={session.user.email ?? ''} /></ToastProvider>;
}

function AdminPanel({ email }: { email: string }) {
  // `visit` remounts a section when search opens the one already showing.
  const [view, setView] = useState<{ section: SectionKey; search: string; visit: number }>({ section: 'Dashboard', search: '', visit: 0 });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { data: stats, error: statsError, reload } = useAsync('stats', () => api.get<AdminStats>('/stats'));
  const [syncError, setSyncError] = useState('');
  // Picks up new Firebase sign-ups when the panel opens. Travellers also does it on refresh.
  useEffect(() => {
    let active = true;
    api.post('/app-users/sync', {}).then(
      () => {
        if (!active) return;
        setView((current) => ({ ...current, visit: current.visit + 1 }));
        void reload();
      },
      (error) => active && setSyncError(errorMessage(error)),
    );
    return () => {
      active = false;
    };
  }, [reload]);
  // Also runs while the tab is in the background, so an SOS alert is not missed.
  useAutoRefresh(reload, 15000, true);
  const activeSos = stats?.activeSos ?? 0;
  useEffect(() => {
    if (!activeSos) return undefined;
    const title = document.title;
    document.title = `(${activeSos}) SOS ALERT`;
    return () => {
      document.title = title;
    };
  }, [activeSos]);

  const navigate = useCallback((section: SectionKey, search = '') => {
    setView((current) => ({ section, search, visit: current.visit + 1 }));
    window.scrollTo(0, 0);
  }, []);
  const counts = { 'SOS & Emergency': stats ? activeSos + (stats.acknowledgedSos ?? 0) : undefined, 'Buddy Requests': stats?.pendingRequests };
  const refreshStats = useCallback(() => void reload(), [reload]);

  return (
    <div className="min-h-screen bg-[#fbf8f4] text-[#1d1a17]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-[#fff0dd] opacity-70 blur-3xl" />
        <div className="absolute right-0 top-0 h-96 w-[36rem] bg-[radial-gradient(ellipse_at_top_right,_#fff0d8_0%,_transparent_68%)]" />
      </div>
      <Sidebar activeSection={view.section} setActiveSection={navigate} counts={counts} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="relative lg:pl-[250px]">
        <Topbar stats={stats} onNavigate={navigate} onMenu={() => setSidebarOpen(true)} onSignOut={async () => { await supabase?.auth.signOut(); }} email={email} />
        {activeSos > 0 && (
          <button type="button" role="alert" onClick={() => navigate('SOS & Emergency')} className="sticky top-[76px] z-10 flex w-full items-center gap-3 bg-[#c4281f] px-4 py-3 text-left text-sm font-bold text-white hover:bg-[#a92018] sm:px-7 lg:px-9 xl:px-11">
            <Siren className="h-5 w-5 shrink-0 animate-pulse" />
            <span className="flex-1">{activeSos === 1 ? 'Someone has raised an SOS alert' : `${activeSos} SOS alerts`} and nobody has responded yet.</span>
            <span className="shrink-0 underline underline-offset-2">Open</span>
          </button>
        )}
        <main key={view.visit} className="px-4 pb-10 pt-5 sm:px-7 lg:px-9 xl:px-11">
          {statsError && <div className="mb-5"><ErrorNote message={`New SOS alerts may not show, because the panel could not refresh: ${statsError}`} onRetry={refreshStats} /></div>}
          {syncError && <div className="mb-5"><ErrorNote message={`Users could not be updated from Firebase: ${syncError}`} /></div>}
          <BuddyTabs activeSection={view.section} counts={counts} onNavigate={navigate} />
          <Section section={view.section} email={email} onNavigate={navigate} stats={stats} initialSearch={view.search} onChanged={refreshStats} />
        </main>
      </div>
    </div>
  );
}

function Section({ section, email, onNavigate, ...props }: SectionProps & { section: SectionKey; email: string; onNavigate: (section: SectionKey) => void }) {
  switch (section) {
    case 'Dashboard': return <Dashboard onNavigate={onNavigate} onChanged={props.onChanged} />;
    case 'Travellers': return <TravellersSection {...props} />;
    case 'Local Buddies': return <BuddiesSection {...props} />;
    case 'Buddy Requests': return <RequestsSection {...props} />;
    case 'Destinations': return <DestinationsSection {...props} />;
    case 'Hotels': return <HotelsSection {...props} />;
    case 'Reels': return <ReelsSection />;
    case 'App Content': return <AppContentSection />;
    case 'Bookings & Trips': return <BookingsSection {...props} />;
    case 'Live Trip Monitoring': return <LiveTripsSection />;
    case 'SOS & Emergency': return <SosSection {...props} />;
    case 'Reports & Analytics': return <ReportsSection />;
    case 'Settings': return <SettingsSection email={email} />;
    default: return <UnconnectedSection title={section} />;
  }
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf8f4]">
      <div className="flex items-center gap-3 text-sm font-semibold text-[#6e665f]"><span className="h-3 w-3 animate-pulse rounded-full bg-[#f36d0b]" /> Loading Travel Buddy...</div>
    </div>
  );
}

function NoAccess({ email }: { email: string }) {
  const [checking, setChecking] = useState(false);
  const checkAgain = async () => {
    setChecking(true);
    // A new token picks up a role granted since sign-in.
    await supabase?.auth.refreshSession();
    setChecking(false);
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf8f4] p-5">
      <div className="w-full max-w-md rounded-[26px] border border-[#eee5dc] bg-white p-8 text-center shadow-[0_30px_90px_rgba(68,42,17,0.12)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff0dd] text-[#ed720c]"><ShieldCheck className="h-6 w-6" /></div>
        <h1 className="mt-4 font-display text-xl font-bold text-[#211a15]">This account isn&apos;t an admin</h1>
        <p className="mt-2 text-sm leading-6 text-[#73675d]">{email} is signed in but has no admin access. Ask an existing admin to grant it, then check again.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button type="button" onClick={() => void supabase?.auth.signOut()} className="rounded-xl border border-[#edd8c4] px-4 py-3 text-sm font-semibold text-[#3e342b]">Sign out</button>
          <button type="button" disabled={checking} onClick={() => void checkAgain()} className="rounded-xl bg-[#f47712] px-4 py-3 text-sm font-bold text-white hover:bg-[#db650b] disabled:opacity-60">{checking ? 'Checking...' : 'Check again'}</button>
        </div>
      </div>
    </div>
  );
}

export default App;
