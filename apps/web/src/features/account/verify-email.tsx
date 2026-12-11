'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/browser-api';
import { useSession } from '../../lib/session';
import { type AuthErrorKey, authErrorKey } from './error-key';
import { FormError, Notice } from './form-parts';
import { ResendButton } from './resend-button';

/** Confirms the email as soon as the page opens; on failure offers a new link (D-078). */
export function VerifyEmail({ token }: { token: string | null }) {
  const t = useTranslations('auth');
  const { state: session, refresh } = useSession();
  const [state, setState] = useState<'working' | 'done' | AuthErrorKey>(
    token ? 'working' : 'invalidToken',
  );
  // A token works once: the request must not repeat when React runs the effect again.
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    void api
      .post('/v1/auth/email/verify', { token })
      .then(() => {
        setState('done');
        refresh();
      })
      .catch((failure: unknown) => {
        setState(authErrorKey(failure));
      });
  }, [token, refresh]);

  if (state === 'working') return <p role="status">{t('verifying')}</p>;
  if (state === 'done') return <Notice>{t('verified')}</Notice>;
  const signedIn = session.status === 'ready' && session.me !== null;
  return (
    <div className="space-y-4">
      <FormError>{t(`errors.${state}`)}</FormError>
      {signedIn ? (
        <ResendButton />
      ) : (
        <p className="text-sm">
          {t('verifyNeedsLogin')}{' '}
          <Link href="/login" className="font-medium underline">
            {t('loginLink')}
          </Link>
        </p>
      )}
    </div>
  );
}
