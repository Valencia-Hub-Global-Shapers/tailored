import { describe, expect, it } from 'vitest';
import { percentileOf } from '@/lib/standing';

describe('percentileOf', () => {
  it('is the share of other players strictly below', () => {
    // Others scored 10, 20, 30, 40; you scored 35: you beat 3 of 4.
    expect(percentileOf([10, 20, 30, 40], 35, false)).toEqual({ players: 5, percentile: 75 });
  });

  it('does not count ties as beaten', () => {
    expect(percentileOf([50, 50, 50], 50, false)).toEqual({ players: 4, percentile: 0 });
  });

  it('has no percentile when you are the only player', () => {
    expect(percentileOf([], 80, false)).toEqual({ players: 1, percentile: null });
  });

  it('excludes yourself when you are already in the list', () => {
    expect(percentileOf([10, 35], 35, true)).toEqual({ players: 2, percentile: 100 });
  });
});
