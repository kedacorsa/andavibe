import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import type { Logger } from './logger';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** The same message in HTML, with a button for its link (D-059). */
  html?: string;
}

/**
 * The only way the API sends mail (D-027). Modules call send(); which transport runs is
 * decided once at startup. In sprint 6 a queue-backed mailer replaces this without
 * touching the modules.
 */
export interface Mailer {
  send: (message: MailMessage) => Promise<void>;
}

const RESEND_URL = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 5_000;

/** Production: Resend over HTTPS, with a time limit, no SDK. */
export function createResendMailer(options: {
  apiKey: string;
  from: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): Mailer {
  const fetchFn = options.fetchFn ?? fetch;
  return {
    send: async (message) => {
      const res = await fetchFn(RESEND_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: options.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          ...(message.html ? { html: message.html } : {}),
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? SEND_TIMEOUT_MS),
      });
      // The status is enough to debug; the body could echo the recipient.
      if (!res.ok) throw new Error(`Resend answered ${String(res.status)}`);
    },
  };
}

/** Development: one JSON file per message in a git-ignored folder. */
export function createFileMailer(directory: URL, from: string): Mailer {
  return {
    send: async (message) => {
      await mkdir(directory, { recursive: true });
      const file = new URL(`${String(Date.now())}-${randomUUID()}.json`, directory);
      await writeFile(file, JSON.stringify({ from, ...message }, null, 2));
    },
  };
}

/** Tests: keeps messages in memory to read them back. */
export class MemoryMailer implements Mailer {
  readonly messages: MailMessage[] = [];

  send = (message: MailMessage): Promise<void> => {
    this.messages.push(message);
    return Promise.resolve();
  };
}

/**
 * Sends without making the request wait (no queue until sprint 6). A failure is logged
 * without the recipient or the content, which may carry a token.
 */
export function sendInBackground(mailer: Mailer, logger: Logger, message: MailMessage): void {
  mailer.send(message).catch((error: unknown) => {
    logger.error({ reason: error instanceof Error ? error.message : 'unknown' }, 'mail not sent');
  });
}
