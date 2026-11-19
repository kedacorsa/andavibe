'use client';

import { useEffect, useRef } from 'react';
import 'mapbox-gl/dist/mapbox-gl.css';

export interface MapPoint {
  lat: number;
  lng: number;
}

interface Props {
  token: string;
  /** Where the map opens when the place has no location yet: the center of the city. */
  center: MapPoint;
  zoom: number;
  point: MapPoint | null;
  onPick: (point: MapPoint) => void;
  label: string;
}

const round = (value: number) => Number(value.toFixed(6));

/**
 * The map with a pin that can be dragged, or dropped with a click. Mapbox is loaded only
 * when this component is shown, never with the rest of the panel.
 */
export function LocationMap({ token, center, zoom, point, onPick, label }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const marker = useRef<import('mapbox-gl').Marker | null>(null);
  const map = useRef<import('mapbox-gl').Map | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const start = useRef({ center, zoom, point });

  useEffect(() => {
    let cancelled = false;
    void import('mapbox-gl').then(({ default: mapboxgl }) => {
      if (cancelled || !container.current) return;
      const initial = start.current;
      const at = initial.point ?? initial.center;
      const created = new mapboxgl.Map({
        accessToken: token,
        container: container.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [at.lng, at.lat],
        zoom: initial.point ? 15 : initial.zoom,
      });
      created.addControl(new mapboxgl.NavigationControl({ showCompass: false }));
      const pin = new mapboxgl.Marker({ draggable: true });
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
  }, [token]);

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
