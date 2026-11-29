import 'server-only';
import { one, sql } from '@/lib/db';
import {
  AGE_BANDS, NEWS_SOURCES, TOPICS, isLocale, type AgeBand, type Locale,
} from '@/lib/domain';
import { isCountry, regionsOf } from '@/lib/geo';
import type { PlayerContext } from '@/lib/content';

export interface Participant extends PlayerContext {
  best_streak: number;
  daily_streak: number;
  best_daily: number;
  last_daily: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export interface ProfileInput {
  id: string;
  locale: Locale;
  country: string;
  region: string | null;
  ageBand: AgeBand;
  interests: string[];
  sources: string[];
}

export function parseProfile(body: unknown): ProfileInput | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (!isUuid(b.id)) return null;
  if (typeof b.locale !== 'string' || !isLocale(b.locale)) return null;
  if (!isCountry(b.country)) return null;
  if (!(AGE_BANDS as readonly unknown[]).includes(b.ageBand)) return null;
  const regions = regionsOf(b.country);
  const region = typeof b.region === 'string' && regions && b.region in regions ? b.region : null;
  const list = (v: unknown, allowed: readonly string[]) => (Array.isArray(v) ? v : [])
    .filter((x): x is string => typeof x === 'string' && allowed.includes(x))
    .slice(0, 14);
  return {
    id: b.id,
    locale: b.locale,
    country: b.country,
    region,
    ageBand: b.ageBand as AgeBand,
    interests: [...new Set(list(b.interests, TOPICS))],
    sources: [...new Set(list(b.sources, NEWS_SOURCES))],
  };
}

export async function upsertParticipant(p: ProfileInput): Promise<Participant> {
  await sql(
    `insert into participants (id, locale, country, region, age_band, interests, sources)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (id) do update set locale = excluded.locale, country = excluded.country,
       region = excluded.region, age_band = excluded.age_band,
       interests = excluded.interests, sources = excluded.sources, updated_at = now()`,
    [p.id, p.locale, p.country, p.region, p.ageBand, p.interests, p.sources],
  );
  return (await getParticipant(p.id))!;
}

export async function getParticipant(id: string): Promise<Participant | null> {
  if (!isUuid(id)) return null;
  const row = await one<Participant & { last_daily: Date | string | null }>(
    `select id, locale, country, region, age_band, interests, sources,
       best_streak, daily_streak, best_daily, last_daily
     from participants where id = $1`,
    [id],
  );
  if (!row) return null;
  return {
    ...row,
    last_daily: row.last_daily ? new Date(row.last_daily).toISOString().slice(0, 10) : null,
  };
}

// "Start over". The participant's identifier is replaced by a fresh random one
// that is never given to anybody. Their rounds and answers follow it (the
// foreign keys cascade on update), so the statistics do not change, but the
// identifier the browser held now matches nothing: from this moment nobody,
// including us, can link those past answers to the person again.
export async function resetParticipant(id: string): Promise<void> {
  await sql(`delete from rate_limits where key like $1`, [`%:p:${id}`]);
  await sql(`update participants set id = gen_random_uuid(), updated_at = now() where id = $1`, [id]);
}
