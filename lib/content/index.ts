// Content: real headlines (RSS), budgeted AI fakes and how rounds pick them.
// See shared.ts for the strategy that keeps AI usage within the daily budget.
export {
  contentMode, poolTopic, STREAK_BATCH, STREAK_LOW,
  type PlayerContext, type PoolTopic, type Segment,
} from './shared';
export { ensureReal } from './real';
export { ensureFakes, retryDue } from './fakes';
export { pickTraining, toPublic, type PublicItem } from './select';
export { pickStreakItem, prepareStreak, refillStreak, streakStock } from './streak';
export { dailySet } from './daily';
