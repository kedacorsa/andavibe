import { type Logger, pino } from 'pino';

// Never log passwords, tokens, cookies or full emails (docs/06-convenciones.md).
const REDACT_PATHS = [
  'password',
  'token',
  'email',
  '*.password',
  '*.token',
  '*.email',
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
];

export function createLogger(options: { level?: string } = {}): Logger {
  return pino({
    level: options.level ?? 'info',
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
  });
}

export type { Logger };
