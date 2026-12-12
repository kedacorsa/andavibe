'use client';

import type { ReactNode } from 'react';
import { track } from './track';

/** "Cómo llegar": opens the map app and counts a `directions` for the place. */
export function DirectionsLink({
  city,
  placeId,
  href,
  label,
  className,
  children,
}: {
  city: string;
  placeId: string;
  href: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={className}
      onClick={() => {
        track(city, { targetType: 'place', targetId: placeId, kind: 'directions' });
      }}
    >
      {children}
    </a>
  );
}
