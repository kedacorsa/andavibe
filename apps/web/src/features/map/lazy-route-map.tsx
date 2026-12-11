'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { MapButton, MapLoading } from './lazy-place-map';
import type { MapPoint } from './place-map';

// Like the place map, nothing of the route map is downloaded until it is opened.
const RouteMap = dynamic(() => import('./route-map').then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <MapLoading />,
});

export function LazyRouteMap({
  stops,
  label,
  buttonText,
}: {
  stops: MapPoint[];
  label: string;
  buttonText: string;
}) {
  const [open, setOpen] = useState(false);
  if (open) return <RouteMap stops={stops} label={label} />;
  return (
    <MapButton
      text={buttonText}
      onOpen={() => {
        setOpen(true);
      }}
    />
  );
}
