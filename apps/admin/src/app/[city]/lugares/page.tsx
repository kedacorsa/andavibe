import { messages } from '../../../lib/messages';

/** /{city}/lugares. The list with filters and search arrives with task 6 of sprint 2. */
export default function PlacesPage() {
  return <h1 className="font-heading text-2xl font-extrabold">{messages.places.title}</h1>;
}
