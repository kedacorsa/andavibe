import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { issueCsrfToken } from '../../lib/csrf';
import { sendData } from '../../lib/respond';

export function createAuthController(deps: AppDeps) {
  /** GET /v1/auth/csrf: sets the CSRF cookie if needed and returns the token for writes. */
  const csrfToken: RequestHandler = (req, res) => {
    sendData(res, { csrfToken: issueCsrfToken(req, res, deps.config) });
  };

  return { csrfToken };
}
