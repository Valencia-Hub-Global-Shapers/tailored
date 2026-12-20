'use client';

import { AnimatePresence, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Generating } from '@/components/game/Generating';
import { RevealSheet } from '@/components/game/RevealSheet';
import { SwipeCard } from '@/components/game/SwipeCard';
import type { AnswerResponse, PublicItem, Reveal, StartResponse } from '@/components/game/types';
import { format, useI18n } from '@/lib/client/I18n';
import { useSimpleMode } from '@/lib/client/simple';
import { ApiError, markSwipeHint, swipeHintSeen } from '@/lib/client/store';
import { playerApi, useProfile } from '@/lib/client/useProfile';
import type { Confidence, Guess, Mode } from '@/lib/domain';
import { Results, type Summary } from './Results';

type Phase = 'loading' | 'error' | 'playing' | 'results';

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Not supported; purely decorative.
  }
}

export function Game({ mode }: { mode: Mode }) {
  const { locale, t } = useI18n();
  const profile = useProfile(locale);
  const reduce = useReducedMotion();
  // Easy mode answers with the buttons only: an accidental drag never counts.
  const simple = useSimpleMode();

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

  if (phase === 'results' && summary) {
    return <Results summary={summary} onReplay={mode === 'daily' ? undefined : () => { void start(); }} />;
  }

  return (
    <div className="game">
      <div className="game-top">
        {simple ? (
          <Link className="btn btn-ghost quit-btn" href={`/${locale}/play`} aria-label={t.game.quit}>
            <Icon name="close" size={18} />
            {t.simple.quit}
          </Link>
        ) : (
          <Link className="icon-btn" href={`/${locale}/play`} aria-label={t.game.quit}>
            <Icon name="close" size={18} />
          </Link>
        )}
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

      {simple && mode !== 'streak' && total && phase === 'playing' && (
        <p className="progress-text">{format(t.simple.progress, { n: index + 1, total })}</p>
      )}

      {run?.demo && phase === 'playing' && <p className="demo-note">{t.common.demo}</p>}

      {phase === 'loading' && <Generating />}

      {phase === 'error' && (
        <div className="generating">
          <h2 style={{ fontSize: 28 }}>{errorCode === 'rate_limited' ? t.common.tooMany : errorCode === 'no_content' || errorCode === 'ai_failed' ? t.game.noContent : t.common.error}</h2>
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
                locked={Boolean(reveal) || busy || simple}
                reduce={Boolean(reduce)}
                onSwipe={(guess) => void submit(guess)}
              />
            </AnimatePresence>
            {showHint && !simple && <p className="hint">{t.game.swipeHint}</p>}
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

      <RevealSheet reveal={reveal} last={Boolean(pending?.finished)} onNext={advance} />
    </div>
  );
}
