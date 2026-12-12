'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '../../lib/browser-api';
import { type AuthErrorKey, authErrorKey } from './error-key';
import { FormError, Notice } from './form-parts';

/** Asks for a new verification email (POST /v1/auth/email/resend). Needs a session. */
export function ResendButton() {
  const t = useTranslations('auth');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<AuthErrorKey | null>(null);

  async function resend() {
    setState('busy');
    setError(null);
    try {
      await api.post('/v1/auth/email/resend');
      setState('sent');
    } catch (failure) {
      setError(authErrorKey(failure));
      setState('idle');
    }
  }

  return (
    <div className="space-y-2">
      {state === 'sent' ? (
        <Notice>{t('resent')}</Notice>
      ) : (
        <button
          type="button"
          onClick={() => void resend()}
          disabled={state === 'busy'}
          className="rounded-xl border border-dark px-4 py-2 text-sm font-medium hover:bg-dark/5 disabled:opacity-60"
        >
          {state === 'busy' ? t('sending') : t('resend')}
        </button>
      )}
      <FormError>{error ? t(`errors.${error}`) : null}</FormError>
    </div>
  );
}
