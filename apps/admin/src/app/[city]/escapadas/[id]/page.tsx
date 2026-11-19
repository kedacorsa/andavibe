'use client';

import { EditPlaceScreen } from '../../../../features/places/edit-place-screen';

/** /{city}/escapadas/{id}: a getaway as it was last saved. */
export default function EditGetawayPage() {
  return <EditPlaceScreen listKind="getaway" />;
}
