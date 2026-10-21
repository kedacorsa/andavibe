import type { Locale } from '@andavibe/shared';
import en from '../messages/en.json';
import es from '../messages/es.json';

// Texts the API writes itself, such as emails. Every locale has the Spanish shape.
const MESSAGES = { es, en } satisfies Record<Locale, typeof es>;

export type MessageKey = keyof typeof es;

/** Fills `{name}` placeholders in a message of the given locale. */
export function message(
  locale: Locale,
  key: MessageKey,
  values: Record<string, string>,
): { subject: string; text: string } {
  const fill = (template: string) =>
    template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
  const entry = MESSAGES[locale][key];
  return { subject: fill(entry.subject), text: fill(entry.text) };
}

export { MESSAGES };
