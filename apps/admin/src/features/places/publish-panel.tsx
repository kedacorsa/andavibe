'use client';

import type { ContentStatus, PublishIssue } from '@andavibe/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../components/button';
import { messages } from '../../lib/messages';
import { fieldId, issueText } from './place-form-model';

export type PlaceAction = 'save' | 'publish' | 'unpublish' | 'archive';

interface Props {
  /** Null while the place has not been saved for the first time. */
  status: ContentStatus | null;
  missing: PublishIssue[];
  dirty: boolean;
  /** The action running right now, if any. */
  busy: PlaceAction | null;
  canSave: boolean;
  onAction: (action: PlaceAction) => void;
  /** The text of each pending item; places by default, routes give their own. */
  describe?: (issue: PublishIssue) => string;
}

/** "No se puede publicar todavía: faltan 3 datos." */
export function cannotPublishText(count: number): string {
  const t = messages.placeForm;
  return count === 1 ? t.cannotPublishOne : t.cannotPublishMany.replace('{n}', String(count));
}

/** The refusal of Publish, above the box, so nobody wonders why nothing happened. */
export function PublishBlocked({ count }: { count: number }) {
  return (
    <p role="alert" className="mb-3 rounded-md bg-cta/10 p-3 text-sm font-semibold">
      {cannotPublishText(count)}
    </p>
  );
}

/**
 * Takes the eyes and the keyboard to what is missing: the list scrolls into view and gets
 * the focus, so a screen reader reads it next.
 */
export function showPending(): void {
  const list = document.getElementById('pending');
  if (!list) return;
  list.scrollIntoView({ behavior: 'smooth', block: 'center' });
  list.focus({ preventScroll: true });
}

/** What publishing still needs, each item linked to its field (docs/04-pantallas.md). */
export function PendingList({
  missing,
  describe = issueText,
}: Pick<Props, 'missing' | 'describe'>) {
  const t = messages.placeForm;
  return (
    <section aria-labelledby="pending-title" id="pending" tabIndex={-1} className="mb-4">
      <h2 id="pending-title" className="mb-2 font-semibold">
        {t.pendingTitle}
      </h2>
      {missing.length === 0 ? (
        <p className="text-sm">{t.pendingNone}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {missing.map((issue) => (
            <li key={issue.path}>
              <a href={`#${fieldId(issue.path)}`} className="underline">
                {describe(issue)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Status, what is missing, and the actions the status allows. Publish stays clickable with
 * things missing: it then says so above the box and takes the focus to the list, instead
 * of calling the API.
 */
export function PublishPanel({ status, missing, dirty, busy, canSave, onAction, describe }: Props) {
  const t = messages.placeForm;
  const working = busy !== null;
  const [blocked, setBlocked] = useState(false);
  // Once nothing is missing, the refusal no longer applies.
  useEffect(() => {
    if (missing.length === 0) setBlocked(false);
  }, [missing.length]);

  function publish() {
    if (missing.length > 0) {
      setBlocked(true);
      showPending();
      return;
    }
    onAction('publish');
  }

  return (
    <>
      {blocked && missing.length > 0 ? <PublishBlocked count={missing.length} /> : null}
      <aside className="mb-8 rounded-md border border-dark/15 bg-white p-4">
        <p className="mb-3 text-sm">
          <span className="font-semibold">{t.statusLabel}:</span>{' '}
          {messages.places.statuses[status ?? 'draft']}
          {dirty ? <span className="ml-2 text-cta">{t.unsaved}</span> : null}
        </p>
        {status === 'archived' ? null : (
          <PendingList missing={missing} {...(describe ? { describe } : {})} />
        )}
        <div className="flex flex-wrap gap-2">
          {status === 'archived' ? null : (
            <Button
              disabled={working || !canSave}
              variant={status === 'published' ? 'primary' : 'plain'}
              onClick={() => {
                onAction('save');
              }}
            >
              {busy === 'save' ? t.saving : status === 'published' ? t.save : t.saveDraft}
            </Button>
          )}
          {status === 'draft' ? (
            <Button disabled={working || !canSave} onClick={publish}>
              {busy === 'publish' ? t.publishing : t.publish}
            </Button>
          ) : null}
          {status === 'published' || status === 'archived' ? (
            <Button
              variant="plain"
              disabled={working}
              onClick={() => {
                onAction('unpublish');
              }}
            >
              {status === 'archived' ? t.restore : t.unpublish}
            </Button>
          ) : null}
          {status === 'draft' || status === 'published' ? (
            <Button
              variant="plain"
              disabled={working}
              onClick={() => {
                onAction('archive');
              }}
            >
              {t.archive}
            </Button>
          ) : null}
        </div>
      </aside>
    </>
  );
}
