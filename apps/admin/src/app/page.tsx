import { messages } from '../lib/messages';

export default function HomePage() {
  const t = messages.es.home;

  return (
    <main>
      <h1>{t.title}</h1>
      <p>{t.status}</p>
    </main>
  );
}
