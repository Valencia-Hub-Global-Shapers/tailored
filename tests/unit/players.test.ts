import { describe, expect, it } from 'vitest';
import { isUuid, parseProfile } from '@/lib/players';

const base = {
  id: '6f1c2a5e-3b4d-4e8f-9a1b-2c3d4e5f6a7b',
  locale: 'es',
  country: 'ES',
  region: 'ES-VC',
  ageBand: '25-34',
  interests: ['housing', 'politics', 'health'],
  sources: ['whatsapp'],
};

describe('parseProfile', () => {
  it('accepts a valid profile', () => {
    const p = parseProfile(base);
    expect(p).not.toBeNull();
    expect(p?.region).toBe('ES-VC');
    expect(p?.interests).toEqual(['housing', 'politics', 'health']);
  });

  it('rejects bad ids, countries, locales and age groups', () => {
    expect(parseProfile({ ...base, id: 'not-a-uuid' })).toBeNull();
    expect(parseProfile({ ...base, country: 'XX' })).toBeNull();
    expect(parseProfile({ ...base, locale: 'xx' })).toBeNull();
    expect(parseProfile({ ...base, ageBand: 'u18' })).toBeNull();
    expect(parseProfile(null)).toBeNull();
  });

  it('drops unknown interests, unknown regions and duplicates', () => {
    const p = parseProfile({
      ...base,
      region: 'ES-ZZ',
      interests: ['housing', 'housing', 'hacking', 42],
      sources: ['tiktok', 'carrier-pigeon'],
    });
    expect(p?.region).toBeNull();
    expect(p?.interests).toEqual(['housing']);
    expect(p?.sources).toEqual(['tiktok']);
  });
});

describe('isUuid', () => {
  it('recognises v4 ids only', () => {
    expect(isUuid(base.id)).toBe(true);
    expect(isUuid('123')).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
