'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { PercentileTile, type ScopeStanding } from '@/components/Percentile';
import { format, useI18n } from '@/lib/client/I18n';
import { loadProfile } from '@/lib/client/store';
import { flag } from '@/lib/geo';
import type { Confidence, Mode, Technique } from '@/lib/domain';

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
  newBadges: Technique[];
  bestStreak: number;
  dailyStreak: number;
  previousBest: number;
  standing: {
    value: number | null;
    scopes: Record<'global' | 'country' | 'generation', ScopeStanding>;
  } | null;
}

function gridCode(summary: Summary): string {
  return summary.grid.map((g) => (g.correct ? '1' : '0')).join('');
}

export function Results({ summary, onReplay }: { summary: Summary; onReplay?: () => void }) {
  const { locale, t } = useI18n();
  const [copied, setCopied] = useState(false);
  // Results only ever render in the browser, after a game.
  const [origin] = useState(() => (typeof window === 'undefined' ? '' : window.location.origin));
  const [country] = useState(() => (typeof window === 'undefined' ? '' : loadProfile()?.country ?? ''));

  const isStreak = summary.mode === 'streak';
  const globalPct = summary.standing?.scopes.global.percentile ?? null;
  const streakValue = summary.correct;
  const newBest = isStreak && streakValue > summary.previousBest && streakValue > 0;
  const emoji = summary.grid.map((g) => (g.correct ? '🟦' : '🟧')).join('');

  const shareUrl = isStreak
    ? `${origin}/${locale}/c?n=${streakValue}`
    : `${origin}/${locale}`;
  const shareText = isStreak
    ? format(t.share.streak, { n: streakValue })
    : summary.mode === 'daily'
      ? `${format(t.share.daily, { issue: summary.issue ?? '', score: summary.correct, total: summary.total })}\n${emoji}${globalPct !== null ? `\n${format(t.standing.better, { p: globalPct })}` : ''}\n${t.share.tagline}`
      : `${format(t.share.train, { score: summary.correct, total: summary.total })}\n${emoji}`;

  const ogParams = new URLSearchParams({
    l: locale,
    m: summary.mode,
    s: String(summary.correct),
    t: String(summary.total),
    g: gridCode(summary),
    ...(summary.issue ? { i: String(summary.issue) } : {}),
  });

  async function share() {
    const data = { text: shareText, url: shareUrl };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch {
        // Cancelled or unsupported payload: fall through to copy.
      }
    }
    await copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function saveStory() {
    const url = `/api/og?${ogParams}&f=story`;
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], 'tailored.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: shareText });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'tailored.png';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      window.open(url, '_blank');
    }
  }

  const waText = encodeURIComponent(`${shareText}\n${shareUrl}`);
  const xText = encodeURIComponent(shareText);

  return (
    <AppShell>
      <div className="results-hero">
        <div className="eyebrow">
          <span>{isStreak ? t.results.streakOver : t.results.eyebrow}</span>
          {summary.issue && <span className="no">{format(t.play.issue, { n: summary.issue })}</span>}
        </div>
        <div className="big-score">
          <b className="tnum">{isStreak ? streakValue : summary.correct}</b>
          {!isStreak && <span>/ {summary.total}</span>}
        </div>
        {isStreak && <p className="page-lead">{format(t.results.streakResult, { n: streakValue })}{newBest ? ` · ${t.results.newBest}` : ''}</p>}
        {!isStreak && (
          <div className="grid-row" aria-hidden="true">
            {summary.grid.map((g, i) => (
              <span key={i} className={g.correct ? 'right' : 'wrong'}>{g.kind === 'fake' ? 'F' : 'R'}</span>
            ))}
          </div>
        )}
      </div>

      <div className="kv">
        <div><b>{summary.score}</b><span>{t.results.score}</span></div>
        {summary.mode === 'daily' ? (
          <div><b>{summary.dailyStreak}</b><span>{t.results.streakDays}</span></div>
        ) : (
          <div><b>{summary.bestStreak}</b><span>{t.results.bestLabel}</span></div>
        )}
      </div>

      {summary.standing && (
        <div className="block">
          <h3>{t.results.standing}</h3>
          <div className="results-standing">
            <PercentileTile compact label={t.standing.scopes.global} data={summary.standing.scopes.global} />
            <PercentileTile
              compact
              label={<>{flag(country)} {t.standing.scopes.country}</>}
              data={summary.standing.scopes.country}
            />
          </div>
        </div>
      )}

      {summary.newBadges.map((b) => (
        <div className="badge-new" key={b}>
          <div className="label">{t.results.badgesNew}</div>
          <b>{t.techniques[b].name}</b>
        </div>
      ))}

      <div className="block">
        <h3>{t.results.fooledBy}</h3>
        {summary.fooledBy.length ? (
          <div className="tech-list">
            {summary.fooledBy.map((tech) => (
              <div className="tech-pill" key={tech}>
                <b>{t.techniques[tech].name}</b>
                <span>{t.techniques[tech].short}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="block-help">{t.results.caughtAll}</p>
        )}
      </div>

      <div className="block">
        <h3>{t.results.calibration}</h3>
        <p className="block-help">{t.results.calibrationHelp}</p>
        <div className="calib">
          {summary.calibration.map((c) => {
            const pct = c.total ? Math.round((c.correct / c.total) * 100) : 0;
            return (
              <div className="calib-row" key={c.confidence}>
                <span>{t.confidence[c.confidence]}</span>
                <div className="bar"><i style={{ width: `${pct}%` }} /></div>
                <span className="tnum">{c.total ? `${c.correct}/${c.total}` : '·'}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="actions">
        <button className="btn btn-accent btn-lg btn-block" onClick={() => void share()}>
          <Icon name="share" size={18} />
          {isStreak ? t.results.challenge : t.common.share}
        </button>
        <div className="share-row">
          <a className="btn btn-ghost" href={`https://wa.me/?text=${waText}`} target="_blank" rel="noreferrer">WhatsApp</a>
          <a className="btn btn-ghost" href={`https://x.com/intent/post?text=${xText}&url=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noreferrer">X</a>
          <button className="btn btn-ghost" onClick={() => void saveStory()}>
            <Icon name="download" size={16} />
            {t.share.story}
          </button>
          <button className="btn btn-ghost" onClick={() => void copy()}>
            <Icon name={copied ? 'check' : 'copy'} size={16} />
            {copied ? t.common.copied : t.common.copy}
          </button>
        </div>
        <div className="rule" style={{ margin: '12px 0' }} />
        {onReplay && (
          <button className="btn btn-lg btn-block" onClick={onReplay}>
            {t.results.playAgain}
            <Icon name="arrow" size={18} className="arrow" />
          </button>
        )}
        {summary.mode !== 'train' && (
          <Link className="btn btn-ghost btn-lg btn-block" href={`/${locale}/play/train`}>{t.results.playTrain}</Link>
        )}
        {summary.mode !== 'streak' && (
          <Link className="btn btn-ghost btn-lg btn-block" href={`/${locale}/play/streak`}>{t.results.playStreak}</Link>
        )}
        <Link className="btn btn-ghost btn-lg btn-block" href={`/${locale}/standing`}>{t.results.boards}</Link>
      </div>
    </AppShell>
  );
}
