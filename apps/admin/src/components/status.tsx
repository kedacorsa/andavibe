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

/** Codes where trying again gives the same answer. */
const FINAL = new Set(['not_found', 'forbidden', 'validation_failed']);
/** Codes that need a new sign-in. */
const SIGNED_OUT = new Set(['unauthenticated', 'mfa_required']);

/**
 * The error state: a clear text for the error code and the way out that fits it. A lost
 * session leads to sign-in; an answer that will not change offers `back`, if given; anything
 * else, such as a network failure, offers to try again.
 */
export function ErrorNotice({
  error,
  onRetry,
  back,
}: {
  error: unknown;
  onRetry?: () => void;
  back?: { href: string; label: string };
}) {
  const code = (error as { code?: unknown } | null)?.code;
  const signedOut = typeof code === 'string' && SIGNED_OUT.has(code);
  const final = typeof code === 'string' && FINAL.has(code);
  return (
    <div role="alert" className="mx-auto max-w-md p-8 text-center">
      <p className="mb-4">{errorText(error)}</p>
      {signedOut ? (
        // A full page load, so the session is read again from the API.
        <a href="/ingresar" className="underline">
          {messages.common.signInAgain}
        </a>
      ) : final ? (
        back ? (
          <a href={back.href} className="underline">
            {back.label}
          </a>
        ) : null
      ) : onRetry ? (
        <Button onClick={onRetry}>{messages.common.retry}</Button>
      ) : null}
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
