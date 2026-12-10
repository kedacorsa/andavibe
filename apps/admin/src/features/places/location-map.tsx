'use client';

import { useEffect, useRef } from 'react';
import { MAP_STYLE_URL } from '@andavibe/ui';
import 'maplibre-gl/dist/maplibre-gl.css';
import { loadMapLibre } from '../../lib/maplibre';

export interface MapPoint {
  lat: number;
  lng: number;
}

interface Props {
  /** Where the map opens when the place has no location yet: the center of the city. */
  center: MapPoint;
  zoom: number;
  point: MapPoint | null;
  onPick: (point: MapPoint) => void;
  label: string;
}

const round = (value: number) => Number(value.toFixed(6));

/**
 * The map with a pin that can be dragged, or dropped with a click. MapLibre is loaded only
 * when this component is shown, never with the rest of the panel (D-065).
 */
export function LocationMap({ center, zoom, point, onPick, label }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const marker = useRef<import('maplibre-gl').Marker | null>(null);
  const map = useRef<import('maplibre-gl').Map | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const start = useRef({ center, zoom, point });

  useEffect(() => {
    let cancelled = false;
    void loadMapLibre().then((maplibregl) => {
      if (cancelled || !container.current) return;
      const initial = start.current;
      const at = initial.point ?? initial.center;
      const created = new maplibregl.Map({
        container: container.current,
        style: MAP_STYLE_URL,
        center: [at.lng, at.lat],
        zoom: initial.point ? 15 : initial.zoom,
      });
      created.addControl(new maplibregl.NavigationControl({ showCompass: false }));
      const pin = new maplibregl.Marker({ draggable: true });
      if (initial.point) pin.setLngLat([initial.point.lng, initial.point.lat]).addTo(created);
      pin.on('dragend', () => {
        const { lat, lng } = pin.getLngLat();
        pick.current({ lat: round(lat), lng: round(lng) });
      });
      created.on('click', (event) => {
        pick.current({ lat: round(event.lngLat.lat), lng: round(event.lngLat.lng) });
      });
      map.current = created;
      marker.current = pin;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  // Coordinates typed by hand move the pin too.
  useEffect(() => {
    if (!map.current || !marker.current) return;
    if (point) marker.current.setLngLat([point.lng, point.lat]).addTo(map.current);
    else marker.current.remove();
  }, [point]);

  return (
    <div
      ref={container}
      role="application"
      aria-label={label}
      className="mb-4 h-72 w-full rounded-md"
    />
  );
}
