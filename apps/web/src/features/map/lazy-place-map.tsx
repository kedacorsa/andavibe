'use client';

import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Icon } from '../../components/icon';
import type { MapPoint } from './place-map';

export function MapLoading() {
  const t = useTranslations('map');
  return (
    <p role="status" className="flex h-72 items-center justify-center rounded-xl bg-white text-sm">
      {t('loading')}
    </p>
  );
}

/** The button that stands in for a map until the visitor opens it. */
export function MapButton({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="open-map"
      className="flex h-20 w-full items-center justify-center gap-2 rounded-xl border border-dark/20 bg-white text-sm font-medium hover:bg-dark/5"
    >
      <Icon name="map" />
      {text}
    </button>
  );
}

// Nothing of the map is downloaded until the button is pressed (docs/04-pantallas.md).
const PlaceMap = dynamic(() => import('./place-map').then((m) => m.PlaceMap), {
  ssr: false,
  loading: () => <MapLoading />,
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
    <MapButton
      text={buttonText}
      onOpen={() => {
        setOpen(true);
      }}
    />
  );
}
