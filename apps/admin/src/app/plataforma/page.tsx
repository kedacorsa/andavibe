import { redirect } from 'next/navigation';

/** /plataforma: its first screen is the list of cities. */
export default function PlatformPage() {
  redirect('/plataforma/ciudades');
}
