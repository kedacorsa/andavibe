import { useTranslations } from 'next-intl';
import { CONTACT_EMAIL } from '../../lib/config';

export type LegalPageKey = 'about' | 'privacy' | 'terms';

interface LegalSection {
  title: string;
  paragraphs: string[];
}

/**
 * About, privacy and terms: a title, the date of the last change and sections, all from the
 * message files. `{email}` in any paragraph becomes the contact address.
 */
export function LegalPage({ page }: { page: LegalPageKey }) {
  const t = useTranslations(`legal.${page}`);
  const sections = t.raw('sections') as LegalSection[];
  const fill = (text: string) => text.replaceAll('{email}', CONTACT_EMAIL);
  return (
    <article className="mx-auto max-w-3xl px-4 pt-6">
      <h1 className="font-heading text-3xl md:text-4xl">{t('title')}</h1>
      <p className="mt-1 text-sm text-dark/80">{t('updated')}</p>
      <p className="mt-4 text-lg">{fill(t.raw('lead') as string)}</p>
      {sections.map((section) => (
        <section key={section.title} className="mt-8">
          <h2 className="font-heading text-xl">{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-2 leading-relaxed">
              {fill(paragraph)}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}
