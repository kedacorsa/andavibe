'use client';

import { AuditScreen } from '../../../features/audit/audit-screen';
import { useCity } from '../../../features/shell/city-shell';

/** /{city}/bitacora: the audit log of the city. Admin only. */
export default function AuditPage() {
  const { city } = useCity();
  return <AuditScreen city={city.slug} />;
}
