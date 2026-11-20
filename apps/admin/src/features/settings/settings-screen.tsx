'use client';

import { type CitySettings, type Locale, LOCALES } from '@andavibe/shared';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field, Select } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { useApiData } from '../../lib/use-api-data';
import {
  COLOR_KEYS,
  FONT_KEYS,
  type SettingsDraft,
  settingsDraftOf,
  settingsInputOf,
  toggleLocale,
} from './settings-form-model';

const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

function SettingsForm({
  city,
  settings,
  onSaved,
}: {
  city: string;
  settings: CitySettings;
  onSaved: (settings: CitySettings) => void;
}) {
  const t = messages.settings;
  const [draft, setDraft] = useState<SettingsDraft>(settingsDraftOf(settings));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const input = settingsInputOf(draft);

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (!input) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    api
      .patch<{ data: CitySettings }>(`/v1/${encodeURIComponent(city)}/admin/settings`, input)
      .then(({ data }) => {
        onSaved(data);
        setDraft(settingsDraftOf(data));
        setNotice(messages.common.saved);
      })
      .catch(setError)
      .finally(() => {
        setBusy(false);
      });
  }

  const setColor = (key: (typeof COLOR_KEYS)[number], value: string) => {
    setDraft({
      ...draft,
      theme: { ...draft.theme, colors: { ...draft.theme.colors, [key]: value } },
    });
  };
  const setFont = (
    key: (typeof FONT_KEYS)[number],
    value: Partial<{ family: string; weight: number }>,
  ) => {
    setDraft({
      ...draft,
      theme: {
        ...draft.theme,
        fonts: { ...draft.theme.fonts, [key]: { ...draft.theme.fonts[key], ...value } },
      },
    });
  };

  return (
    <form onSubmit={submit}>
      <fieldset className="mb-8">
        <legend className="mb-4 font-heading text-xl font-extrabold">{t.map}</legend>
        <div className="grid gap-x-4 md:grid-cols-3">
          <Field
            label={t.lat}
            name="lat"
            inputMode="decimal"
            value={draft.lat}
            onChange={(event) => {
              setDraft({ ...draft, lat: event.target.value });
            }}
          />
          <Field
            label={t.lng}
            name="lng"
            inputMode="decimal"
            value={draft.lng}
            onChange={(event) => {
              setDraft({ ...draft, lng: event.target.value });
            }}
          />
          <Field
            label={t.zoom}
            name="zoom"
            type="number"
            min={1}
            max={20}
            value={draft.zoom}
            onChange={(event) => {
              setDraft({ ...draft, zoom: event.target.value });
            }}
          />
        </div>
      </fieldset>
      <fieldset className="mb-8">
        <legend className="mb-4 font-heading text-xl font-extrabold">{t.locales}</legend>
        {LOCALES.map((locale) => (
          <label key={locale} className="mb-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft.locales.includes(locale)}
              onChange={() => {
                setDraft({ ...draft, locales: toggleLocale(draft.locales, locale) });
              }}
            />
            {t.localeNames[locale]}
          </label>
        ))}
        <Select
          label={t.defaultLocale}
          name="defaultLocale"
          value={draft.defaultLocale}
          onChange={(event) => {
            setDraft({ ...draft, defaultLocale: event.target.value as Locale });
          }}
        >
          {draft.locales.map((locale) => (
            <option key={locale} value={locale}>
              {t.localeNames[locale]}
            </option>
          ))}
        </Select>
      </fieldset>
      <fieldset className="mb-8">
        <legend className="mb-4 font-heading text-xl font-extrabold">{t.theme}</legend>
        <div className="grid gap-x-4 sm:grid-cols-2 md:grid-cols-3">
          {COLOR_KEYS.map((key) => (
            <Field
              key={key}
              label={t.colors[key]}
              name={`color-${key}`}
              type="color"
              className="h-10"
              value={draft.theme.colors[key]}
              onChange={(event) => {
                setColor(key, event.target.value.toUpperCase());
              }}
            />
          ))}
        </div>
        <div className="grid gap-x-4 md:grid-cols-2">
          {FONT_KEYS.map((key) => (
            <div key={key} className="grid grid-cols-3 gap-x-2">
              <div className="col-span-2">
                <Field
                  label={t.fonts[key]}
                  name={`font-${key}`}
                  value={draft.theme.fonts[key].family}
                  onChange={(event) => {
                    setFont(key, { family: event.target.value });
                  }}
                />
              </div>
              <Select
                label={t.fontWeight}
                name={`weight-${key}`}
                value={String(draft.theme.fonts[key].weight)}
                onChange={(event) => {
                  setFont(key, { weight: Number(event.target.value) });
                }}
              >
                {WEIGHTS.map((weight) => (
                  <option key={weight} value={weight}>
                    {weight}
                  </option>
                ))}
              </Select>
            </div>
          ))}
        </div>
      </fieldset>
      {input ? null : (
        <p role="alert" className="mb-4 text-sm text-cta">
          {t.invalid}
        </p>
      )}
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          {errorText(error)}
        </p>
      ) : null}
      <Button type="submit" disabled={busy || !input}>
        {busy ? messages.common.saving : messages.common.save}
      </Button>
    </form>
  );
}

/** /{city}/ajustes: map center, zoom, languages and theme of the city. Admin only (D-050). */
export function SettingsScreen({ city }: { city: string }) {
  const { state, reload, replace } = useApiData<CitySettings>(
    `/v1/${encodeURIComponent(city)}/admin/settings`,
  );
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  return (
    <div>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{messages.settings.title}</h1>
      <SettingsForm city={city} settings={state.data} onSaved={replace} />
    </div>
  );
}
