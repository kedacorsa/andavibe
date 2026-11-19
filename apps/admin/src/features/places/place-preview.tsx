import { type Locale, LOCALES } from '@andavibe/shared';
import { messages } from '../../lib/messages';
import type { PhotoDraft, PlaceDraft, TextField } from './place-form-model';
import { Photo } from './photo';

interface Props {
  draft: PlaceDraft;
  photos: PhotoDraft[];
  categoryName: string | null;
}

/** Sections of the public page, in its order (docs/04-pantallas.md, "Ficha de lugar"). */
const SECTIONS: TextField[] = [
  'whyGo',
  'howToGet',
  'hoursText',
  'costText',
  'bestTime',
  'safetyTip',
];

function Page({ draft, photos, categoryName, locale }: Props & { locale: Locale }) {
  const t = messages.placeForm;
  const texts = draft.translations[locale];
  const cover = photos.find((photo) => photo.isCover) ?? photos[0];
  return (
    <article lang={locale} className="rounded-md border border-dark/15 bg-white p-4">
      <p className="mb-2 text-xs font-semibold text-primary uppercase">
        {locale === 'es' ? t.spanish : t.english}
      </p>
      {cover ? <Photo {...cover} width={800} className="mb-3" /> : null}
      <h3 className="font-heading text-2xl font-extrabold">{texts.name || t.previewEmpty}</h3>
      {categoryName ? <p className="text-sm text-dark/70">{categoryName}</p> : null}
      <p className="my-3">{texts.summary || t.previewEmpty}</p>
      <dl>
        {SECTIONS.filter((field) => texts[field].trim() !== '').map((field) => (
          <div key={field} className="mb-3">
            <dt className="text-sm font-semibold">{t.fields[field]}</dt>
            <dd className="whitespace-pre-line">{texts[field]}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

/**
 * The page as visitors will see it, in both languages, from what is on screen right now,
 * saved or not. Section titles are the panel's Spanish labels; the site has its own.
 */
export function PlacePreview(props: Props) {
  return (
    <section aria-label={messages.placeForm.preview} className="mb-8">
      <p className="mb-3 text-sm text-dark/80">{messages.placeForm.previewNote}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {LOCALES.map((locale) => (
          <Page key={locale} {...props} locale={locale} />
        ))}
      </div>
    </section>
  );
}
