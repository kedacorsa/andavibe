import type { ReactNode } from 'react';
import { Field } from '../../components/field';
import { messages } from '../../lib/messages';
import { fieldId, locationOf, type PlaceDraft } from './place-form-model';

interface Props {
  draft: PlaceDraft;
  onChange: (draft: PlaceDraft) => void;
  /** The MapLibre map (D-065). The coordinates can always be typed too. */
  map: ReactNode;
}

/** Where the place is: a pin on the map, and always the coordinates as text. */
export function LocationField({ draft, onChange, map }: Props) {
  const t = messages.placeForm;
  const invalid = locationOf(draft) === 'invalid';
  return (
    <fieldset className="mb-8" id={fieldId('location')}>
      <legend className="mb-2 font-heading text-xl font-extrabold">{t.location}</legend>
      <p className="mb-4 text-sm text-dark/80">{t.locationHint}</p>
      {map}
      <div className="grid gap-x-6 md:grid-cols-2">
        <Field
          label={t.lat}
          name="lat"
          inputMode="decimal"
          value={draft.lat}
          aria-invalid={invalid}
          onChange={(event) => {
            onChange({ ...draft, lat: event.target.value });
          }}
        />
        <Field
          label={t.lng}
          name="lng"
          inputMode="decimal"
          value={draft.lng}
          aria-invalid={invalid}
          onChange={(event) => {
            onChange({ ...draft, lng: event.target.value });
          }}
        />
      </div>
      {invalid ? (
        <p role="alert" className="text-sm text-cta">
          {t.locationInvalid}
        </p>
      ) : null}
    </fieldset>
  );
}
