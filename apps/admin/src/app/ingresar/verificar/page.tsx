'use client';

import type { Me, MfaSetup } from '@andavibe/shared';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { Loading } from '../../../components/status';
import { SessionGate } from '../../../features/auth/session-gate';
import { type MfaSetupView, VerifyForm } from '../../../features/auth/verify-form';
import { ApiError } from '../../../lib/api';
import { api } from '../../../lib/client';
import { errorText } from '../../../lib/errors';
import { messages } from '../../../lib/messages';
import { useSession } from '../../../lib/session';

/** The text for a refused code. A 401 here means the 10-minute session ran out (D-037). */
function verifyError(failure: unknown): string {
  if (failure instanceof ApiError) {
    if (failure.details.some((detail) => detail.code === 'invalid_code')) {
      return messages.verify.invalidCode;
    }
    if (failure.code === 'unauthenticated') return messages.verify.expired;
  }
  return errorText(failure);
}

function CodeStep({ me }: { me: Me }) {
  const { setMe, reload } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<MfaSetupView | null>(null);
  const requested = useRef(false);
  const needsSetup = me.mfa === 'setup_required';

  // First time: ask the API for a secret, once, and draw it as a QR in the browser.
  useEffect(() => {
    if (!needsSetup || requested.current) return;
    requested.current = true;
    api
      .post<{ data: MfaSetup }>('/v1/auth/2fa/setup')
      .then(async ({ data }) => {
        setSetup({ qr: null, secret: data.secret });
        const qr = await QRCode.toDataURL(data.otpauthUri, { width: 200, margin: 1 });
        setSetup({ qr, secret: data.secret });
      })
      .catch((failure: unknown) => {
        setError(verifyError(failure));
      });
  }, [needsSetup]);

  function verify(code: string) {
    setBusy(true);
    setError(null);
    api
      .post<{ data: Me }>('/v1/auth/2fa/verify', { code })
      .then(({ data }) => {
        setMe(data);
      })
      .catch((failure: unknown) => {
        setError(verifyError(failure));
        // An expired session sends the visitor back to the password.
        if (failure instanceof ApiError && failure.code === 'unauthenticated') reload();
      })
      .finally(() => {
        setBusy(false);
      });
  }

  // First time: wait for the secret before asking for a code from an app that lacks it.
  if (needsSetup && !setup && !error) return <Loading />;
  return (
    <VerifyForm onSubmit={verify} busy={busy} error={error} setup={needsSetup ? setup : null} />
  );
}

/** /ingresar/verificar: the two-factor code, and its setup the first time. */
export default function VerifyPage() {
  return (
    <main>
      <SessionGate screen="verify">{(me) => (me ? <CodeStep me={me} /> : null)}</SessionGate>
    </main>
  );
}
