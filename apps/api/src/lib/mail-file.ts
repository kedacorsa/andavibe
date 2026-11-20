import { readdir, readFile } from 'node:fs/promises';

// Reads the emails that the file transport leaves in apps/api/.mail/ during local work
// (D-027). Only for the developer's terminal: nothing here goes to the logs (D-059).

export interface StoredMail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** The newest file: their names start with the time they were written. */
export function newestMailFile(names: string[]): string | null {
  const mails = names.filter((name) => /^\d+-[\w-]+\.json$/.test(name));
  mails.sort((a, b) => Number(a.split('-')[0]) - Number(b.split('-')[0]));
  return mails.at(-1) ?? null;
}

/** The links of the message, whole, each one on its own line. */
export function linksOf(text: string): string[] {
  return [...text.matchAll(/https?:\/\/\S+/g)].map((match) => match[0]);
}

/** What the terminal shows: who, the subject, the text and the clean links. */
export function formatMail(mail: StoredMail, file: string): string {
  const links = linksOf(mail.text);
  return [
    `Archivo: ${file}`,
    `De: ${mail.from}`,
    `Para: ${mail.to}`,
    `Asunto: ${mail.subject}`,
    '',
    mail.text,
    '',
    links.length > 0 ? 'Enlaces:' : 'Sin enlaces.',
    ...links,
    '',
  ].join('\n');
}

export async function readNewestMail(directory: URL): Promise<string | null> {
  const names = await readdir(directory).catch(() => []);
  const file = newestMailFile(names);
  if (!file) return null;
  const mail = JSON.parse(await readFile(new URL(file, directory), 'utf8')) as StoredMail;
  return formatMail(mail, file);
}
