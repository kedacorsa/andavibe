import { LOCALES, type Locale } from './constants/locales';
import type { MediaKind } from './constants/kinds';
import type { PublishIssue } from './schemas/admin-places';

/**
 * The place publish rule (D-036, docs/10-contenido.md). One function for the API, which
 * answers 422 with these issues, and the admin, which lists them next to the Publish button.
 */

/** Texts that must exist in every locale to publish. */
export const PUBLISH_REQUIRED_TEXTS = ['name', 'summary', 'whyGo', 'howToGet'] as const;
type RequiredText = (typeof PUBLISH_REQUIRED_TEXTS)[number];

export interface PublishCandidate {
  categoryId: string | null;
  location: { lat: number; lng: number } | null;
  translations: Partial<
    Record<Locale, Partial<Record<RequiredText, string | null | undefined>> | null>
  >;
  /** The cover photo, if the place has one. */
  cover: { kind: MediaKind } | null;
}

function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || value.trim() === '';
}

/** Everything a place still needs before it can be published; empty when it is ready. */
export function getPublishMissing(place: PublishCandidate): PublishIssue[] {
  const issues: PublishIssue[] = [];
  for (const locale of LOCALES) {
    const texts = place.translations[locale] ?? null;
    for (const field of PUBLISH_REQUIRED_TEXTS) {
      if (isBlank(texts?.[field])) {
        issues.push({ path: `translations.${locale}.${field}`, code: 'required' });
      }
    }
  }
  if (place.categoryId === null) issues.push({ path: 'categoryId', code: 'required' });
  if (place.location === null) issues.push({ path: 'location', code: 'required' });
  // Never published without a real photo as cover (docs/10-contenido.md, "Fotos").
  if (place.cover?.kind !== 'photo') {
    issues.push({ path: 'media.cover', code: 'real_photo_required' });
  }
  return issues;
}
