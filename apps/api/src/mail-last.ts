import { readNewestMail } from './lib/mail-file';

// pnpm mail:last: shows the newest email of the file transport, with its links whole and
// its accents right, for local work (D-059). It prints to the terminal, never to a log.

const directory = new URL('../.mail/', import.meta.url);
const shown = await readNewestMail(directory);
// UTF-8 bytes straight to the terminal, so accents survive any console code page.
process.stdout.write(
  Buffer.from(shown ?? 'No hay correos en apps/api/.mail/. Usa MAIL_TRANSPORT=file.\n', 'utf8'),
);
