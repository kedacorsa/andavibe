'use client';

import type { Locale } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { type SubmitEvent, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/browser-api';
import { type AuthErrorKey, authErrorKey } from './error-key';
import { Field, FormError, Notice, SubmitButton } from './form-parts';
import { Turnstile } from './turnstile';

/** Without a token: asks for the email. The answer is the same whether the account exists. */
export function ForgotForm({ locale }: { locale: Locale }) {
  const t = useTranslations('auth');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!captcha) {
      setError('captcha');
      return;
    }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api.post('/v1/auth/password/forgot', {
        email: form.get('email'),
        locale,
        captchaToken: captcha,
      });
      setSent(true);
    } catch (failure) {
      setError(authErrorKey(failure));
      setRound((count) => count + 1);
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <Notice>{t('forgotSent')}</Notice>;
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
      <Field id="email" type="email" label={t('email')} autoComplete="email" required />
      <Turnstile onToken={setCaptcha} round={round} />
      <FormError>{error ? t(`errors.${error}`) : null}</FormError>
      <SubmitButton busy={busy}>{busy ? t('sending') : t('forgotSubmit')}</SubmitButton>
    </form>
  );
}

/** With the token of the email: the new password. */
export function ResetForm({ token }: { token: string }) {
  const t = useTranslations('auth');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api.post('/v1/auth/password/reset', { token, password: form.get('password') });
      setDone(true);
    } catch (failure) {
      setError(authErrorKey(failure));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Notice>{t('resetDone')}</Notice>
        <Link href="/login" className="font-medium underline">
          {t('loginLink')}
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
      <Field
        id="password"
        type="password"
        label={t('newPassword')}
        hint={t('passwordHint')}
        autoComplete="new-password"
        minLength={10}
        maxLength={128}
        required
      />
      <FormError>{error ? t(`errors.${error}`) : null}</FormError>
      <SubmitButton busy={busy}>{busy ? t('sending') : t('resetSubmit')}</SubmitButton>
    </form>
  );
}
