import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

const CONTROL =
  'w-full rounded-md border border-dark/30 bg-white px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary';

interface Labelled {
  label: string;
  /** Also the id of the control, unless `id` is given. */
  name: string;
  hint?: string;
}

function Wrapper({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-4 block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-dark/70">{hint}</span> : null}
    </label>
  );
}

/** A labelled input. The label is always visible and tied to the input by id. */
export function Field({
  label,
  name,
  hint,
  id = name,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & Labelled) {
  return (
    <Wrapper label={label} htmlFor={id} hint={hint}>
      <input id={id} name={name} className={`${CONTROL} ${className}`} {...rest} />
    </Wrapper>
  );
}

export function TextArea({
  label,
  name,
  hint,
  id = name,
  className = '',
  rows = 3,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & Labelled) {
  return (
    <Wrapper label={label} htmlFor={id} hint={hint}>
      <textarea id={id} name={name} rows={rows} className={`${CONTROL} ${className}`} {...rest} />
    </Wrapper>
  );
}

export function Select({
  label,
  name,
  hint,
  id = name,
  className = '',
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & Labelled) {
  return (
    <Wrapper label={label} htmlFor={id} hint={hint}>
      <select id={id} name={name} className={`${CONTROL} ${className}`} {...rest}>
        {children}
      </select>
    </Wrapper>
  );
}
