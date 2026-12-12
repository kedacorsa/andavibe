import { describe, expect, it } from 'vitest';
import { favoriteParamsSchema, visitParamsSchema } from './user';

const ID = '2b0c7d3e-5a4f-4b1e-9c6d-8e7f6a5b4c3d';

describe('favorites and visits params (D-080)', () => {
  it('takes places and routes, not events yet', () => {
    expect(favoriteParamsSchema.parse({ type: 'place', id: ID })).toEqual({
      type: 'place',
      id: ID,
    });
    expect(favoriteParamsSchema.safeParse({ type: 'route', id: ID }).success).toBe(true);
    expect(favoriteParamsSchema.safeParse({ type: 'event', id: ID }).success).toBe(false);
  });

  it('rejects an id that is not a uuid', () => {
    expect(favoriteParamsSchema.safeParse({ type: 'place', id: 'cristo-rey' }).success).toBe(false);
    expect(visitParamsSchema.safeParse({ placeId: "1' OR 1=1" }).success).toBe(false);
  });
});
