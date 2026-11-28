'use client';

import { motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { NewsCard } from '@/components/NewsCard';
import { useI18n } from '@/lib/client/I18n';
import type { Guess } from '@/lib/domain';
import type { PublicItem } from './types';

export const SWIPE_THRESHOLD = 110;

// Each card owns its position, so the exit animation of the card that
// leaves never drags the next one with it.
const cardVariants = {
  exit: (dir: number) => ({ opacity: 0, x: dir * 320, rotate: dir * 12, transition: { duration: 0.32 } }),
};

export function SwipeCard({ item, reveal, locked, reduce, onSwipe }: {
  item: PublicItem;
  reveal: { kind: 'real' | 'fake'; sourceName: string | null } | null;
  locked: boolean;
  reduce: boolean;
  onSwipe: (guess: Guess) => void;
}) {
  const { t } = useI18n();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-9, 9]);
  const fakeOpacity = useTransform(x, [-SWIPE_THRESHOLD, -30], [1, 0]);
  const realOpacity = useTransform(x, [30, SWIPE_THRESHOLD], [0, 1]);

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.x > SWIPE_THRESHOLD) onSwipe('real');
    else if (info.offset.x < -SWIPE_THRESHOLD) onSwipe('fake');
  }

  return (
    <motion.div
      className="card-wrap"
      style={{ x, rotate }}
      drag={locked ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={onDragEnd}
      variants={reduce ? undefined : cardVariants}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : 'exit'}
      transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1] }}
      whileTap={{ cursor: 'grabbing' }}
    >
      <motion.span className="swipe-tag left" style={{ opacity: fakeOpacity }}>{t.common.fake}</motion.span>
      <motion.span className="swipe-tag right" style={{ opacity: realOpacity }}>{t.common.real}</motion.span>
      <NewsCard item={item} reveal={reveal} />
    </motion.div>
  );
}
