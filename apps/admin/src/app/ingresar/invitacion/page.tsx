'use client';

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@andavibe/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type SyntheticEvent, Suspense, useState } from 'react';
import { Button } from '../../../components/button';
import { Field } from '../../../components/field';
import { Loading, Notice } from '../../../components/status';
import { api } from '../../../lib/client';
import {
  inviteErrorText,
  type InviteProblem,
  inviteProblemOf,
  tokenLooksValid,
} from '../../../features/auth/invite-errors';
import { messages } from '../../../lib/messages';

function AcceptInvite() {
  const t = messages.invite;
  const token = useSearchParams().get('token') ?? '';
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<InviteProblem | null>(null);
  const ready =
    name.trim() !== '' &&
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH;

  if (!token) return <Notice title={t.title}>{t.missingToken}</Notice>;
  // A broken link is said at once, before any try that could count against a limit.
  const linkProblem = tokenLooksValid(token) ? problem : 'invalid';
  if (linkProblem) {
    return (
      <Notice
        title={t.title}
        {...(linkProblem === 'used'
          ? {
              action: (
                <Link href="/ingresar" className="underline">
                  {t.goToLogin}
                </Link>
              ),
            }
          : {})}
      >
        {t.problems[linkProblem]}
      </Notice>
    );
  }
  if (done) {
    return (
      <Notice
        title={t.title}
        action={
          <Link href="/ingresar" className="underline">
            {t.goToLogin}
          </Link>
        }
      >
        {t.done}
      </Notice>
    );
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    api
      .post('/v1/auth/invite/accept', { token, name: name.trim(), password })
      .then(() => {
        setDone(true);
      })
      .catch((failure: unknown) => {
        setProblem(inviteProblemOf(failure));
        setError(inviteErrorText(failure));
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <section className="mx-auto max-w-md p-8">
      <h1 className="mb-2 font-heading text-2xl font-extrabold">{t.title}</h1>
      <p className="mb-6 text-sm text-dark/80">{t.intro}</p>
      <form onSubmit={submit}>
        <Field
          label={t.name}
          name="name"
          autoComplete="name"
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Field
          label={t.password}
          name="password"
          type="password"
          autoComplete="new-password"
          hint={t.passwordHint}
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
        {error ? (
          <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={busy || !ready}>
          {busy ? t.submitting : t.submit}
        </Button>
      </form>
    </section>
  );
}

/**
 * /ingresar/invitacion?token=…: the link of the invitation email (D-054). Open to anyone
 * with the link; the API checks the token once. Two-factor comes at the first sign-in.
 */
export default function InvitePage() {
  return (
    <main>
      <Suspense fallback={<Loading />}>
        <AcceptInvite />
      </Suspense>
    </main>
  );
}
