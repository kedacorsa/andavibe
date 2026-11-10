'use client';

import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field } from '../../components/field';
import { messages } from '../../lib/messages';

export interface MfaSetupView {
  /** The otpauth link drawn as a QR image (a data URL), once it is ready. */
  qr: string | null;
  secret: string;
}

interface Props {
  onSubmit: (code: string) => void;
  busy: boolean;
  error: string | null;
  /** Present the first time, when the account still has to add the secret to its app. */
  setup: MfaSetupView | null;
}

/** Step two of the way in: the six-digit code, with the QR on first use (D-037). */
export function VerifyForm({ onSubmit, busy, error, setup }: Props) {
  const t = messages.verify;
  const [code, setCode] = useState('');

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    onSubmit(code);
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm p-8" noValidate>
      <h1 className="mb-2 font-heading text-2xl font-extrabold">
        {setup ? t.setupTitle : t.title}
      </h1>
      <p className="mb-6 text-dark/80">{setup ? t.setupIntro : t.intro}</p>
      {setup ? (
        <div className="mb-6 rounded-md bg-white p-4 text-center">
          {setup.qr ? (
            // A data URL built in the browser: the secret never goes to an image service.
            <img src={setup.qr} alt={t.setupQrAlt} width={200} height={200} className="mx-auto" />
          ) : null}
          <p className="mt-3 text-sm font-semibold">{t.setupSecret}</p>
          <code className="break-all text-sm">{setup.secret}</code>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          {error}
        </p>
      ) : null}
      <Field
        label={t.code}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        value={code}
        onChange={(event) => {
          setCode(event.target.value.replace(/\D/g, ''));
        }}
      />
      <Button type="submit" disabled={busy || code.length !== 6} className="w-full">
        {busy ? t.submitting : t.submit}
      </Button>
    </form>
  );
}
