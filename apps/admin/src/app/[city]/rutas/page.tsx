'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { NO_FILTERS, type PlaceFilters } from '../../../features/places/place-list-query';
import { RouteList } from '../../../features/routes/route-list';
import { useRouteList } from '../../../features/routes/use-route-list';

/** /{city}/rutas: the routes of the city, every status, newest change first. */
export default function RoutesPage() {
  const { city } = useParams<{ city: string }>();
  const [filters, setFilters] = useState<PlaceFilters>(NO_FILTERS);
  const { state, reload, loadMore } = useRouteList(city, filters);

  return (
    <RouteList
      city={city}
      state={state}
      filters={filters}
      onFilters={setFilters}
      onRetry={reload}
      onLoadMore={loadMore}
    />
  );
}
