'use client';

import type { ReactNode } from 'react';

const INPUT =
  'w-full rounded-xl border border-dark/30 bg-white px-3 py-2.5 text-base focus:border-dark focus:outline-none focus:ring-2 focus:ring-dark/20';

/** A labelled input. The hint is read with the field, so its rule is heard before typing. */
export function Field({
  id,
  label,
  hint,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={id}
        className={INPUT}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...input}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-dark/80">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      aria-disabled={busy}
      className="w-full rounded-xl bg-cta px-4 py-3 font-medium text-dark hover:brightness-95 disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/** A failure, announced as soon as it appears. */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl border border-dark/30 bg-white p-3 text-sm">
      {children}
    </p>
  );
}

/** A success or a note, announced without interrupting. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-xl bg-primary/40 p-3 text-sm">
      {children}
    </p>
  );
}
