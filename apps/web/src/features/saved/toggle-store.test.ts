import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
const put = vi.fn();
const del = vi.fn();
vi.mock('../../lib/browser-api', () => ({ api: { get, put, delete: del } }));

const { load, snapshotOf, subscribe, toggle } = await import('./toggle-store');

let n = 0;
const nextKey = () => `user:/v1/cali/me/favorites/place/${String((n += 1))}`;

beforeEach(() => {
  get.mockReset();
  put.mockReset();
  del.mockReset();
});

describe('toggle store', () => {
  it('asks the API once for every button of the same target', async () => {
    get.mockResolvedValue({ data: { saved: true } });
    const key = nextKey();
    await Promise.all([load(key, '/p', 'saved'), load(key, '/p', 'saved')]);
    await load(key, '/p', 'saved');
    expect(get).toHaveBeenCalledTimes(1);
    expect(snapshotOf(key).state).toBe('on');
  });

  it('changes every button at once and tells them', async () => {
    get.mockResolvedValue({ data: { saved: false } });
    put.mockResolvedValue(undefined);
    const key = nextKey();
    await load(key, '/p', 'saved');
    const listener = vi.fn();
    subscribe(key, listener);
    await toggle(key, '/p');
    expect(put).toHaveBeenCalledWith('/p', {});
    expect(snapshotOf(key)).toEqual({ state: 'on', changed: 'on', failed: false });
    expect(listener).toHaveBeenCalled();
  });

  it('goes back when the API refuses', async () => {
    get.mockResolvedValue({ data: { visited: true } });
    del.mockRejectedValue(new Error('down'));
    const key = nextKey();
    await load(key, '/v', 'visited');
    await toggle(key, '/v');
    expect(snapshotOf(key)).toEqual({ state: 'on', changed: null, failed: true });
  });
});
