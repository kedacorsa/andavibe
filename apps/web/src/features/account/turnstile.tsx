'use client';

import { useLocale } from 'next-intl';
import { useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../../lib/config';

interface TurnstileApi {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      language: string;
      appearance: 'interaction-only';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

/** Loads Cloudflare's script once per visit, only on the pages that need it (D-081). */
function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('turnstile missing'));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('turnstile failed to load'));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * The captcha of sign-up and recovery. It only shows itself when Cloudflare needs the visitor
 * to act; otherwise it hands over a token in silence. A token works once: change `round` after
 * each submit to get a new one.
 */
export function Turnstile({
  onToken,
  round,
}: {
  onToken: (token: string | null) => void;
  round: number;
}) {
  const locale = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;

  useEffect(() => {
    const element = box.current;
    if (!element || !TURNSTILE_SITE_KEY) return;
    let widgetId: string | null = null;
    let active = true;
    callback.current(null);
    loadTurnstile()
      .then((turnstile) => {
        if (!active) return;
        widgetId = turnstile.render(element, {
          sitekey: TURNSTILE_SITE_KEY,
          language: locale,
          appearance: 'interaction-only',
          callback: (token) => {
            callback.current(token);
          },
          'expired-callback': () => {
            callback.current(null);
          },
          'error-callback': () => {
            callback.current(null);
          },
        });
      })
      .catch(() => {
        callback.current(null);
      });
    return () => {
      active = false;
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [locale, round]);

  return <div ref={box} />;
}
