'use client';

import type { Locale, Me } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { type SubmitEvent, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/browser-api';
import { landingOf } from '../../lib/next-path';
import { useSession } from '../../lib/session';
import { type AuthErrorKey, authErrorKey } from './error-key';
import { Field, FormError, Notice, SubmitButton } from './form-parts';
import { GoogleButton } from './google-button';
import { ResendButton } from './resend-button';
import { Turnstile } from './turnstile';

/**
 * Name, email and password, with the Turnstile captcha. The account is signed in at once; a
 * notice asks to confirm the email (D-078).
 */
export function SignupForm({ locale, next }: { locale: Locale; next: string | null }) {
  const t = useTranslations('auth');
  const { setMe } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [created, setCreated] = useState<Me | null>(null);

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
      const { data } = await api.post<{ data: Me }>('/v1/auth/register', {
        name: form.get('name'),
        email: form.get('email'),
        password: form.get('password'),
        locale,
        captchaToken: captcha,
      });
      setMe(data);
      setCreated(data);
    } catch (failure) {
      setError(authErrorKey(failure));
      // The token was spent on this try.
      setRound((count) => count + 1);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="space-y-4">
        <Notice>{t('signupDone', { name: created.name })}</Notice>
        <p>{t('verifyNotice', { email: created.email })}</p>
        <ResendButton />
        <a
          href={landingOf(next, locale)}
          className="block rounded-xl bg-cta px-4 py-3 text-center font-medium text-dark hover:brightness-95"
        >
          {t('continue')}
        </a>
      </div>
    );
  }

  const query = next ? { next } : undefined;
  return (
    <div className="space-y-5">
      <GoogleButton locale={locale} next={next} />
      <p className="text-center text-sm">{t('or')}</p>
      <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
        <Field id="name" label={t('name')} autoComplete="name" maxLength={100} required />
        <Field id="email" type="email" label={t('email')} autoComplete="email" required />
        <Field
          id="password"
          type="password"
          label={t('password')}
          hint={t('passwordHint')}
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          required
        />
        <p className="text-sm">
          {t.rich('terms', {
            terms: (chunks) => (
              <Link href="/terms" className="underline">
                {chunks}
              </Link>
            ),
            privacy: (chunks) => (
              <Link href="/privacy" className="underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
        <Turnstile onToken={setCaptcha} round={round} />
        <FormError>{error ? t(`errors.${error}`) : null}</FormError>
        <SubmitButton busy={busy}>{busy ? t('sending') : t('submitSignup')}</SubmitButton>
      </form>
      <p className="text-sm">
        {t('haveAccount')}{' '}
        <Link href={{ pathname: '/login', query }} className="font-medium underline">
          {t('loginLink')}
        </Link>
      </p>
    </div>
  );
}
