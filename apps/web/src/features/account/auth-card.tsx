import type { ReactNode } from 'react';

/** The frame of the account screens: a narrow column with its title. */
export function AuthCard({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md space-y-5 px-4 py-8">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl">{title}</h1>
        {intro ? <p>{intro}</p> : null}
      </div>
      {children}
    </div>
  );
}
