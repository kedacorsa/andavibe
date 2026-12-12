import { describe, expect, it } from 'vitest';
import { interactionInputSchema, nearParamSchema, placesQuerySchema } from './public';

describe('nearParamSchema', () => {
  it('reads lat,lng in that order', () => {
    expect(nearParamSchema.parse('3.45,-76.53')).toEqual({ lat: 3.45, lng: -76.53 });
  });

  it.each(['3.45', '91,10', '3.45,-181', 'abc,def', '3.45;-76.53', '3.45,-76.53,1'])(
    'rejects %s',
    (value) => {
      expect(nearParamSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe('placesQuerySchema', () => {
  it('defaults to places of kind place with the default page size', () => {
    expect(placesQuerySchema.parse({})).toEqual({ kind: 'place', limit: 20 });
  });

  it('reads filters from query string values', () => {
    expect(
      placesQuerySchema.parse({
        kind: 'getaway',
        iconic: 'true',
        free: 'false',
        near: '3.45,-76.53',
        radius: '5000',
        limit: '1000',
        locale: 'en',
      }),
    ).toEqual({
      kind: 'getaway',
      iconic: true,
      free: false,
      near: { lat: 3.45, lng: -76.53 },
      radius: 5000,
      limit: 50,
      locale: 'en',
    });
  });

  it('never lists stops on their own', () => {
    expect(placesQuerySchema.safeParse({ kind: 'stop' }).success).toBe(false);
  });

  it('requires near for radius and caps it at 50 km', () => {
    expect(placesQuerySchema.safeParse({ radius: '100' }).success).toBe(false);
    expect(placesQuerySchema.safeParse({ near: '3.4,-76.5', radius: '50001' }).success).toBe(false);
  });
});

describe('interactionInputSchema', () => {
  const valid = {
    targetType: 'place',
    targetId: '05ba1f53-6ad6-4585-abe3-8503d144ba1b',
    kind: 'view',
  };

  it('takes a view, a directions tap or a share of a place or route', () => {
    expect(interactionInputSchema.safeParse(valid).success).toBe(true);
    expect(
      interactionInputSchema.safeParse({ ...valid, targetType: 'route', kind: 'share' }).success,
    ).toBe(true);
  });

  it('refuses save, unknown kinds, events for now and extra fields', () => {
    for (const input of [
      { ...valid, kind: 'save' },
      { ...valid, kind: 'like' },
      { ...valid, targetType: 'event' },
      { ...valid, targetId: 'nope' },
      { ...valid, userId: valid.targetId },
    ]) {
      expect(interactionInputSchema.safeParse(input).success).toBe(false);
    }
  });
});
