import { describe, expect, it } from 'vitest';
import { cacheTag, revalidateInputSchema } from './revalidate';

describe('cache tags', () => {
  it('start with the city', () => {
    expect(cacheTag('cali', 'content')).toBe('cali:content');
    expect(cacheTag('santa-marta', 'city')).toBe('santa-marta:city');
  });
});

describe('revalidateInputSchema', () => {
  it('accepts tags built by cacheTag', () => {
    expect(revalidateInputSchema.parse({ tags: [cacheTag('cali', 'catalogs')] })).toEqual({
      tags: ['cali:catalogs'],
    });
  });

  it.each([
    { tags: [] },
    { tags: ['cali'] },
    { tags: ['cali:anything'] },
    { tags: ['Cali:content'] },
    { tags: ['cali:content', 'x:content\n'] },
    { tags: ['cali:content'], extra: true },
  ])('rejects %j', (body) => {
    expect(revalidateInputSchema.safeParse(body).success).toBe(false);
  });
});
