import { AppError } from './errors';

/** What the API keeps from a Google account (D-078). */
export interface GoogleProfile {
  /** Google's stable id of the account: `sub`. */
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

/** OpenID Connect with Google: the sign-in address and the code exchange. */
export interface GoogleOAuth {
  authorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  exchange(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<GoogleProfile>;
}

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const TIMEOUT_MS = 5_000;

interface IdTokenClaims {
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
}

/**
 * Reads the ID token. It comes straight from Google's token endpoint over TLS, in answer to our
 * own request with the client secret, so OpenID Connect (Core 3.1.3.7) lets the client trust it
 * without checking the signature. Issuer, audience and expiry are still checked.
 */
export function readIdToken(idToken: string, clientId: string, now = Date.now()): GoogleProfile {
  const payload = idToken.split('.')[1];
  if (!payload) throw new AppError('unauthenticated', 'Respuesta de Google inválida');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as IdTokenClaims;
  const valid =
    typeof claims.iss === 'string' &&
    ISSUERS.has(claims.iss) &&
    claims.aud === clientId &&
    typeof claims.exp === 'number' &&
    claims.exp * 1000 > now &&
    typeof claims.sub === 'string' &&
    typeof claims.email === 'string';
  if (!valid) throw new AppError('unauthenticated', 'Respuesta de Google inválida');
  const email = claims.email as string;
  return {
    subject: claims.sub as string,
    email: email.toLowerCase(),
    emailVerified: claims.email_verified === true,
    name:
      typeof claims.name === 'string' && claims.name.trim()
        ? claims.name.trim()
        : (email.split('@')[0] ?? email),
  };
}

export function createGoogleOAuth(options: {
  clientId: string;
  clientSecret: string;
  fetch?: typeof fetch;
}): GoogleOAuth {
  const send = options.fetch ?? fetch;
  return {
    authorizeUrl({ state, codeChallenge, redirectUri }) {
      const url = new URL(AUTHORIZE);
      url.search = new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      }).toString();
      return url.href;
    },
    async exchange({ code, codeVerifier, redirectUri }) {
      const res = await send(TOKEN, {
        method: 'POST',
        body: new URLSearchParams({
          code,
          code_verifier: codeVerifier,
          client_id: options.clientId,
          client_secret: options.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new AppError('unauthenticated', 'Google rechazó el código');
      const body = (await res.json()) as { id_token?: unknown };
      if (typeof body.id_token !== 'string') {
        throw new AppError('unauthenticated', 'Respuesta de Google inválida');
      }
      return readIdToken(body.id_token, options.clientId);
    },
  };
}

/** For tests: hands back the profile registered for a code, and records the last address. */
export class MemoryGoogle implements GoogleOAuth {
  readonly profiles = new Map<string, GoogleProfile>();
  lastAuthorize: { state: string; codeChallenge: string; redirectUri: string } | null = null;
  authorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string {
    this.lastAuthorize = input;
    return `https://accounts.google.test/auth?state=${input.state}`;
  }
  exchange(input: { code: string }): Promise<GoogleProfile> {
    const profile = this.profiles.get(input.code);
    if (!profile) return Promise.reject(new AppError('unauthenticated', 'Código desconocido'));
    return Promise.resolve(profile);
  }
}
