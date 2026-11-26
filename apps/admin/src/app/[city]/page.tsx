'use client';

import type { Dashboard } from '@andavibe/shared';
import { useParams } from 'next/navigation';
import { ErrorNotice, Loading } from '../../components/status';
import { DashboardView } from '../../features/dashboard/dashboard-view';
import { useApiData } from '../../lib/use-api-data';

/** /{city}: the dashboard, for editor and up (D-055). */
export default function DashboardPage() {
  const { city } = useParams<{ city: string }>();
  const { state, reload } = useApiData<Dashboard>(
    `/v1/${encodeURIComponent(city)}/admin/dashboard`,
  );

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  return <DashboardView city={city} dashboard={state.data} />;
}
