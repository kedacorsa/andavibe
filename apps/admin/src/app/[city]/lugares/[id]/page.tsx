'use client';

import { EditPlaceScreen } from '../../../../features/places/edit-place-screen';

/** /{city}/lugares/{id}: a place, or a stop of a route, as it was last saved. */
export default function EditPlacePage() {
  return <EditPlaceScreen listKind="place" />;
}
