import {
  type Locale,
  LOCALES,
  PLACE_NAME_MAX,
  PLACE_SUMMARY_MAX,
  type PlaceKind,
} from '@andavibe/shared';
import { Field, Select, TextArea } from '../../components/field';
import { messages } from '../../lib/messages';
import { fieldId, KIND_TEXT_FIELDS, type PlaceDraft, type TextField } from './place-form-model';

export interface Option {
  id: string;
  name: string;
}

interface Props {
  kind: PlaceKind;
  draft: PlaceDraft;
  onChange: (draft: PlaceDraft) => void;
  categories: Option[];
  zones: Option[];
}

const LONG_FIELDS = new Set<TextField>(['whyGo', 'howToGet', 'whatToDo', 'safetyTip']);

/** Category, zone and the other data that is the same in every language. */
export function BasicFields({ kind, draft, onChange, categories, zones }: Props) {
  const t = messages.placeForm;
  const set = (values: Partial<PlaceDraft>) => {
    onChange({ ...draft, ...values });
  };
  return (
    <fieldset className="mb-8">
      <legend className="mb-4 font-heading text-xl font-extrabold">{t.basics}</legend>
      <div className="grid gap-x-6 md:grid-cols-2">
        <Select
          label={t.category}
          name="categoryId"
          id={fieldId('categoryId')}
          value={draft.categoryId}
          onChange={(event) => {
            set({ categoryId: event.target.value });
          }}
        >
          <option value="">{t.none}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Select
          label={t.zone}
          name="zoneId"
          id={fieldId('zoneId')}
          value={draft.zoneId}
          onChange={(event) => {
            set({ zoneId: event.target.value });
          }}
        >
          <option value="">{t.none}</option>
          {zones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
            </option>
          ))}
        </Select>
        <Field
          label={t.address}
          name="address"
          id={fieldId('address')}
          value={draft.address}
          onChange={(event) => {
            set({ address: event.target.value });
          }}
        />
        <Field
          label={t.visitMinutes}
          name="visitMinutes"
          id={fieldId('visitMinutes')}
          type="number"
          min={1}
          max={1440}
          value={draft.visitMinutes}
          onChange={(event) => {
            set({ visitMinutes: event.target.value });
          }}
        />
        {kind === 'getaway' ? (
          <Field
            label={t.travelMinutes}
            name="travelMinutes"
            id={fieldId('travelMinutes')}
            type="number"
            min={1}
            max={1440}
            value={draft.travelMinutes}
            onChange={(event) => {
              set({ travelMinutes: event.target.value });
            }}
          />
        ) : null}
        <Field
          label={t.websiteUrl}
          name="websiteUrl"
          id={fieldId('websiteUrl')}
          type="url"
          value={draft.websiteUrl}
          onChange={(event) => {
            set({ websiteUrl: event.target.value });
          }}
        />
      </div>
      {(['isIconic', 'isFree'] as const).map((flag) => (
        <label key={flag} className="mb-2 flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft[flag]}
            onChange={(event) => {
              set({ [flag]: event.target.checked });
            }}
          />
          {t[flag]}
        </label>
      ))}
    </fieldset>
  );
}

/** Spanish and English side by side, field by field (docs/04-pantallas.md). */
export function TextFields({ kind, draft, onChange }: Pick<Props, 'kind' | 'draft' | 'onChange'>) {
  const t = messages.placeForm;
  const set = (locale: Locale, field: TextField, value: string) => {
    onChange({
      ...draft,
      translations: {
        ...draft.translations,
        [locale]: { ...draft.translations[locale], [field]: value },
      },
    });
  };
  return (
    <fieldset className="mb-8">
      <legend className="mb-4 font-heading text-xl font-extrabold">{t.texts}</legend>
      <div className="grid gap-x-6 md:grid-cols-2">
        {LOCALES.map((locale) => (
          <p key={locale} className="mb-2 hidden font-semibold text-primary md:block">
            {locale === 'es' ? t.spanish : t.english}
          </p>
        ))}
        {KIND_TEXT_FIELDS[kind].flatMap((field) =>
          LOCALES.map((locale) => {
            const key = `${locale}-${field}`;
            const common = {
              label: `${t.fields[field]} (${locale === 'es' ? t.spanish : t.english})`,
              name: `${locale}-${field}`,
              id: fieldId(`translations.${locale}.${field}`),
              lang: locale,
              value: draft.translations[locale][field],
            };
            if (field === 'name') {
              return (
                <Field
                  key={key}
                  {...common}
                  maxLength={PLACE_NAME_MAX}
                  required={locale === 'es'}
                  onChange={(event) => {
                    set(locale, field, event.target.value);
                  }}
                />
              );
            }
            return (
              <TextArea
                key={key}
                {...common}
                rows={LONG_FIELDS.has(field) ? 4 : 2}
                {...(field === 'summary'
                  ? { maxLength: PLACE_SUMMARY_MAX, hint: t.summaryHint }
                  : {})}
                onChange={(event) => {
                  set(locale, field, event.target.value);
                }}
              />
            );
          }),
        )}
      </div>
    </fieldset>
  );
}
