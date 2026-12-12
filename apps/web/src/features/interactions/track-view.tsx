'use client';

import type { InteractionInput } from '@andavibe/shared';
import { useEffect, useRef } from 'react';
import { track } from './track';

/** One `view` per page opened; renders nothing. */
export function TrackView({
  city,
  targetType,
  targetId,
}: {
  city: string;
  targetType: InteractionInput['targetType'];
  targetId: string;
}) {
  // Development runs effects twice; the ref keeps it to one count per page.
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === targetId) return;
    sent.current = targetId;
    track(city, { targetType, targetId, kind: 'view' });
  }, [city, targetType, targetId]);
  return null;
}
