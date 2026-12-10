'use client';

import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Icon } from '../../components/icon';
import type { MapPoint } from './place-map';

function Loading() {
  const t = useTranslations('map');
  return (
    <p role="status" className="flex h-72 items-center justify-center rounded-xl bg-white text-sm">
      {t('loading')}
    </p>
  );
}

// Nothing of the map is downloaded until the button is pressed (docs/04-pantallas.md).
const PlaceMap = dynamic(() => import('./place-map').then((m) => m.PlaceMap), {
  ssr: false,
  loading: () => <Loading />,
});

export function LazyPlaceMap({
  point,
  label,
  buttonText,
}: {
  point: MapPoint;
  label: string;
  buttonText: string;
}) {
  const [open, setOpen] = useState(false);
  if (open) return <PlaceMap point={point} label={label} />;
  return (
    <button
      type="button"
      onClick={() => {
        setOpen(true);
      }}
      data-testid="open-map"
      className="flex h-20 w-full items-center justify-center gap-2 rounded-xl border border-dark/20 bg-white text-sm font-medium hover:bg-dark/5"
    >
      <Icon name="map" />
      {buttonText}
    </button>
  );
}
