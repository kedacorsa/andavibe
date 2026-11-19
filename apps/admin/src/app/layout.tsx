import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { messages } from '../lib/messages';
import { SessionProvider } from '../lib/session';
import './globals.css';

export const metadata: Metadata = {
  title: messages.metadata.title,
  description: messages.metadata.description,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
