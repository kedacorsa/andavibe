'use client';

import type { AdminPlace } from '@andavibe/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '../../components/button';
import { Loading } from '../../components/status';
import { ApiError } from '../../lib/api';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { LocationField } from './location-field';
import { PhotoSources } from './photo-sources';
import { PhotosField } from './photos-field';
import { BasicFields, TextFields } from './place-fields';
import {
  draftOf,
  emptyDraft,
  fieldId,
  fieldLabel,
  inputOf,
  locationOf,
  mediaInputOf,
  missingOf,
  type PhotoDraft,
  photosOf,
  type PlaceDraft,
} from './place-form-model';
import { PlacePreview } from './place-preview';
import { type PlaceAction, PublishPanel } from './publish-panel';
import type { Catalogs } from './use-catalogs';

// Mapbox is heavy: it loads only when the form is on screen, and only with a token.
const LocationMap = dynamic(() => import('./location-map').then((m) => m.LocationMap), {
  ssr: false,
  loading: () => <Loading />,
});
const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

interface Props {
  city: string;
  /** Null for a place that does not exist yet. */
  place: AdminPlace | null;
  catalogs: Catalogs;
  /** A message to show on arrival, such as the confirmation of the first save. */
  initialNotice?: string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The place form in one flow: data, texts, location, photos, preview and publishing. */
export function PlaceEditor({ city, place: initial, catalogs, initialNotice = null }: Props) {
  const t = messages.placeForm;
  const router = useRouter();
  const base = `/v1/${encodeURIComponent(city)}/admin/places`;
  const [place, setPlace] = useState(initial);
  const [draft, setDraft] = useState<PlaceDraft>(initial ? draftOf(initial) : emptyDraft());
  const [photos, setPhotos] = useState<PhotoDraft[]>(initial ? photosOf(initial) : []);
  const [busy, setBusy] = useState<PlaceAction | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [error, setError] = useState<unknown>(null);
  const [preview, setPreview] = useState(false);

  const point = locationOf(draft);
  const missing = missingOf(draft, photos);
  const draftDirty = place ? !same(draft, draftOf(place)) : !same(draft, emptyDraft());
  const photosDirty = place ? !same(photos, photosOf(place)) : false;
  const canSave = draft.translations.es.name.trim() !== '' && point !== 'invalid';

  /** Shows the place as the API returned it, which is now what is saved. */
  function show(saved: AdminPlace) {
    setPlace(saved);
    setDraft(draftOf(saved));
    setPhotos(photosOf(saved));
  }

  /** Saves what changed and returns the place as it is now. */
  async function save(): Promise<AdminPlace> {
    if (!place) {
      const { data } = await api.post<{ data: AdminPlace }>(base, inputOf(draft));
      return data;
    }
    let saved = place;
    if (draftDirty) {
      saved = (await api.patch<{ data: AdminPlace }>(`${base}/${place.id}`, inputOf(draft))).data;
    }
    if (photosDirty) {
      const body = mediaInputOf(photos);
      saved = (await api.put<{ data: AdminPlace }>(`${base}/${place.id}/media`, body)).data;
    }
    return saved;
  }

  async function run(action: PlaceAction): Promise<string> {
    if (action === 'save' || !place) {
      const saved = await save();
      if (!place) {
        // The confirmation travels with the address, since this screen is about to go.
        router.replace(`/${city}/lugares/${saved.id}?guardado=1`);
        return t.saved;
      }
      show(saved);
      return t.saved;
    }
    // Publishing saves first, so what goes public is what is on screen.
    const current = action === 'publish' ? await save() : place;
    show(current);
    const { data } = await api.post<{ data: AdminPlace }>(`${base}/${current.id}/${action}`);
    show(data);
    return action === 'publish' ? t.published : t.saved;
  }

  function onAction(action: PlaceAction) {
    if (action === 'publish' && missing.length > 0) {
      document.getElementById('pending')?.focus();
      return;
    }
    if (action === 'unpublish' && place?.status === 'published' && !confirm(t.confirmUnpublish)) {
      return;
    }
    if (action === 'archive' && !confirm(t.confirmArchive)) return;
    setBusy(action);
    setNotice(null);
    setError(null);
    run(action)
      .then(setNotice)
      .catch(setError)
      .finally(() => {
        setBusy(null);
      });
  }

  const details = error instanceof ApiError ? error.details.filter((detail) => detail.path) : [];
  const categoryName =
    catalogs.categories.find((category) => category.id === draft.categoryId)?.name ?? null;

  return (
    <div>
      <p className="mb-2">
        <Link href={`/${city}/lugares`} className="text-sm underline">
          {t.backToList}
        </Link>
      </p>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">
        {place?.translations.es?.name ?? t.newTitle}
      </h1>
      <BasicFields
        draft={draft}
        onChange={setDraft}
        categories={catalogs.categories}
        zones={catalogs.zones}
      />
      <TextFields draft={draft} onChange={setDraft} />
      <LocationField
        draft={draft}
        onChange={setDraft}
        map={
          MAPBOX_TOKEN ? (
            <LocationMap
              token={MAPBOX_TOKEN}
              center={catalogs.center}
              zoom={catalogs.zoom}
              point={point === 'invalid' ? null : point}
              label={t.location}
              onPick={({ lat, lng }) => {
                setDraft((current) => ({ ...current, lat: String(lat), lng: String(lng) }));
              }}
            />
          ) : null
        }
      />
      <PhotosField
        photos={photos}
        onChange={setPhotos}
        sources={
          place ? (
            <PhotoSources
              city={city}
              used={photos.map((photo) => photo.mediaId)}
              onAdd={(photo) => {
                // The first photo of a place becomes its cover.
                setPhotos((current) => [...current, { ...photo, isCover: current.length === 0 }]);
              }}
            />
          ) : null
        }
      />
      <div className="mb-4">
        <Button
          variant="plain"
          aria-expanded={preview}
          onClick={() => {
            setPreview(!preview);
          }}
        >
          {preview ? t.hidePreview : t.preview}
        </Button>
      </div>
      {preview ? <PlacePreview draft={draft} photos={photos} categoryName={categoryName} /> : null}
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <div role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          <p>{details.length > 0 ? t.invalidFields : errorText(error)}</p>
          {details.length > 0 ? (
            <ul className="mt-2 list-disc pl-5">
              {details.map((detail) => (
                <li key={`${detail.path ?? ''}-${detail.code}`}>
                  <a href={`#${fieldId(detail.path ?? '')}`} className="underline">
                    {fieldLabel(detail.path ?? '')}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <PublishPanel
        status={place?.status ?? null}
        missing={missing}
        dirty={draftDirty || photosDirty}
        busy={busy}
        canSave={canSave}
        onAction={onAction}
      />
    </div>
  );
}
