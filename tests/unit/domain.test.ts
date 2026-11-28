import { describe, expect, it } from 'vitest';
import {
  AGE_BANDS, isConfidence, isLocale, isTechnique, issueNumber, scoreAnswer, TECHNIQUES,
} from '@/lib/domain';

describe('scoreAnswer', () => {
  it('rewards confident correct answers most', () => {
    expect(scoreAnswer(true, 1)).toBe(60);
    expect(scoreAnswer(true, 2)).toBe(80);
    expect(scoreAnswer(true, 3)).toBe(100);
  });

  it('penalises confident wrong answers most', () => {
    expect(scoreAnswer(false, 1)).toBe(0);
    expect(scoreAnswer(false, 2)).toBe(-20);
    expect(scoreAnswer(false, 3)).toBe(-50);
  });
});

describe('issueNumber', () => {
  it('counts days from the first edition', () => {
    expect(issueNumber('2026-11-01')).toBe(1);
    expect(issueNumber('2026-11-28')).toBe(28);
  });

  it('never goes below one', () => {
    expect(issueNumber('2020-01-01')).toBe(1);
  });
});

describe('guards', () => {
  it('accepts only known values', () => {
    expect(isLocale('es')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isConfidence(3)).toBe(true);
    expect(isConfidence(4)).toBe(false);
    expect(isTechnique('urgency')).toBe(true);
    expect(isTechnique('nonsense')).toBe(false);
  });

  it('keeps the minimum age at 14', () => {
    expect(AGE_BANDS[0]).toBe('14-17');
    expect(AGE_BANDS).not.toContain('u18');
  });

  it('has eight techniques', () => {
    expect(TECHNIQUES).toHaveLength(8);
  });
});
