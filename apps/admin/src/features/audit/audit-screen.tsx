'use client';

import type { AuditEntry } from '@andavibe/shared';
import { useState } from 'react';
import { Button } from '../../components/button';
import { ErrorNotice, Loading } from '../../components/status';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { usePagedList } from '../../lib/use-api-data';

const dateFormat = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
const ENTITIES = Object.keys(messages.audit.entities) as (keyof typeof messages.audit.entities)[];

/** The path of the city audit log, newest first, filtered by what changed. */
export function auditPath(city: string, entityType: string): string {
  const base = `/v1/${encodeURIComponent(city)}/admin/audit`;
  return entityType ? `${base}?entityType=${encodeURIComponent(entityType)}` : base;
}

/** /{city}/bitacora: every write of the panel, with who and when (rule 5 of 05-permisos.md). */
export function AuditScreen({ city }: { city: string }) {
  const t = messages.audit;
  const [entityType, setEntityType] = useState('');
  const { state, reload, loadMore } = usePagedList<AuditEntry>(auditPath(city, entityType));

  let body;
  if (state.status === 'loading') body = <Loading />;
  else if (state.status === 'error') body = <ErrorNotice error={state.error} onRetry={reload} />;
  else if (state.items.length === 0) {
    body = <p className="p-8 text-center">{entityType ? t.noResults : t.empty}</p>;
  } else {
    body = (
      <>
        <table className="w-full border-collapse overflow-hidden rounded-md bg-white text-left text-sm">
          <thead>
            <tr className="border-b border-dark/10">
              <th scope="col" className="px-4 py-3">
                {t.columns.when}
              </th>
              <th scope="col" className="px-4 py-3">
                {t.columns.who}
              </th>
              <th scope="col" className="px-4 py-3">
                {t.columns.what}
              </th>
            </tr>
          </thead>
          <tbody>
            {state.items.map((entry) => (
              <tr key={entry.id} className="border-b border-dark/5 align-top last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">
                  <time dateTime={entry.createdAt}>
                    {dateFormat.format(new Date(entry.createdAt))}
                  </time>
                </td>
                <td className="px-4 py-3">{entry.actor?.name ?? t.unknownActor}</td>
                <td className="px-4 py-3">
                  <code>{entry.action}</code>
                  {entry.changes ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs underline">{t.details}</summary>
                      <pre className="mt-1 max-w-xl overflow-x-auto text-xs whitespace-pre-wrap">
                        {JSON.stringify(entry.changes, null, 2)}
                      </pre>
                    </details>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {state.moreError ? (
          <p role="alert" className="mt-4 text-center text-sm">
            {errorText(state.moreError)}
          </p>
        ) : null}
        {state.nextCursor ? (
          <div className="mt-4 text-center">
            <Button variant="plain" onClick={loadMore} disabled={state.loadingMore}>
              {state.loadingMore ? messages.common.loadingMore : messages.common.loadMore}
            </Button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.title}</h1>
      <label htmlFor="audit-entity" className="mb-4 block">
        <span className="mb-1 block text-sm font-semibold">{t.filter}</span>
        <select
          id="audit-entity"
          value={entityType}
          onChange={(event) => {
            setEntityType(event.target.value);
          }}
          className="rounded-md border border-dark/30 bg-white px-3 py-2"
        >
          <option value="">{t.filterAll}</option>
          {ENTITIES.map((entity) => (
            <option key={entity} value={entity}>
              {t.entities[entity]}
            </option>
          ))}
        </select>
      </label>
      {body}
    </div>
  );
}
