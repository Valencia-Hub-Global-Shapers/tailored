import type { ScopeStanding } from '@/components/Percentile';
import type { Confidence, Mode, Technique } from '@/lib/domain';

export interface PublicItem {
  id: string;
  headline: string;
  topic: string;
  publishedAt: string;
}

export interface StartResponse {
  runId: string;
  mode: Mode;
  items: PublicItem[];
  total: number | null;
  position: number;
  score: number;
  correct: number;
  issue: number | null;
  demo: boolean;
  finished: boolean;
  summary?: Summary;
}

export interface Reveal {
  itemId: string;
  kind: 'real' | 'fake';
  correct: boolean;
  points: number;
  technique: Technique | null;
  explanation: string | null;
  appeal: string | null;
  tells: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  verify: string | null;
}

export interface AnswerResponse {
  reveal: Reveal;
  position: number;
  score: number;
  correct: number;
  finished: boolean;
  next?: PublicItem;
  summary?: Summary;
}

export interface Summary {
  runId: string;
  mode: Mode;
  score: number;
  correct: number;
  total: number;
  issue: number | null;
  grid: { kind: 'real' | 'fake'; correct: boolean }[];
  calibration: { confidence: Confidence; total: number; correct: number }[];
  fooledBy: Technique[];
  bestStreak: number;
  dailyStreak: number;
  previousBest: number;
  standing: {
    value: number | null;
    scopes: Record<'global' | 'country' | 'generation', ScopeStanding>;
  } | null;
}
