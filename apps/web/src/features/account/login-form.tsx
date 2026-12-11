'use client';

import type { Locale, Me } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { type SubmitEvent, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/browser-api';
import { landingOf } from '../../lib/next-path';
import { useSession } from '../../lib/session';
import { type AuthErrorKey, authErrorKey } from './error-key';
import { Field, FormError, SubmitButton } from './form-parts';
import { GoogleButton } from './google-button';

/** Email and password, or Google. On success it goes back to `next`. */
export function LoginForm({
  locale,
  next,
  googleFailed,
}: {
  locale: Locale;
  next: string | null;
  googleFailed: boolean;
}) {
  const t = useTranslations('auth');
  const router = useRouter();
  const { setMe } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post<{ data: Me }>('/v1/auth/login', {
        email: form.get('email'),
        password: form.get('password'),
      });
      setMe(data);
      router.push(landingOf(next, locale));
    } catch (failure) {
      setError(authErrorKey(failure));
      setBusy(false);
    }
  }

  const query = next ? { next } : undefined;
  return (
    <div className="space-y-5">
      {googleFailed ? <FormError>{t('googleFailed')}</FormError> : null}
      <GoogleButton locale={locale} next={next} />
      <p className="text-center text-sm">{t('or')}</p>
      <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
        <Field id="email" type="email" label={t('email')} autoComplete="email" required />
        <Field
          id="password"
          type="password"
          label={t('password')}
          autoComplete="current-password"
          required
        />
        <FormError>{error ? t(`errors.${error}`) : null}</FormError>
        <SubmitButton busy={busy}>{busy ? t('sending') : t('submitLogin')}</SubmitButton>
      </form>
      <p className="text-sm">
        <Link href="/reset" className="underline">
          {t('forgotLink')}
        </Link>
      </p>
      <p className="text-sm">
        {t('noAccount')}{' '}
        <Link href={{ pathname: '/signup', query }} className="font-medium underline">
          {t('signupLink')}
        </Link>
      </p>
    </div>
  );
}
