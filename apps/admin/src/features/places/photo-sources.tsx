'use client';

import {
  MEDIA_KINDS,
  MEDIA_LICENSES,
  type MediaKind,
  type MediaLibraryItem,
  type MediaLicense,
} from '@andavibe/shared';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { Button } from '../../components/button';
import { Field, Select } from '../../components/field';
import { MEDIA_ALT_MAX } from '@andavibe/shared';
import { ErrorNotice, Loading } from '../../components/status';
import { api } from '../../lib/client';
import { messages } from '../../lib/messages';
import { ACCEPT, fileProblem, uploadErrorText, uploadPhoto } from './media-upload';
import type { PhotoDraft } from './place-form-model';
import { Photo } from './photo';

interface Props {
  city: string;
  /** Ids already on the place, so the library does not offer them again. */
  used: string[];
  onAdd: (photo: PhotoDraft) => void;
}

function toPhoto(item: MediaLibraryItem): PhotoDraft {
  return {
    mediaId: item.id,
    publicId: item.publicId,
    kind: item.kind,
    credit: item.credit,
    isCover: false,
  };
}

type LibraryState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; items: MediaLibraryItem[] };

/** The images already registered in the city, to reuse one without uploading it again. */
function Library({ city, used, onAdd }: Props) {
  const t = messages.placeForm;
  const [state, setState] = useState<LibraryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: MediaLibraryItem[] }>(`/v1/${encodeURIComponent(city)}/admin/media?limit=50`)
      .then(({ data }): LibraryState => ({ status: 'ready', items: data }))
      .catch((error: unknown): LibraryState => ({ status: 'error', error }))
      .then((next) => {
        if (current) setState(next);
      });
    return () => {
      current = false;
    };
  }, [city, attempt]);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') {
    return (
      <ErrorNotice
        error={state.error}
        onRetry={() => {
          setState({ status: 'loading' });
          setAttempt((count) => count + 1);
        }}
      />
    );
  }
  if (state.items.length === 0) return <p className="p-4 text-sm">{t.libraryEmpty}</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {state.items.map((item) => (
        <li key={item.id} className="rounded-md border border-dark/15 bg-white p-2">
          <Photo {...item} width={300} />
          <Button
            variant="plain"
            className="mt-2 w-full px-2 py-1 text-sm"
            disabled={used.includes(item.id)}
            onClick={() => {
              onAdd(toPhoto(item));
            }}
          >
            {used.includes(item.id) ? t.added : t.add}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** A new photo: the file, and the credit and license no image is stored without. */
function Upload({ city, onAdd }: Omit<Props, 'used'>) {
  const t = messages.placeForm;
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<MediaKind>('photo');
  const [credit, setCredit] = useState('');
  const [altEs, setAltEs] = useState('');
  const [altEn, setAltEn] = useState('');
  const [license, setLicense] = useState<MediaLicense>('own');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = {
      kind,
      credit: credit.trim(),
      license,
      altEs: altEs.trim(),
      altEn: altEn.trim(),
    };
    const problem = fileProblem(file, fields);
    if (problem || !file) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    uploadPhoto(api, city, file, fields)
      .then((item) => {
        onAdd(toPhoto(item));
        setFile(null);
        setCredit('');
        setAltEs('');
        setAltEn('');
        form.reset();
      })
      .catch((failure: unknown) => {
        setError(uploadErrorText(failure));
      })
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <form onSubmit={submit} className="rounded-md border border-dark/15 bg-white p-4" noValidate>
      <h3 className="mb-3 font-semibold">{t.upload}</h3>
      <Field
        label={t.file}
        name="photo-file"
        type="file"
        accept={ACCEPT}
        onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
        }}
      />
      <div className="grid gap-x-4 md:grid-cols-3">
        <Select
          label={t.kind}
          name="photo-kind"
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as MediaKind);
          }}
        >
          {MEDIA_KINDS.map((option) => (
            <option key={option} value={option}>
              {t.kinds[option]}
            </option>
          ))}
        </Select>
        <Field
          label={t.credit}
          name="photo-credit"
          maxLength={200}
          value={credit}
          onChange={(event) => {
            setCredit(event.target.value);
          }}
        />
        <Select
          label={t.license}
          name="photo-license"
          value={license}
          onChange={(event) => {
            setLicense(event.target.value as MediaLicense);
          }}
        >
          {MEDIA_LICENSES.map((option) => (
            <option key={option} value={option}>
              {t.licenses[option]}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field
          label={t.altEs}
          name="photo-alt-es"
          lang="es"
          hint={t.altHint}
          maxLength={MEDIA_ALT_MAX}
          required
          value={altEs}
          onChange={(event) => {
            setAltEs(event.target.value);
          }}
        />
        <Field
          label={t.altEn}
          name="photo-alt-en"
          lang="en"
          maxLength={MEDIA_ALT_MAX}
          required
          value={altEn}
          onChange={(event) => {
            setAltEn(event.target.value);
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="mb-3 text-sm text-cta">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="plain" disabled={busy}>
        {busy ? t.uploading : t.uploadSubmit}
      </Button>
    </form>
  );
}

/** Where photos come from: the library of the city, or a new upload. */
export function PhotoSources(props: Props) {
  const t = messages.placeForm;
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4">
      <Button
        variant="plain"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? t.closeLibrary : t.addFromLibrary}
      </Button>
      {open ? <Library {...props} /> : null}
      <Upload city={props.city} onAdd={props.onAdd} />
    </div>
  );
}
