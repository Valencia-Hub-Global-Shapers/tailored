// Core vocabulary shared by server and client. Labels live in lib/i18n.

export const LOCALES = ['en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

export const AGE_BANDS = [
  'u18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+',
] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const TOPICS = [
  'politics', 'economy', 'housing', 'health', 'immigration', 'climate',
  'technology', 'science', 'sports', 'celebrities', 'crime', 'education',
  'money', 'local',
] as const;
export type Topic = (typeof TOPICS)[number];

export const NEWS_SOURCES = [
  'whatsapp', 'instagram', 'tiktok', 'x', 'facebook', 'youtube',
  'tv', 'press', 'radio', 'podcasts',
] as const;
export type NewsSource = (typeof NEWS_SOURCES)[number];

// Manipulation techniques, adapted from the DEPICT taxonomy used in
// inoculation research (Roozenbeek & van der Linden) plus the patterns
// generative AI makes cheap: precise fake data and plausible twists.
export const TECHNIQUES = [
  'emotion', 'polarization', 'conspiracy', 'false_authority',
  'fabricated_data', 'discrediting', 'urgency', 'half_truth',
] as const;
export type Technique = (typeof TECHNIQUES)[number];

export function isTechnique(value: unknown): value is Technique {
  return typeof value === 'string'
    && (TECHNIQUES as readonly string[]).includes(value);
}

export const MODES = ['daily', 'train', 'streak'] as const;
export type Mode = (typeof MODES)[number];

export type Guess = 'real' | 'fake';
export type Confidence = 1 | 2 | 3;

export const DAILY_SIZE = 5;
export const TRAIN_SIZE = 6;

// Confidence is part of the score: being sure and wrong costs points,
// which rewards calibration rather than guessing.
const POINTS_RIGHT: Record<Confidence, number> = { 1: 60, 2: 80, 3: 100 };
const POINTS_WRONG: Record<Confidence, number> = { 1: 0, 2: -20, 3: -50 };

export function scoreAnswer(correct: boolean, confidence: Confidence): number {
  return correct ? POINTS_RIGHT[confidence] : POINTS_WRONG[confidence];
}

export function isConfidence(value: unknown): value is Confidence {
  return value === 1 || value === 2 || value === 3;
}

// Puzzle numbering for the daily challenge, like a newspaper issue number.
const EPOCH = Date.UTC(2026, 10, 1);

export function todayUtc(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function issueNumber(day: string): number {
  const ms = Date.parse(`${day}T00:00:00Z`) - EPOCH;
  return Math.max(1, Math.floor(ms / 86_400_000) + 1);
}

export const BADGE_THRESHOLD = 5;
export const STREAK_BADGES = [5, 10, 25, 50] as const;
export const DAILY_BADGES = [3, 7, 30] as const;
