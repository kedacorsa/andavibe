import { describe, expect, it } from 'vitest';
import { VERDE_PACIFICO } from '../constants/theme';
import { createTenantInputSchema, updateTenantInputSchema } from './admin-platform';

const validCreateInput = {
  slug: 'cali-sur',
  name: 'Cali Sur',
  timezone: 'America/Bogota',
  center: { lat: 3.45, lng: -76.53 },
  defaultZoom: 12,
  locales: ['es', 'en'],
  defaultLocale: 'es',
  theme: VERDE_PACIFICO,
};

describe('tenant timezone validation', () => {
  it.each(['America/Bogota', 'Europe/Madrid', 'UTC'])('accepts valid timezone %s', (timezone) => {
    expect(createTenantInputSchema.safeParse({ ...validCreateInput, timezone }).success).toBe(true);
    expect(updateTenantInputSchema.safeParse({ timezone }).success).toBe(true);
  });

  it.each([
    'Mars/Olympus',
    'Invalid/Zone',
    'America/Bogota ',
    ' America/Bogota',
    'America / Bogota',
  ])('rejects invalid or whitespace timezone %j', (timezone) => {
    const created = createTenantInputSchema.safeParse({ ...validCreateInput, timezone });
    expect(created.success).toBe(false);
    if (!created.success) {
      expect(created.error.issues.some((issue) => issue.path.join('.') === 'timezone')).toBe(true);
    }

    const updated = updateTenantInputSchema.safeParse({ timezone });
    expect(updated.success).toBe(false);
  });
});
