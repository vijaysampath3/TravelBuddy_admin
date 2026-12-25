import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { CircleCheckBig, Eye, ExternalLink, LocateFixed, MapPin, Phone, Siren, X } from 'lucide-react';
import { api, type SosAlert, type SosStatus } from '@/lib/adminApi';
import { formatDateTime } from '@/lib/adminData';
import { useAsync, useAutoRefresh, useToast } from '@/lib/hooks';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { MapErrorBoundary } from '@/components/MapErrorBoundary';
import type { MapStatus, MonitoredTrip } from '@/components/TripMap';
import { ActionModal, type ActionRequest, Avatar, Badge, DetailCard, DetailRow, Drawer, ErrorNote, IconButton } from '@/components/ui';
import type { SectionProps } from './shared';

// MapLibre is large, so it is only downloaded when an alert is opened.
const TripMap = lazy(() => import('@/components/TripMap'));

const REFRESH_MS = 15000;
const LIVE_REFRESH_MS = 5000;
// The app sends its position about every 15 seconds while it is open.
const SILENT_AFTER_MS = 90000;

const TONES: Record<SosStatus, string> = { active: 'rejected', acknowledged: 'pending', resolved: 'completed', cancelled: 'inactive' };
const isOpen = (alert: SosAlert) => alert.status === 'active' || alert.status === 'acknowledged';
const hasPosition = (alert: SosAlert): alert is SosAlert & { latitude: number; longitude: number } => alert.latitude !== null && alert.longitude !== null;
const coordinates = (alert: SosAlert) => (hasPosition(alert) ? `${alert.latitude.toFixed(6)}, ${alert.longitude.toFixed(6)}` : 'No location received');
const accuracy = (alert: SosAlert) => (alert.accuracy_m === null ? 'Unknown accuracy' : `Within about ${Math.max(1, Math.round(alert.accuracy_m))} m`);

const ACTIONS = {
  acknowledged: { title: 'Acknowledge', label: 'Acknowledge', message: 'The person will see in the app that your team has seen their alert.', icon: Eye, done: 'Alert acknowledged' },
  resolved: { title: 'Resolve', label: 'Mark resolved', message: 'Only resolve this once you know the person is safe. Their app will stop sending its location. This cannot be undone.', icon: CircleCheckBig, done: 'Alert resolved' },
} as const;
type NextStatus = keyof typeof ACTIONS;

// Mirrors the database rule, which has the final say.
const NEXT: Record<SosStatus, NextStatus[]> = { active: ['acknowledged', 'resolved'], acknowledged: ['resolved'], resolved: [], cancelled: [] };

function PhoneLink({ number }: { number: string | null }) {
  if (!number) return <>Not provided</>;
  return <a href={`tel:${number.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 text-[#c75d08] underline underline-offset-2"><Phone className="h-3.5 w-3.5" /> {number}</a>;
}

function GoogleMapsLink({ latitude, longitude }: { latitude: number; longitude: number }) {
  return <a href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-2.5 text-sm font-semibold text-[#3e342b] hover:border-[#f39a4c]"><ExternalLink className="h-4 w-4 text-[#e9700d]" /> Open in Google Maps</a>;
}

interface AlertMapProps {
  latitude: number;
  longitude: number;
  label: string;
  className: string;
  expanded?: boolean;
}

function AlertMap({ latitude, longitude, label, className, expanded = false }: AlertMapProps) {
  const [status, setStatus] = useState<MapStatus>('loading');
  const [following, setFollowing] = useState(true);
  const [focus, setFocus] = useState({ tripId: 'sos' });
  const fail = useCallback(() => setStatus('error'), []);
  const ignore = useCallback(() => undefined, []);
  const stopFollowing = useCallback(() => setFollowing(false), []);
  // Kept the same between refreshes, so the map only moves when the person does.
  const markers = useMemo((): MonitoredTrip[] => [{ id: 'sos', label, color: '#d6312b', position: { lat: latitude, lng: longitude } }], [latitude, longitude, label]);
  const recentre = () => {
    setFollowing(true);
    setFocus({ tripId: 'sos' });
  };
  return (
    <div className={`relative overflow-hidden bg-[#f3ede6] ${className}`}>
      <MapErrorBoundary onError={fail}><Suspense fallback={null}><TripMap trips={markers} selectedTripId="sos" focus={focus} focusZoom={expanded ? 16 : 15} follow={following} expanded={expanded} foldCredits onDrag={stopFollowing} onSelectTrip={ignore} onStatusChange={setStatus} /></Suspense></MapErrorBoundary>
      {status === 'ready' && !following && <button type="button" onClick={recentre} className="absolute bottom-3 left-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#3e342b] shadow-md hover:text-[#dc6509]"><LocateFixed className="h-4 w-4 text-[#e9700d]" /> Back to person</button>}
      {status !== 'ready' && <p className="absolute inset-0 flex items-center justify-center bg-[#f5e8d8] p-6 text-center text-xs text-[#74675c]">{status === 'loading' ? 'Loading map...' : 'The map could not load. The coordinates below are still correct.'}</p>}
    </div>
  );
}

interface LiveMapProps {
  alert: SosAlert & { latitude: number; longitude: number };
  silent: boolean;
  error: string;
  loading: boolean;
  reload: () => Promise<void>;
  onClose: () => void;
}

/** The alert's location on a map that fills the screen, refreshed more often than the rest of the page. */
function LiveMap({ alert, silent, error, loading, reload, onClose }: LiveMapProps) {
  const open = isOpen(alert);
  const live = open && !silent && !error;
  const refresh = useCallback(() => {
    if (open && !loading) void reload();
  }, [open, loading, reload]);
  useAutoRefresh(refresh, LIVE_REFRESH_MS);
  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-[#fbf8f4]" role="dialog" aria-modal="true" aria-label={`Location of ${alert.person_name}`}>
      <div className="flex items-center justify-between gap-4 border-b border-[#eee4db] bg-white px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-bold text-[#211a15]">{alert.person_name}</h2>
          <p className="flex items-center gap-2 text-xs font-semibold text-[#7d7066]"><span className={`h-2 w-2 shrink-0 rounded-full ${live ? 'animate-pulse bg-[#d6312b]' : 'bg-[#a99d93]'}`} /> {live ? 'Live location' : open ? 'Last known location' : 'Alert closed, last known location'} · {alert.alert_code}</p>
        </div>
        <button type="button" autoFocus onClick={onClose} className="flex shrink-0 items-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-2.5 text-sm font-semibold text-[#3e342b] hover:border-[#f39a4c]"><X className="h-4 w-4 text-[#e9700d]" /> Close map</button>
      </div>
      {error && <div className="px-4 pt-3 sm:px-6"><ErrorNote message={`The location could not be refreshed: ${error}`} onRetry={() => void reload()} /></div>}
      {silent && <div className="px-4 py-3 sm:px-6"><ErrorNote message={`The app has not been in touch since ${formatDateTime(alert.last_seen_at)}. The person may have moved.`} /></div>}
      <AlertMap latitude={alert.latitude} longitude={alert.longitude} label={alert.person_name} className="min-h-0 flex-1" expanded />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee4db] bg-white px-4 py-3 sm:px-6">
        <p className="text-sm font-semibold text-[#2a221b]">{coordinates(alert)}<span className="block text-xs font-medium text-[#8a7d72]">{accuracy(alert)} · Position from {formatDateTime(alert.located_at)}</span></p>
        <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">{alert.person_phone && <PhoneLink number={alert.person_phone} />}<GoogleMapsLink latitude={alert.latitude} longitude={alert.longitude} /></div>
      </div>
    </div>
  );
}

function SosDrawer({ alert: initial, version, onAction, onClose }: { alert: SosAlert; version: number; onAction: (alert: SosAlert, status: NextStatus) => void; onClose: () => void }) {
  const [tracking, setTracking] = useState(false);
  const { data, loading, error, reload } = useAsync(`${initial.id}:${version}`, () => api.get<SosAlert>(`/sos/${initial.id}`));
  const alert = data ?? initial;
  const silent = isOpen(alert) && Date.now() - new Date(alert.last_seen_at).getTime() > SILENT_AFTER_MS;
  // Escape reaches the drawer too, and should only close the big map when that is open.
  const closeDrawer = () => (tracking ? setTracking(false) : onClose());
  return (
    <>
      <Drawer eyebrow="SOS alert" title={alert.person_name} subtitle={alert.alert_code} onClose={closeDrawer}>
        {error && <ErrorNote message={`This alert could not be refreshed: ${error}`} onRetry={() => void reload()} />}
        {silent && <ErrorNote message={`The app has not been in touch since ${formatDateTime(alert.last_seen_at)}. The person may have moved.`} />}
        <DetailCard title="Location">
          {hasPosition(alert) && <AlertMap latitude={alert.latitude} longitude={alert.longitude} label={alert.person_name} className="mb-3 h-64 rounded-xl" />}
          <DetailRow label="Coordinates" value={coordinates(alert)} />
          {hasPosition(alert) && (
            <>
              <DetailRow label="Accuracy" value={accuracy(alert)} />
              <DetailRow label="Position from" value={alert.located_at && formatDateTime(alert.located_at)} />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => setTracking(true)} className="inline-flex items-center gap-2 rounded-xl bg-[#f47712] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#db650b]"><MapPin className="h-4 w-4" /> {isOpen(alert) ? 'Track live' : 'Track live'}</button>
                <GoogleMapsLink latitude={alert.latitude} longitude={alert.longitude} />
              </div>
            </>
          )}
        </DetailCard>
        <DetailCard title="Contact">
          <DetailRow label="Phone" value={<PhoneLink number={alert.person_phone} />} />
          <DetailRow label="Email" value={alert.person_email} />
          <DetailRow label="Emergency contact" value={alert.emergency_contact_name} />
          <DetailRow label="Their phone" value={<PhoneLink number={alert.emergency_contact_phone} />} />
        </DetailCard>
        <DetailCard title="Response">
          <DetailRow label="Status" value={<Badge value={alert.status} tone={TONES[alert.status]} />} />
          <DetailRow label="Raised" value={formatDateTime(alert.created_at)} />
          <DetailRow label="Last contact from app" value={formatDateTime(alert.last_seen_at)} />
          {alert.acknowledged_at && <DetailRow label="Acknowledged" value={formatDateTime(alert.acknowledged_at)} />}
          {alert.closed_at && <DetailRow label={alert.status === 'cancelled' ? 'Cancelled by the person' : 'Resolved'} value={formatDateTime(alert.closed_at)} />}
          {alert.note && <DetailRow label="Note" value={alert.note} />}
          {NEXT[alert.status].length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {NEXT[alert.status].map((status) => {
                const { icon: Icon, label } = ACTIONS[status];
                return <button key={status} type="button" onClick={() => onAction(alert, status)} className="flex items-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-2.5 text-sm font-semibold text-[#3e342b] hover:border-[#f39a4c]"><Icon className="h-4 w-4 text-[#e9700d]" /> {label}</button>;
              })}
            </div>
          )}
        </DetailCard>
      </Drawer>
      {tracking && hasPosition(alert) && <LiveMap alert={alert} silent={silent} error={error} loading={loading} reload={reload} onClose={() => setTracking(false)} />}
    </>
  );
}

export default function SosSection({ stats, initialSearch, onChanged }: SectionProps) {
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<SosAlert | null>(null);
  const [action, setAction] = useState<ActionRequest | null>(null);
  const toast = useToast();
  const refresh = useCallback(() => setVersion((current) => current + 1), []);
  useAutoRefresh(refresh, REFRESH_MS);

  const changeStatus = (alert: SosAlert, status: NextStatus) => {
    const copy = ACTIONS[status];
    setAction({
      title: `${copy.title} ${alert.alert_code}`,
      message: copy.message,
      confirmLabel: copy.label,
      reason: 'optional',
      run: async (note) => {
        await api.post(`/sos/${alert.id}/status`, { status, note });
        refresh();
        onChanged();
        toast(copy.done);
      },
    });
  };

  return (
    <>
      <ListSection<SosAlert>
        title="SOS & Emergency" path="/sos" version={version} initialSearch={initialSearch} onRefresh={onChanged}
        stats={[
          { value: stats?.activeSos, label: 'Waiting for a response', note: 'Nobody has acknowledged these' },
          { value: stats?.acknowledgedSos, label: 'Being handled', note: 'Acknowledged, not resolved' },
          { value: stats?.sosAlerts, label: 'Total alerts', note: 'All time' },
        ]}
        note="Alerts arrive here only. Nobody is called or messaged automatically, so keep this panel open and contact the person or the emergency services yourself."
        searchPlaceholder="Search by alert ID, name, email or phone"
        filters={[{ name: 'status', label: 'All statuses', options: ['Active', 'Acknowledged', 'Resolved', 'Cancelled'].map((label) => ({ value: label.toLowerCase(), label })) }]}
        emptyText="No SOS alerts yet." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={null} icon={isOpen(row) ? Siren : MapPin} />} title={`${row.person_name} · ${row.alert_code}`} onClick={() => setViewing(row)} lines={[[coordinates(row), row.person_phone].filter(Boolean).join(' · '), `Raised ${formatDateTime(row.created_at)}`]} />
            <RowSide>
              <Badge value={row.status} tone={TONES[row.status]} />
              {NEXT[row.status].map((status) => <IconButton key={status} label={ACTIONS[status].title} icon={ACTIONS[status].icon} onClick={() => changeStatus(row, status)} />)}
            </RowSide>
          </>
        )}
      />
      {viewing && <SosDrawer key={viewing.id} alert={viewing} version={version} onAction={changeStatus} onClose={() => setViewing(null)} />}
      {action && <ActionModal action={action} onClose={() => setAction(null)} />}
    </>
  );
}
