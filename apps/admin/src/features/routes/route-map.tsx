'use client';

import { useEffect, useRef } from 'react';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { MapPoint } from '../places/location-map';

interface Props {
  token: string;
  /** Where the map opens when no stop has a location: the center of the city. */
  center: MapPoint;
  zoom: number;
  /** The stops with a location, in order. */
  points: MapPoint[];
  label: string;
}

const LINE = 'route-line';

function primaryColor(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim();
}

function lineData(points: MapPoint[]) {
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates: points.map((point) => [point.lng, point.lat]),
    },
  };
}

/**
 * The stops numbered in order, joined by straight lines (D-056). Mapbox loads only when
 * this component is shown, as in the place form.
 */
export function RouteMap({ token, center, zoom, points, label }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<import('mapbox-gl').Map | null>(null);
  const markers = useRef<import('mapbox-gl').Marker[]>([]);
  const lib = useRef<typeof import('mapbox-gl').default | null>(null);
  const latest = useRef(points);
  latest.current = points;
  const start = useRef({ center, zoom });

  function draw() {
    const current = map.current;
    const mapboxgl = lib.current;
    if (!current || !mapboxgl || !current.isStyleLoaded()) return;
    const stops = latest.current;
    for (const marker of markers.current) marker.remove();
    markers.current = stops.map((point, index) => {
      const element = document.createElement('span');
      element.textContent = String(index + 1);
      element.className =
        'flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-white';
      return new mapboxgl.Marker({ element }).setLngLat([point.lng, point.lat]).addTo(current);
    });
    const source = current.getSource<import('mapbox-gl').GeoJSONSource>(LINE);
    if (source) source.setData(lineData(stops));
    else {
      current.addSource(LINE, { type: 'geojson', data: lineData(stops) });
      current.addLayer({
        id: LINE,
        type: 'line',
        source: LINE,
        // The line takes the primary color of the theme (packages/ui).
        paint: { 'line-color': primaryColor(), 'line-width': 3 },
      });
    }
    const [first, ...rest] = stops;
    if (first) {
      const bounds = new mapboxgl.LngLatBounds([first.lng, first.lat], [first.lng, first.lat]);
      for (const point of rest) bounds.extend([point.lng, point.lat]);
      current.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
    }
  }

  useEffect(() => {
    let cancelled = false;
    void import('mapbox-gl').then(({ default: mapboxgl }) => {
      if (cancelled || !container.current) return;
      lib.current = mapboxgl;
      const created = new mapboxgl.Map({
        accessToken: token,
        container: container.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [start.current.center.lng, start.current.center.lat],
        zoom: start.current.zoom,
      });
      created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
      created.on('load', draw);
      map.current = created;
    });
    return () => {
      cancelled = true;
      for (const marker of markers.current) marker.remove();
      markers.current = [];
      map.current?.remove();
      map.current = null;
    };
    // draw reads refs only, so the map is built once per token.
  }, [token]);

  // A new order or a new stop redraws the numbers and the line.
  const key = JSON.stringify(points);
  useEffect(() => {
    draw();
  }, [key]);

  return (
    <div
      ref={container}
      role="application"
      aria-label={label}
      className="mb-4 h-72 w-full rounded-md"
    />
  );
}
