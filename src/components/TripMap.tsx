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
  name: string;
  area: string;
  people: string;
  status: string;
  eta: string;
  color: string;
  position: { lat: number; lng: number };
}

/** Where the camera should go: a single trip, or all of them when `trip` is null. */
export interface MapFocus {
  trip: MonitoredTrip | null;
}

export type MapStatus = 'loading' | 'ready' | 'error';

interface TripMapProps {
  trips: MonitoredTrip[];
  selectedTripName: string;
  focus: MapFocus;
  onSelectTrip: (trip: MonitoredTrip) => void;
  onStatusChange: (status: MapStatus) => void;
}

function boundsOf(trips: MonitoredTrip[]): LngLatBounds {
  return trips.reduce((bounds, trip) => bounds.extend(trip.position), new LngLatBounds());
}

export default function TripMap({ trips, selectedTripName, focus, onSelectTrip, onStatusChange }: TripMapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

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
        cooperativeGestures: true,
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
      onStatusChange('ready');
    });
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
      map.remove();
    };
  }, [onStatusChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const markers = trips.map((trip) => {
      const selected = trip.name === selectedTripName;
      const element = document.createElement('button');
      element.type = 'button';
      element.title = trip.name;
      element.className = `rounded-full border-[3px] border-white shadow-md ${selected ? 'h-7 w-7 ring-2 ring-[#3c3027]' : 'h-5 w-5'}`;
      element.style.backgroundColor = trip.color;
      element.addEventListener('click', () => onSelectTrip(trip));
      const marker = new Marker({ element }).setLngLat(trip.position).addTo(map);
      element.setAttribute('aria-label', `${trip.name}, ${trip.area}: ${trip.status}`);
      return marker;
    });

    return () => markers.forEach((marker) => marker.remove());
  }, [trips, selectedTripName, onSelectTrip]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (focus.trip) {
      map.flyTo({ center: focus.trip.position, zoom: 11 });
    } else if (trips.length > 0) {
      map.fitBounds(boundsOf(trips), { padding: 60, maxZoom: 11 });
    }
  }, [focus, trips]);

  // MapLibre's stylesheet forces `position: relative` on this element, so size it rather than position it.
  return <div ref={container} className="h-full w-full" />;
}
