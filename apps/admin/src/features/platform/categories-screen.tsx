'use client';

import { CATEGORY_KINDS, type CategoryKind, type PlatformCategory } from '@andavibe/shared';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field, Select } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { usePagedList } from '../../lib/use-api-data';

const BASE = '/v1/admin/categories';

interface CategoryValues {
  kind: CategoryKind;
  slug: string;
  icon: string;
  position: string;
  es: string;
  en: string;
}

const EMPTY: CategoryValues = { kind: 'place', slug: '', icon: '', position: '0', es: '', en: '' };

/** The body for POST /categories, or PATCH without the kind, which never changes. */
export function categoryInputOf(values: CategoryValues, withKind: boolean) {
  return {
    ...(withKind ? { kind: values.kind } : {}),
    slug: values.slug.trim(),
    icon: values.icon.trim() || null,
    position: Number(values.position) || 0,
    names: { es: values.es.trim(), en: values.en.trim() },
  };
}

function CategoryForm({
  initial,
  withKind,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: CategoryValues;
  withKind: boolean;
  submitLabel: string;
  onSubmit: (values: CategoryValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = messages.platform;
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const set = (key: keyof CategoryValues) => (event: { target: { value: string } }) => {
    setValues({ ...values, [key]: event.target.value });
  };
  const ready = [values.slug, values.es, values.en].every((text) => text.trim() !== '');

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    onSubmit(values)
      .catch(setError)
      .finally(() => {
        setBusy(false);
      });
  }

  return (
    <form onSubmit={submit} className="grid gap-x-4 md:grid-cols-3">
      {withKind ? (
        <Select label={t.kind} name="kind" value={values.kind} onChange={set('kind')}>
          {CATEGORY_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t.kinds[kind]}
            </option>
          ))}
        </Select>
      ) : null}
      <Field label={t.slug} name="slug" value={values.slug} onChange={set('slug')} />
      <Field label={t.icon} name="icon" value={values.icon} onChange={set('icon')} />
      <Field
        label={t.position}
        name="position"
        type="number"
        min={0}
        value={values.position}
        onChange={set('position')}
      />
      <Field label={t.nameEs} name="nameEs" lang="es" value={values.es} onChange={set('es')} />
      <Field label={t.nameEn} name="nameEn" lang="en" value={values.en} onChange={set('en')} />
      <div className="flex gap-2 md:col-span-3">
        <Button type="submit" disabled={busy || !ready}>
          {busy ? messages.common.saving : submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="plain" onClick={onCancel}>
            {messages.common.cancel}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-cta md:col-span-3">
          {errorText(error)}
        </p>
      ) : null}
    </form>
  );
}

/** /plataforma/categorias: the global catalog, with names in both languages. */
export function CategoriesScreen() {
  const t = messages.platform;
  const { state, reload, loadMore } = usePagedList<PlatformCategory>(`${BASE}?limit=100`);
  const [created, setCreated] = useState<PlatformCategory[]>([]);
  const [changed, setChanged] = useState<Record<string, PlatformCategory>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  let list;
  if (state.status === 'loading') list = <Loading />;
  else if (state.status === 'error') list = <ErrorNotice error={state.error} onRetry={reload} />;
  else {
    const known = new Set(state.items.map((item) => item.id));
    const items = [...state.items, ...created.filter((item) => !known.has(item.id))].map(
      (item) => changed[item.id] ?? item,
    );
    list =
      items.length === 0 ? (
        <p className="mb-6">{t.categoriesEmpty}</p>
      ) : (
        <>
          <ul className="mb-4 space-y-2">
            {items.map((item) => (
              <li key={item.id} className="rounded-md border border-dark/15 bg-white p-3">
                {editing === item.id ? (
                  <CategoryForm
                    withKind={false}
                    initial={{
                      kind: item.kind,
                      slug: item.slug,
                      icon: item.icon ?? '',
                      position: String(item.position),
                      es: item.names.es ?? '',
                      en: item.names.en ?? '',
                    }}
                    submitLabel={messages.common.save}
                    onCancel={() => {
                      setEditing(null);
                    }}
                    onSubmit={async (values) => {
                      const { data } = await api.patch<{ data: PlatformCategory }>(
                        `${BASE}/${item.id}`,
                        categoryInputOf(values, false),
                      );
                      setChanged({ ...changed, [item.id]: data });
                      setEditing(null);
                      setNotice(messages.common.saved);
                    }}
                  />
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full bg-dark/10 px-2 py-0.5 text-xs">
                      {t.kinds[item.kind]}
                    </span>
                    <span className="font-semibold">{item.names.es ?? item.slug}</span>
                    <span lang="en" className="text-sm text-dark/70">
                      {item.names.en}
                    </span>
                    <code className="text-xs">{item.slug}</code>
                    <Button
                      variant="plain"
                      className="ml-auto"
                      onClick={() => {
                        setEditing(item.id);
                      }}
                    >
                      {messages.common.edit}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {state.nextCursor ? (
            <Button variant="plain" onClick={loadMore} disabled={state.loadingMore}>
              {state.loadingMore ? messages.common.loadingMore : messages.common.loadMore}
            </Button>
          ) : null}
        </>
      );
  }

  return (
    <div>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.categoryList}</h1>
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {list}
      <section
        className="mt-8 rounded-md border border-dark/15 bg-white p-4"
        aria-label={t.newCategory}
      >
        <h2 className="mb-4 font-heading text-xl font-extrabold">{t.newCategory}</h2>
        <CategoryForm
          key={formKey}
          withKind
          initial={EMPTY}
          submitLabel={t.createCategory}
          onSubmit={async (values) => {
            const { data } = await api.post<{ data: PlatformCategory }>(
              BASE,
              categoryInputOf(values, true),
            );
            setCreated([...created, data]);
            setFormKey((key) => key + 1);
            setNotice(t.categoryCreated);
          }}
        />
      </section>
    </div>
  );
}
