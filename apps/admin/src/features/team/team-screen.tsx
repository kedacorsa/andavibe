'use client';

import { type Member, TEAM_ROLES, type TeamRole } from '@andavibe/shared';
import { type SyntheticEvent, useState } from 'react';
import { Button } from '../../components/button';
import { Field, Select } from '../../components/field';
import { ErrorNotice, Loading } from '../../components/status';
import { ApiError } from '../../lib/api';
import { api } from '../../lib/client';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';
import { useApiData } from '../../lib/use-api-data';

/** The panel text for a refused team change: own role (403) or last admin (409). */
export function teamErrorText(error: unknown): string {
  const t = messages.team;
  if (error instanceof ApiError && error.code === 'forbidden') return t.ownRole;
  if (error instanceof ApiError && error.code === 'conflict') return t.lastAdmin;
  return errorText(error);
}

/**
 * /{city}/equipo: who has a role in the city. Admin and superadmin invite, change roles and
 * remove; the API refuses one's own role and the last admin (D-054).
 */
export function TeamScreen({ city, myUserId }: { city: string; myUserId: string }) {
  const t = messages.team;
  const base = `/v1/${encodeURIComponent(city)}/admin/members`;
  const { state, reload, replace } = useApiData<Member[]>(base);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('editor');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  const members = state.data;

  function run(task: () => Promise<string>, toText: (error: unknown) => string = teamErrorText) {
    setBusy(true);
    setNotice(null);
    setError(null);
    task()
      .then(setNotice)
      .catch((failure: unknown) => {
        setError(toText(failure));
      })
      .finally(() => {
        setBusy(false);
      });
  }

  function invite(event: SyntheticEvent) {
    event.preventDefault();
    run(async () => {
      const { data } = await api.post<{ data: Member }>(base, { email, role });
      replace([...members, data]);
      setEmail('');
      return t.sent;
    }, errorText);
  }

  return (
    <div>
      <h1 className="mb-6 font-heading text-2xl font-extrabold">{t.title}</h1>
      {notice ? (
        <p role="status" className="mb-4 rounded-md bg-primary/15 p-3 text-sm">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mb-4 rounded-md bg-cta/10 p-3 text-sm">
          {error}
        </p>
      ) : null}
      {members.length === 0 ? <p className="mb-6">{t.empty}</p> : null}
      <ul className="mb-8 space-y-2">
        {members.map((member) => {
          const isMe = member.userId === myUserId;
          return (
            <li
              key={member.id}
              className="flex flex-wrap items-center gap-3 rounded-md border border-dark/15 bg-white p-3"
            >
              <span className="font-semibold">{member.pending ? member.email : member.name}</span>
              <span className="text-sm text-dark/70">{member.email}</span>
              {member.pending ? (
                <span className="rounded-full bg-cta/15 px-2 py-0.5 text-xs">{t.pending}</span>
              ) : null}
              {isMe ? <span className="text-xs">({t.you})</span> : null}
              <span className="ml-auto flex items-center gap-2">
                {member.role === 'admin' || member.role === 'editor' ? (
                  <label className="text-sm">
                    <span className="sr-only">
                      {t.role} · {member.email}
                    </span>
                    <select
                      value={member.role}
                      disabled={busy || isMe}
                      onChange={(event) => {
                        const next = event.target.value as TeamRole;
                        run(async () => {
                          const { data } = await api.patch<{ data: Member }>(
                            `${base}/${member.id}`,
                            { role: next },
                          );
                          replace(members.map((item) => (item.id === data.id ? data : item)));
                          return t.roleChanged;
                        });
                      }}
                      className="rounded-md border border-dark/30 bg-white px-2 py-1"
                    >
                      {TEAM_ROLES.map((option) => (
                        <option key={option} value={option}>
                          {t.roles[option]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <span className="text-sm">{t.roles[member.role]}</span>
                )}
                <Button
                  variant="plain"
                  disabled={busy}
                  onClick={() => {
                    if (!confirm(t.confirmRemove.replace('{email}', member.email))) return;
                    run(async () => {
                      await api.delete(`${base}/${member.id}`);
                      replace(members.filter((item) => item.id !== member.id));
                      return t.removed;
                    });
                  }}
                >
                  {t.remove}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      <section className="rounded-md border border-dark/15 bg-white p-4" aria-label={t.invite}>
        <h2 className="mb-2 font-heading text-xl font-extrabold">{t.invite}</h2>
        <p className="mb-4 text-sm text-dark/80">{t.inviteHint}</p>
        <form onSubmit={invite} className="grid gap-x-4 md:grid-cols-3">
          <Field
            label={t.email}
            name="email"
            type="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
          <Select
            label={t.role}
            name="role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value as TeamRole);
            }}
          >
            {TEAM_ROLES.map((option) => (
              <option key={option} value={option}>
                {t.roles[option]}
              </option>
            ))}
          </Select>
          <div className="mb-4 flex items-end">
            <Button type="submit" disabled={busy || email.trim() === ''}>
              {busy ? messages.common.saving : t.send}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
