'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Notice } from '../../components/status';
import { SessionGate } from '../../features/auth/session-gate';
import { messages } from '../../lib/messages';

const SECTIONS = [
  { href: '/plataforma/ciudades', label: messages.platform.cities },
  { href: '/plataforma/categorias', label: messages.platform.categories },
];

/**
 * /plataforma: the superadmin screens. Anyone else sees a notice; the API answers 403 to
 * them anyway (docs/05-permisos.md).
 */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = messages.platform;
  return (
    <SessionGate screen="panel">
      {(me) =>
        me?.isSuperadmin ? (
          <>
            <header className="border-b border-dark/10 bg-white">
              <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                <p className="font-heading text-lg font-extrabold text-primary">
                  {messages.common.brand} <span className="text-dark">· {t.title}</span>
                </p>
                <nav aria-label={t.title} className="flex flex-1 gap-4">
                  {SECTIONS.map((section) => (
                    <Link
                      key={section.href}
                      href={section.href}
                      aria-current={pathname.startsWith(section.href) ? 'page' : undefined}
                      className={`rounded-md px-2 py-1 font-semibold hover:bg-surface ${pathname.startsWith(section.href) ? 'text-primary' : ''}`}
                    >
                      {section.label}
                    </Link>
                  ))}
                </nav>
                <Link href="/" className="text-sm underline">
                  {t.backToPanel}
                </Link>
              </div>
            </header>
            <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
          </>
        ) : me ? (
          <Notice title={t.title}>{t.onlySuperadmin}</Notice>
        ) : null
      }
    </SessionGate>
  );
}
