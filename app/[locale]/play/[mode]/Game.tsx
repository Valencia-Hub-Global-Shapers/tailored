'use client';

import {
  AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo,
} from 'motion/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { NewsCard } from '@/components/NewsCard';
import { format, useI18n } from '@/lib/client/I18n';
import { ApiError, markSwipeHint, swipeHintSeen } from '@/lib/client/store';
import { playerApi, useProfile } from '@/lib/client/useProfile';
import type { Confidence, Guess, Mode, Technique } from '@/lib/domain';
import { Results, type Summary } from './Results';

interface PublicItem {
  id: string;
  headline: string;
  topic: string;
  publishedAt: string;
}

interface StartResponse {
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

interface Reveal {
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

interface AnswerResponse {
  reveal: Reveal;
  position: number;
  score: number;
  correct: number;
  finished: boolean;
  next?: PublicItem;
  summary?: Summary;
}

type Phase = 'loading' | 'error' | 'playing' | 'results';

const SWIPE_THRESHOLD = 110;

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Not supported; purely decorative.
  }
}

function Generating() {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, t.game.generating.length - 1)), 1600);
    return () => clearInterval(id);
  }, [t.game.generating.length]);
  return (
    <div className="generating" role="status" aria-live="polite">
      <div className="skeleton" aria-hidden="true">
        <span style={{ width: '30%' }} />
        <span style={{ width: '92%', height: 22 }} />
        <span style={{ width: '78%', height: 22 }} />
        <span style={{ width: '50%' }} />
      </div>
      <ol className="gen-steps">
        {t.game.generating.map((label, i) => (
          <li key={label} className={i < step ? 'done' : i === step ? 'now' : ''}>
            <span className="gen-dot" />
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

// Each card owns its position, so the exit animation of the card that
// leaves never drags the next one with it.
const cardVariants = {
  exit: (dir: number) => ({ opacity: 0, x: dir * 320, rotate: dir * 12, transition: { duration: 0.32 } }),
};

function SwipeCard({ item, reveal, locked, reduce, onSwipe }: {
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

export function Game({ mode }: { mode: Mode }) {
  const { locale, t } = useI18n();
  const profile = useProfile(locale);
  const reduce = useReducedMotion();

  const [phase, setPhase] = useState<Phase>('loading');
  const [errorCode, setErrorCode] = useState('');
  const [run, setRun] = useState<StartResponse | null>(null);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [confidence, setConfidence] = useState<Confidence>(2);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [pending, setPending] = useState<AnswerResponse | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [exitDir, setExitDir] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const shownAt = useRef(0);
  const started = useRef(false);


  const start = useCallback(async () => {
    setPhase('loading');
    try {
      const data = await playerApi<StartResponse>('/api/play/start', {
        body: { mode },
      });
      setRun(data);
      setItems(data.items);
      setIndex(data.position);
      setScore(data.score);
      setResults([]);
      setReveal(null);
      setPending(null);
      if (data.finished && data.summary) {
        setSummary(data.summary);
        setPhase('results');
        return;
      }
      shownAt.current = performance.now();
      setPhase('playing');
      setShowHint(!swipeHintSeen());
    } catch (error) {
      setErrorCode(error instanceof ApiError ? error.code : 'error');
      setPhase('error');
    }
  }, [mode]);

  useEffect(() => {
    if (!profile || started.current) return;
    started.current = true;
    void start();
  }, [profile, start]);

  const current = items[index];

  async function submit(guess: Guess) {
    if (!run || !current || busy || reveal) return;
    setBusy(true);
    setExitDir(guess === 'real' ? 1 : -1);
    if (showHint) {
      markSwipeHint();
      setShowHint(false);
    }
    try {
      const res = await playerApi<AnswerResponse>('/api/play/answer', {
        body: {
          runId: run.runId,
          itemId: current.id,
          guess,
          confidence,
          ms: Math.round(performance.now() - shownAt.current),
        },
      });
      vibrate(res.reveal.correct ? 18 : [30, 60, 30]);
      setReveal(res.reveal);
      setPending(res);
      setScore(res.score);
      setResults((r) => [...r, res.reveal.correct]);
    } catch (error) {
      setErrorCode(error instanceof ApiError ? error.code : 'error');
      setPhase('error');
    } finally {
      setBusy(false);
    }
  }

  function advance() {
    if (!pending) return;
    if (pending.finished) {
      setSummary(pending.summary ?? null);
      setReveal(null);
      setPhase('results');
      window.scrollTo({ top: 0 });
      return;
    }
    if (pending.next) setItems((list) => [...list, pending.next!]);
    setReveal(null);
    setPending(null);
    setIndex((i) => i + 1);
    setConfidence(2);
    shownAt.current = performance.now();
  }

  if (!profile) return <div className="game" />;

  const total = run?.total ?? null;
  const verdictTitle = reveal
    ? reveal.correct
      ? (reveal.kind === 'fake' ? t.game.correctFake : t.game.correctReal)
      : (reveal.kind === 'fake' ? t.game.wrongFake : t.game.wrongReal)
    : '';

  if (phase === 'results' && summary) {
    return <Results summary={summary} onReplay={mode === 'daily' ? undefined : () => { void start(); }} />;
  }

  return (
    <div className="game">
      <div className="game-top">
        <Link className="icon-btn" href={`/${locale}/play`} aria-label={t.game.quit}>
          <Icon name="close" size={18} />
        </Link>
        {mode === 'streak' ? (
          <div className="streak-count">
            {t.game.streakLabel} <b>{results.filter(Boolean).length}</b>
          </div>
        ) : (
          <div className="seg-progress" aria-label={total ? format(t.game.progress, { n: index + 1, total }) : ''}>
            {Array.from({ length: total ?? 0 }, (_, i) => (
              <span
                key={i}
                className={i < results.length ? (results[i] ? 'right' : 'wrong') : i === index ? 'now' : ''}
              />
            ))}
          </div>
        )}
        <div className="game-score">{score} {t.common.points}</div>
      </div>

      {run?.demo && phase === 'playing' && <p className="demo-note">{t.common.demo}</p>}

      {phase === 'loading' && <Generating />}

      {phase === 'error' && (
        <div className="generating">
          <h2 style={{ fontSize: 28 }}>{errorCode === 'no_content' || errorCode === 'ai_failed' ? t.game.noContent : t.common.error}</h2>
          <button className="btn" onClick={() => void start()}>{t.common.retry}</button>
        </div>
      )}

      {phase === 'playing' && current && (
        <>
          <div className="game-stage">
            <AnimatePresence mode="popLayout" initial={false} custom={exitDir}>
              <SwipeCard
                key={current.id}
                item={current}
                reveal={reveal ? { kind: reveal.kind, sourceName: reveal.sourceName } : null}
                locked={Boolean(reveal) || busy}
                reduce={Boolean(reduce)}
                onSwipe={(guess) => void submit(guess)}
              />
            </AnimatePresence>
            {showHint && <p className="hint">{t.game.swipeHint}</p>}
          </div>

          <div className="controls">
            <div>
              <div className="conf-label"><span>{t.confidence.label}</span></div>
              <div className="segmented" role="group" aria-label={t.confidence.label} style={{ marginTop: 8 }}>
                {([1, 2, 3] as Confidence[]).map((c) => (
                  <button key={c} aria-pressed={confidence === c} onClick={() => setConfidence(c)}>
                    {t.confidence[c]}
                  </button>
                ))}
              </div>
            </div>
            <div className="verdict-btns">
              <button className="verdict fake" disabled={busy || Boolean(reveal)} onClick={() => void submit('fake')}>
                {t.common.fake}
              </button>
              <button className="verdict real" disabled={busy || Boolean(reveal)} onClick={() => void submit('real')}>
                {t.common.real}
              </button>
            </div>
          </div>
        </>
      )}

      <AnimatePresence>
        {reveal && (
          <>
            <motion.div
              className="sheet-backdrop"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={advance}
            />
            <motion.section
              className="sheet"
              role="dialog"
              aria-modal="true"
              aria-label={verdictTitle}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            >
              <div className="sheet-inner">
                <div className="sheet-grip" />
                <div className="verdict-line">
                  <h2 className={reveal.correct ? 'ok' : 'ko'}>{verdictTitle}</h2>
                  <span className="pts">{reveal.points > 0 ? '+' : ''}{reveal.points} {t.common.points}</span>
                </div>

                {reveal.kind === 'fake' && reveal.technique && (
                  <div className="reveal-block">
                    <div className="reveal-label">{t.game.technique}</div>
                    <div className="technique-name">{t.techniques[reveal.technique].name}</div>
                    <p style={{ marginTop: 6 }}>{reveal.explanation || t.techniques[reveal.technique].short}</p>
                  </div>
                )}
                {reveal.kind === 'fake' && reveal.appeal && (
                  <div className="reveal-block">
                    <div className="reveal-label">{t.game.whyYou}</div>
                    <p>{reveal.appeal}</p>
                  </div>
                )}
                {reveal.kind === 'fake' && reveal.tells.length > 0 && (
                  <div className="reveal-block">
                    <div className="reveal-label">{t.game.tells}</div>
                    <ul className="tells">
                      {reveal.tells.map((tell) => <li key={tell}>{tell}</li>)}
                    </ul>
                  </div>
                )}
                {reveal.kind === 'real' && (
                  <div className="reveal-block">
                    <div className="reveal-label">{t.game.source}</div>
                    <div className="technique-name">{reveal.sourceName}</div>
                    <p style={{ marginTop: 6 }}>{reveal.verify || t.game.verifyTip}</p>
                    {reveal.sourceUrl && (
                      <p style={{ marginTop: 10 }}>
                        <a className="link" href={reveal.sourceUrl} target="_blank" rel="noreferrer noopener">
                          {t.game.readOriginal}
                        </a>
                      </p>
                    )}
                  </div>
                )}

                <div className="sheet-actions">
                  <button className="btn btn-lg btn-block" onClick={advance} autoFocus>
                    {pending?.finished ? t.common.continue : t.common.next}
                    <Icon name="arrow" size={18} className="arrow" />
                  </button>
                </div>
              </div>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
