'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { PlaceList } from '../../../features/places/place-list';
import { NO_FILTERS, type PlaceFilters } from '../../../features/places/place-list-query';
import { usePlaceList } from '../../../features/places/use-place-list';

/** /{city}/escapadas: the getaways of the city, every status, newest change first. */
export default function GetawaysPage() {
  const { city } = useParams<{ city: string }>();
  const [filters, setFilters] = useState<PlaceFilters>(NO_FILTERS);
  const { state, reload, loadMore } = usePlaceList(city, filters, 'getaway');

  return (
    <PlaceList
      city={city}
      kind="getaway"
      state={state}
      filters={filters}
      onFilters={setFilters}
      onRetry={reload}
      onLoadMore={loadMore}
    />
  );
}
