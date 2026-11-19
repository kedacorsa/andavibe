'use client';

import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field } from '../../components/field';
import { messages } from '../../lib/messages';

interface Props {
  onSubmit: (credentials: { email: string; password: string }) => void;
  busy: boolean;
  /** Text to show above the form after a failed attempt. */
  error: string | null;
}

/** Step one of the way in: email and password. */
export function LoginForm({ onSubmit, busy, error }: Props) {
  const t = messages.login;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    onSubmit({ email, password });
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm p-8" noValidate>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.title}</h1>
      {error ? (
        <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          {error}
        </p>
      ) : null}
      <Field
        label={t.email}
        name="email"
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
      />
      <Field
        label={t.password}
        name="password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
        }}
      />
      <Button type="submit" disabled={busy || !email || !password} className="w-full">
        {busy ? t.submitting : t.submit}
      </Button>
    </form>
  );
}
