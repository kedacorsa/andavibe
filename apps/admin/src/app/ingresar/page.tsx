'use client';

import type { Me } from '@andavibe/shared';
import { useState } from 'react';
import { LoginForm } from '../../features/auth/login-form';
import { SessionGate } from '../../features/auth/session-gate';
import { ApiError } from '../../lib/api';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { useSession } from '../../lib/session';

/** /ingresar: email and password. The gate moves the visitor on once the API answers. */
export default function LoginPage() {
  const { setMe } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function signIn(credentials: { email: string; password: string }) {
    setBusy(true);
    setError(null);
    api
      .post<{ data: Me }>('/v1/auth/login', credentials)
      .then(({ data }) => {
        setMe(data);
      })
      .catch((failure: unknown) => {
        const wrong = failure instanceof ApiError && failure.code === 'unauthenticated';
        setError(wrong ? messages.login.wrongCredentials : errorText(failure));
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <main>
      <SessionGate screen="login">
        {() => <LoginForm onSubmit={signIn} busy={busy} error={error} />}
      </SessionGate>
    </main>
  );
}
