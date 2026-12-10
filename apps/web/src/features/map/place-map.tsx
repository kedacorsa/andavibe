'use client';

import { MAP_STYLE_URL } from '@andavibe/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { loadMapLibre } from './maplibre';

export interface MapPoint {
  lat: number;
  lng: number;
}

/**
 * MapLibre with the OpenFreeMap style and one pin (D-065). This module, the library and its
 * CSS load only when the visitor opens the map. The attribution stays expanded: the credits
 * of OpenFreeMap, OpenMapTiles and OpenStreetMap are always visible.
 */
export function PlaceMap({ point, label }: { point: MapPoint; label: string }) {
  const t = useTranslations('map');
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let map: import('maplibre-gl').Map | null = null;
    let cancelled = false;
    loadMapLibre()
      .then((maplibregl) => {
        if (cancelled || !container.current) return;
        map = new maplibregl.Map({
          container: container.current,
          style: MAP_STYLE_URL,
          center: [point.lng, point.lat],
          zoom: 15,
          attributionControl: { compact: false },
          cooperativeGestures: true,
        });
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
        const color = getComputedStyle(document.documentElement)
          .getPropertyValue('--av-color-cta')
          .trim();
        new maplibregl.Marker({ color }).setLngLat([point.lng, point.lat]).addTo(map);
        map.on('error', () => {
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
  }, [point.lat, point.lng]);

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
      className="h-72 w-full overflow-hidden rounded-xl border border-dark/10"
    />
  );
}
