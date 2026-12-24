import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { LocateFixed, MapPin, Radio, Route } from 'lucide-react';
import { api, type BuddyRequest } from '@/lib/adminApi';
import { formatShortDate } from '@/lib/adminData';
import { useAsync, useAutoRefresh } from '@/lib/hooks';
import { MapErrorBoundary } from '@/components/MapErrorBoundary';
import type { MapFocus, MapStatus, MonitoredTrip } from '@/components/TripMap';
import { ErrorNote, Loading, SectionStat } from '@/components/ui';

// MapLibre is large, so it is only downloaded when this section is opened.
const TripMap = lazy(() => import('@/components/TripMap'));

export default function LiveTripsSection() {
  const { data, error, reload } = useAsync('live-trips', () => api.get<{ rows: BuddyRequest[] }>('/live-trips'));
  useAutoRefresh(reload, 60000);
  const [mapStatus, setMapStatus] = useState<MapStatus>('loading');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<MapFocus>({ tripId: null });

  const trips = data?.rows ?? null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  // Keyed on content so an unchanged refresh does not move the map.
  const signature = JSON.stringify((trips ?? []).map((trip): MonitoredTrip => ({
    id: trip.id,
    label: `${trip.destination_name}: ${trip.traveller_name}`,
    color: trip.end_date === today ? '#e5a125' : '#37a04a',
    position: { lat: trip.latitude, lng: trip.longitude },
  })));
  const mapTrips = useMemo(() => JSON.parse(signature) as MonitoredTrip[], [signature]);
  const selected = trips?.find((trip) => trip.id === selectedId) ?? null;
  const travellerCount = (trips ?? []).reduce((sum, trip) => sum + trip.group_size, 0);
  const endingToday = (trips ?? []).filter((trip) => trip.end_date === today).length;

  const selectTrip = useCallback((id: string) => {
    setSelectedId(id);
    setMapFocus({ tripId: id });
  }, []);
  const handleMapFailure = useCallback(() => setMapStatus('error'), []);

  return <div><div className="relative mb-6 overflow-hidden rounded-[26px] border border-[#f0e2d5] bg-[#fff3e4] px-5 py-7 sm:px-8 lg:px-10"><div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f8b25b]/25 blur-3xl" /><div className="relative"><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#df6c0c]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#ef5d35]" /> Live operations</p><div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.045em] text-[#211a15] sm:text-[40px]">Live Trip Monitoring</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#73675d]">See which accepted trips are under way today and where they are headed.</p></div><button type="button" onClick={() => setMapFocus({ tripId: null })} className="flex w-fit items-center gap-2 rounded-xl bg-[#f47712] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#db650b]"><LocateFixed className="h-4 w-4" /> Center all trips</button></div></div></div><div className="grid gap-4 md:grid-cols-3"><SectionStat value={trips?.length} label="Trips in progress" note="Accepted requests with travel dates today" /><SectionStat value={trips ? travellerCount : undefined} label="Travellers on trips" note="Total group size" /><SectionStat value={trips ? endingToday : undefined} label="Ending today" note="Last day of travel" /></div><div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_0.85fr]"><div className="rounded-2xl border border-[#eee5dc] bg-white p-4 shadow-[0_8px_22px_rgba(64,41,21,0.035)] sm:p-5"><div className="mb-4 flex items-center justify-between gap-3"><div><div className="flex items-center gap-2"><Radio className="h-4 w-4 text-[#e36c0c]" /><h2 className="font-display text-lg font-bold">Trip map</h2></div><p className="mt-1 text-xs text-[#92867c]">Markers show each trip's destination, not the traveller's live location.</p></div></div><div className="relative min-h-[390px] overflow-hidden rounded-xl bg-[#f3ede6]"><div className="absolute inset-0"><MapErrorBoundary onError={handleMapFailure}><Suspense fallback={null}><TripMap trips={mapTrips} selectedTripId={selected?.id ?? ''} focus={mapFocus} onSelectTrip={selectTrip} onStatusChange={setMapStatus} /></Suspense></MapErrorBoundary></div>{mapStatus !== 'ready' && <div className="absolute inset-0 z-10 flex items-center justify-center bg-[radial-gradient(circle_at_30%_30%,_#fff9f0_0%,_#f5e8d8_45%,_#e9d8c3_100%)] p-6 text-center"><div className="max-w-[300px]"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#ed720c] shadow-sm"><MapPin className="h-6 w-6" /></div><h3 className="mt-4 font-display text-lg font-bold text-[#3a2d24]">{mapStatus === 'loading' ? 'Loading map' : 'Map could not load'}</h3><p className="mt-2 text-xs leading-5 text-[#74675c]">{mapStatus === 'loading' ? 'The trip list is available while the map loads.' : 'The trip list is still available. Reload the page to try the map again.'}</p></div></div>}</div><div className="mt-4 flex flex-wrap gap-3 text-[11px] font-semibold text-[#756960]"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#37a04a]" /> In progress</span><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-[#e5a125]" /> Ends today</span></div></div><div className="rounded-2xl border border-[#eee5dc] bg-white p-5 shadow-[0_8px_22px_rgba(64,41,21,0.035)]"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-display text-lg font-bold">Active trips</h2><p className="mt-1 text-xs text-[#92867c]">{trips?.length ?? 0} in progress</p></div><Route className="h-5 w-5 text-[#ed720c]" /></div>{error ? <ErrorNote message={error} onRetry={() => void reload()} /> : !trips ? <Loading /> : trips.length === 0 ? <p className="py-6 text-center text-sm text-[#8b7f76]">No trips are under way today.</p> : <div className="max-h-[420px] space-y-2 overflow-y-auto">{trips.map((trip) => <button type="button" key={trip.id} onClick={() => selectTrip(trip.id)} className={`w-full rounded-xl border p-3 text-left transition ${selected?.id === trip.id ? 'border-[#f2a15f] bg-[#fff7ee]' : 'border-[#f1e8e0] hover:border-[#f2c49e]'}`}><p className="truncate text-xs font-bold text-[#40372f]">{trip.destination_name}</p><p className="mt-1 truncate text-[11px] text-[#8f8278]">{trip.traveller_name} with {trip.buddy_name}</p><p className="mt-1 text-[11px] text-[#8f8278]">Until {formatShortDate(trip.end_date)}</p></button>)}</div>}{selected && <div className="mt-5 rounded-xl bg-[#fff4e8] p-4"><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#c36a17]">Selected trip</p><p className="mt-2 text-sm font-bold text-[#3c3027]">{selected.request_code} · {selected.destination_name}</p><p className="mt-1 text-xs leading-5 text-[#77695f]">Traveller: {selected.traveller_phone ?? selected.traveller_email ?? 'no contact recorded'}</p><p className="text-xs leading-5 text-[#77695f]">Buddy: {selected.buddy_phone ?? selected.buddy_email}</p></div>}</div></div></div>;
}
