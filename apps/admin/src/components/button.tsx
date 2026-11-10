import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'plain' };

const STYLES = {
  primary: 'bg-primary text-white hover:bg-dark',
  plain: 'border border-dark/30 bg-white text-dark hover:bg-surface',
} as const;

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      className={`rounded-md px-4 py-2 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark disabled:opacity-60 ${STYLES[variant]} ${className}`}
      {...rest}
    />
  );
}
