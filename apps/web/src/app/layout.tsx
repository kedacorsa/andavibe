import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { messages } from '../lib/messages';

export const metadata: Metadata = {
  title: messages.es.metadata.title,
  description: messages.es.metadata.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
