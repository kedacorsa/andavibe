import type { ReactNode } from 'react';
import { errorText } from '../lib/errors';
import { messages } from '../lib/messages';
import { Button } from './button';

/** The loading state every screen shows while it waits for the API. */
export function Loading() {
  return (
    <p role="status" className="p-8 text-center text-dark/70">
      {messages.common.loading}
    </p>
  );
}

/** The error state: a clear text for the error code, and a way to try again. */
export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md p-8 text-center">
      <p className="mb-4">{errorText(error)}</p>
      {onRetry ? <Button onClick={onRetry}>{messages.common.retry}</Button> : null}
    </div>
  );
}

/** A titled message, for empty states and "no access" screens. */
export function Notice({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-md p-8 text-center">
      <h1 className="mb-2 font-heading text-2xl font-extrabold">{title}</h1>
      {children ? <p className="mb-4 text-dark/80">{children}</p> : null}
      {action}
    </section>
  );
}
