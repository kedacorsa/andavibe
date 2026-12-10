import { describe, expect, it } from 'vitest';
import { distance, duration } from './format';

describe('duration', () => {
  it('uses minutes, hours or both', () => {
    expect(duration(45)).toEqual({ key: 'minutes', values: { minutes: 45 } });
    expect(duration(120)).toEqual({ key: 'hours', values: { hours: 2 } });
    expect(duration(90)).toEqual({ key: 'hoursMinutes', values: { hours: 1, minutes: 30 } });
  });
});

describe('distance', () => {
  it('rounds short distances to 50 meters and long ones to a decimal in the locale', () => {
    expect(distance(12, 'es')).toEqual({ key: 'meters', values: { meters: 50 } });
    expect(distance(730, 'es')).toEqual({ key: 'meters', values: { meters: 750 } });
    expect(distance(2340, 'es')).toEqual({ key: 'kilometers', values: { km: '2,3' } });
    expect(distance(2340, 'en')).toEqual({ key: 'kilometers', values: { km: '2.3' } });
  });
});
