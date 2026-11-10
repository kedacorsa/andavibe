import type { InputHTMLAttributes } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; name: string };

/** A labelled input. The label is always visible and tied to the input by id. */
export function Field({ label, name, className = '', ...rest }: Props) {
  return (
    <label htmlFor={name} className="mb-4 block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <input
        id={name}
        name={name}
        className={`w-full rounded-md border border-dark/30 bg-white px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary ${className}`}
        {...rest}
      />
    </label>
  );
}
