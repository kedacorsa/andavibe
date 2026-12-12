import { describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('../../lib/browser-api', () => ({ api: { post } }));

const { track } = await import('./track');

describe('track', () => {
  it('posts the interaction of the city and swallows a failure', async () => {
    post.mockRejectedValue(new Error('down'));
    const input = {
      targetType: 'place',
      targetId: '05ba1f53-6ad6-4585-abe3-8503d144ba1b',
      kind: 'view',
    } as const;
    expect(() => {
      track('cali', input);
    }).not.toThrow();
    await Promise.resolve();
    expect(post).toHaveBeenCalledWith('/v1/cali/interactions', input);
  });
});
