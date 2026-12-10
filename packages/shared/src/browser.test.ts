import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { skipEvalProbe } from './browser';

describe('skipEvalProbe', () => {
  afterEach(() => {
    z.config({ jitless: false });
  });

  it('leaves the speed-up on outside a browser', () => {
    skipEvalProbe(false);

    expect(z.config().jitless).not.toBe(true);
  });

  it('turns it off in a browser and still validates', () => {
    skipEvalProbe(true);

    expect(z.config().jitless).toBe(true);
    expect(z.object({ name: z.string() }).safeParse({ name: 1 }).success).toBe(false);
  });
});
