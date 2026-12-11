'use client';

import { MAP_STYLE_URL } from '@andavibe/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { loadMapLibre } from './maplibre';
import type { MapPoint } from './place-map';

/** Room around the stops when the map fits them, in pixels. */
const FIT_PADDING = 48;
const LINE_SOURCE = 'route-line';

/**
 * A route on the map (docs/04-pantallas.md): a line through the stops in their order and a
 * numbered pin on each. The numbers match the list of stops under the map, which carries the
 * names and links, so the map adds no text of its own.
 */
export function RouteMap({ stops, label }: { stops: MapPoint[]; label: string }) {
  const t = useTranslations('map');
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const key = stops.map((stop) => `${String(stop.lat)},${String(stop.lng)}`).join(';');

  useEffect(() => {
    let map: import('maplibre-gl').Map | null = null;
    let cancelled = false;
    const points = key.split(';').map((pair) => pair.split(',').map(Number) as [number, number]);
    const coordinates = points.map(([lat, lng]) => [lng, lat] as [number, number]);
    loadMapLibre()
      .then((maplibregl) => {
        if (cancelled || !container.current || coordinates.length === 0) return;
        const style = getComputedStyle(document.documentElement);
        const cta = style.getPropertyValue('--av-color-cta').trim();
        const dark = style.getPropertyValue('--av-color-dark').trim();
        const bounds = coordinates.reduce(
          (box, point) => box.extend(point),
          new maplibregl.LngLatBounds(coordinates[0], coordinates[0]),
        );
        map = new maplibregl.Map({
          container: container.current,
          style: MAP_STYLE_URL,
          bounds,
          fitBoundsOptions: { padding: FIT_PADDING, maxZoom: 16 },
          attributionControl: { compact: false },
          cooperativeGestures: true,
        });
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
        const current = map;
        current.on('load', () => {
          current.addSource(LINE_SOURCE, {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates },
            },
          });
          current.addLayer({
            id: LINE_SOURCE,
            type: 'line',
            source: LINE_SOURCE,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': dark, 'line-width': 3, 'line-dasharray': [2, 1.5] },
          });
        });
        coordinates.forEach((point, index) => {
          const pin = document.createElement('div');
          pin.setAttribute('aria-hidden', 'true');
          pin.textContent = String(index + 1);
          pin.className =
            'flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-sm font-semibold shadow';
          pin.style.background = cta;
          pin.style.color = dark;
          new maplibregl.Marker({ element: pin }).setLngLat(point).addTo(current);
        });
        current.on('error', () => {
          setFailed(true);
        });
      })
      .catch(() => {
        setFailed(true);
      });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [key]);

  if (failed) {
    return (
      <p role="alert" className="rounded-xl border border-dark/20 bg-white p-4 text-sm">
        {t('error')}
      </p>
    );
  }
  return (
    <div
      ref={container}
      role="region"
      aria-label={label}
      className="h-80 w-full overflow-hidden rounded-xl border border-dark/10"
    />
  );
}
