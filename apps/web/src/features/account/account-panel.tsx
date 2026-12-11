'use client';

import { type Locale, LOCALES, type Me } from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { type SubmitEvent, useState } from 'react';
import { getPathname, Link, useRouter } from '../../i18n/navigation';
import { ApiError, api } from '../../lib/browser-api';
import { DEFAULT_CITY } from '../../lib/config';
import { useSession } from '../../lib/session';
import { Field, FormError, Notice, SubmitButton } from './form-parts';
import { RequireSession } from './require-session';
import { ResendButton } from './resend-button';

type DeleteError = 'superadmin' | 'lastAdmin' | 'mfa' | 'generic';

/**
 * Leaves for the home page with a full load, so no screen that needs the session gets to
 * send the visitor to sign in on the way out.
 */
function leaveHome(locale: Locale): void {
  window.location.assign(getPathname({ href: '/', locale }));
}

/** Why the API refused to delete the account (D-079), from its code, never its message. */
function deleteErrorOf(error: unknown): DeleteError {
  if (!(error instanceof ApiError)) return 'generic';
  if (error.code === 'mfa_required') return 'mfa';
  const detail = error.details.find((d) => d.path === 'user');
  if (detail?.code === 'superadmin') return 'superadmin';
  if (detail?.code === 'last_admin') return 'lastAdmin';
  return 'generic';
}

function ProfileForm({ me }: { me: Me }) {
  const t = useTranslations('account');
  const languages = useTranslations('language.names');
  const router = useRouter();
  const { setMe } = useSession();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const locale = form.get('locale') as Locale;
    setBusy(true);
    setSaved(false);
    setFailed(false);
    try {
      const { data } = await api.patch<{ data: Me }>('/v1/me', { name: form.get('name'), locale });
      setMe(data);
      setSaved(true);
      // The site follows the language of the account.
      if (locale !== me.locale) router.replace('/account', { locale });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <h2 className="font-heading text-lg">{t('profile')}</h2>
      <Field id="name" label={t('name')} defaultValue={me.name} maxLength={100} required />
      <div className="space-y-1">
        <label htmlFor="locale" className="block text-sm font-medium">
          {t('language')}
        </label>
        <select
          id="locale"
          name="locale"
          defaultValue={me.locale}
          className="w-full rounded-xl border border-dark/30 bg-white px-3 py-2.5"
        >
          {LOCALES.map((locale) => (
            <option key={locale} value={locale}>
              {languages(locale)}
            </option>
          ))}
        </select>
      </div>
      {saved ? <Notice>{t('saved')}</Notice> : null}
      <FormError>{failed ? t('errors.generic') : null}</FormError>
      <SubmitButton busy={busy}>{t('save')}</SubmitButton>
    </form>
  );
}

function DeleteAccount() {
  const t = useTranslations('account');
  const locale = useLocale();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DeleteError | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.delete('/v1/me');
      leaveHome(locale);
    } catch (failure) {
      setError(deleteErrorOf(failure));
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="delete-title"
      className="space-y-3 rounded-2xl border border-dark/20 p-4"
    >
      <h2 id="delete-title" className="font-heading text-lg">
        {t('deleteTitle')}
      </h2>
      <p className="text-sm">{t('deleteIntro')}</p>
      {asking ? (
        <div className="space-y-3">
          <p role="alert" className="font-medium">
            {t('deleteConfirm')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void remove()}
              disabled={busy}
              className="rounded-xl bg-dark px-4 py-2 text-sm font-medium text-surface disabled:opacity-60"
            >
              {t('deleteYes')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAsking(false);
              }}
              className="rounded-xl border border-dark px-4 py-2 text-sm"
            >
              {t('deleteCancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAsking(true);
          }}
          className="rounded-xl border border-dark px-4 py-2 text-sm font-medium hover:bg-dark/5"
        >
          {t('deleteButton')}
        </button>
      )}
      <FormError>{error ? t(`errors.${error}`) : null}</FormError>
    </section>
  );
}

/** Mi cuenta: details, verification, sign-out and deletion (docs/04-pantallas.md). */
function AccountPanel({ me }: { me: Me }) {
  const t = useTranslations('account');
  const locale = useLocale();

  async function signOut() {
    await api.post('/v1/auth/logout').catch(() => undefined);
    leaveHome(locale);
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-sm">{t('email')}</p>
        <p className="font-medium">{me.email}</p>
      </div>
      {me.emailVerified ? null : (
        <div className="space-y-3">
          <p>{t('unverified')}</p>
          <ResendButton />
        </div>
      )}
      <Link
        href={{ pathname: '/[city]/saved', params: { city: DEFAULT_CITY } }}
        className="inline-block font-medium underline"
      >
        {t('savedLink')}
      </Link>
      <ProfileForm me={me} />
      <button
        type="button"
        onClick={() => void signOut()}
        className="w-full rounded-xl border border-dark px-4 py-3 font-medium hover:bg-dark/5"
      >
        {t('signOut')}
      </button>
      <DeleteAccount />
    </div>
  );
}

/** The account behind its sign-in check, all in the browser. */
export function AccountScreen() {
  return <RequireSession here="/account">{(me) => <AccountPanel me={me} />}</RequireSession>;
}
