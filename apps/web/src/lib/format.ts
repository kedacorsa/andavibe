// Numbers shown on cards and pages, as message keys and values: the words live in the
// message files, never here.

export type TimeMessage =
  | { key: 'minutes'; values: { minutes: number } }
  | { key: 'hours'; values: { hours: number } }
  | { key: 'hoursMinutes'; values: { hours: number; minutes: number } };

export function duration(totalMinutes: number): TimeMessage {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return { key: 'minutes', values: { minutes } };
  if (minutes === 0) return { key: 'hours', values: { hours } };
  return { key: 'hoursMinutes', values: { hours, minutes } };
}

export type DistanceMessage =
  { key: 'meters'; values: { meters: number } } | { key: 'kilometers'; values: { km: string } };

/** Under a kilometer in meters rounded to 50; above, kilometers with one decimal. */
export function distance(meters: number, locale: string): DistanceMessage {
  if (meters < 1000)
    return { key: 'meters', values: { meters: Math.max(50, Math.round(meters / 50) * 50) } };
  const km = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(meters / 1000);
  return { key: 'kilometers', values: { km } };
}
