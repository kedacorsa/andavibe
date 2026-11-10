import { redirect } from 'next/navigation';

/** /{city}: the dashboard arrives in sprint 3; until then it leads to the places (D-039). */
export default async function CityHomePage({ params }: { params: Promise<{ city: string }> }) {
  const { city } = await params;
  redirect(`/${encodeURIComponent(city)}/lugares`);
}
