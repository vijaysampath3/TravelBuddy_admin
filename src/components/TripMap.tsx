import { useEffect, useRef } from 'react';
import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

// MapLibre's worker is a separate module, so Vite has to bundle it and tell us where it lives.
setWorkerUrl(workerUrl);

// OpenStreetMap data served as vector tiles by OpenFreeMap. No API key needed.
const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const LOAD_TIMEOUT_MS = 20000;

export interface MonitoredTrip {
  id: string;
  label: string;
  color: string;
  position: { lat: number; lng: number };
}

/** Where the camera should go: a single trip, or all of them when `tripId` is null. */
export interface MapFocus {
  tripId: string | null;
}

export type MapStatus = 'loading' | 'ready' | 'error';

interface TripMapProps {
  trips: MonitoredTrip[];
  selectedTripId: string;
  focus: MapFocus;
  /** How close to go when showing a single trip. */
  focusZoom?: number;
  /** Keep the focused trip in the centre when its position changes. */
  follow?: boolean;
  /** For a map that fills the screen: scrolling zooms straight away. */
  expanded?: boolean;
  /** Folds the map credits into the "i" button. OpenStreetMap's licence does not allow removing them. */
  foldCredits?: boolean;
  /** The user moved the map by hand. Must keep the same identity between renders. */
  onDrag?: () => void;
  onSelectTrip: (id: string) => void;
  onStatusChange: (status: MapStatus) => void;
}

function boundsOf(trips: MonitoredTrip[]): LngLatBounds {
  return trips.reduce((bounds, trip) => bounds.extend(trip.position), new LngLatBounds());
}

export default function TripMap({ trips, selectedTripId, focus, focusZoom = 11, follow = true, expanded = false, foldCredits = false, onDrag, onSelectTrip, onStatusChange }: TripMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const shownFocus = useRef<MapFocus | null>(null);

  useEffect(() => {
    if (!container.current) return;

    onStatusChange('loading');
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: container.current,
        style: MAP_STYLE_URL,
        center: [82, 17],
        zoom: 3.5,
        cooperativeGestures: !expanded,
        attributionControl: foldCredits ? { compact: true } : undefined,
      });
    } catch {
      // Thrown when the browser has no WebGL support.
      onStatusChange('error');
      return;
    }

    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    // Individual tile errors are recoverable, so only a map that never loads counts as failed.
    const timeout = window.setTimeout(() => onStatusChange('error'), LOAD_TIMEOUT_MS);
    map.once('load', () => {
      window.clearTimeout(timeout);
      // MapLibre starts with the credits open.
      if (foldCredits) map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      onStatusChange('ready');
    });
    if (onDrag) map.on('dragstart', onDrag);
    map.on('error', (event) => {
      console.warn('Trip map error:', event.error);
      if (!map.style?.loaded() && !map.getLayersOrder().length) {
        window.clearTimeout(timeout);
        onStatusChange('error');
      }
    });

    return () => {
      window.clearTimeout(timeout);
      mapRef.current = null;
      shownFocus.current = null;
      map.remove();
    };
  }, [onStatusChange, onDrag, expanded, foldCredits]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const markers = trips.map((trip) => {
      const selected = trip.id === selectedTripId;
      const element = document.createElement('button');
      element.type = 'button';
      element.title = trip.label;
      element.className = `rounded-full border-[3px] border-white shadow-md ${selected ? 'h-7 w-7 ring-2 ring-[#3c3027]' : 'h-5 w-5'}`;
      element.style.backgroundColor = trip.color;
      element.addEventListener('click', () => onSelectTrip(trip.id));
      const marker = new Marker({ element }).setLngLat(trip.position).addTo(map);
      element.setAttribute('aria-label', trip.label);
      return marker;
    });

    return () => markers.forEach((marker) => marker.remove());
  }, [trips, selectedTripId, onSelectTrip]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const target = trips.find((trip) => trip.id === focus.tripId);
    if (target) {
      // Once shown, only the position changes, so the zoom the user picked is kept.
      if (shownFocus.current !== focus) map.flyTo({ center: target.position, zoom: focusZoom });
      else if (follow) map.easeTo({ center: target.position });
      shownFocus.current = focus;
    } else if (trips.length > 0) {
      map.fitBounds(boundsOf(trips), { padding: 60, maxZoom: 11 });
    }
  }, [focus, focusZoom, follow, trips]);

  // MapLibre's stylesheet forces `position: relative` on this element, so size it rather than position it.
  return <div ref={container} className="h-full w-full" />;
}
