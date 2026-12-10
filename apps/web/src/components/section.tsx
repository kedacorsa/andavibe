import type { ReactNode } from 'react';

/** A titled block of a page, with an optional link to see everything. */
export function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 id={id} className="font-heading text-xl md:text-2xl">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** What a block says when it has nothing to show. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-dark/30 p-4 text-sm">{children}</p>;
}
