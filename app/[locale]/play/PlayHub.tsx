'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { format, useI18n } from '@/lib/client/I18n';
import { playerApi, useProfile } from '@/lib/client/useProfile';
import { issueNumber, todayUtc } from '@/lib/domain';

interface Me {
  participant: {
    daily_streak: number;
    best_streak: number;
    last_daily: string | null;
  };
}

function untilMidnightUtc(): string {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const mins = Math.max(1, Math.round((next - now.getTime()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

export function PlayHub() {
  const { locale, t } = useI18n();
  const profile = useProfile(locale);
  const [me, setMe] = useState<Me | null>(null);
  const [countdown, setCountdown] = useState(untilMidnightUtc);

  useEffect(() => {
    if (!profile) return;
    playerApi<Me>('/api/me').then(setMe).catch(() => setMe(null));
  }, [profile]);

  useEffect(() => {
    const id = setInterval(() => setCountdown(untilMidnightUtc()), 30_000);
    return () => clearInterval(id);
  }, []);

  if (!profile) return <AppShell><div style={{ minHeight: '60dvh' }} /></AppShell>;

  const today = todayUtc();
  const doneToday = me?.participant.last_daily === today;
  const streak = me?.participant.daily_streak ?? 0;
  const base = `/${locale}/play`;

  return (
    <AppShell>
      <div className="eyebrow"><span>{t.play.eyebrow}</span></div>
      <h1 className="page-title">{t.play.title}</h1>

      <div className="hub-modes">
        <Link className="hub-mode featured" href={`${base}/daily`}>
          <div className="hub-kicker">
            <span>{t.landing.modes.daily.name}</span>
            <span className="hub-side">{format(t.play.issue, { n: issueNumber(today) })}</span>
          </div>
          <h2>{doneToday ? t.play.dailyDone : t.landing.modes.daily.name}</h2>
          <p>{doneToday ? format(t.play.dailyNext, { time: countdown }) : t.landing.modes.daily.text}</p>
          <div className="hub-status">
            {streak > 0 && (
              <span><Icon name="flame" size={14} className="flame" /> <b>{format(t.play.dailyStreak, { n: streak })}</b></span>
            )}
          </div>
          <span className="hub-cta">
            {doneToday ? t.results.boards : t.play.start}
            <Icon name="arrow" size={16} />
          </span>
        </Link>

        <Link className="hub-mode" href={`${base}/train`}>
          <div className="hub-kicker"><span>{t.landing.modes.train.name}</span><span className="hub-side">6</span></div>
          <h2>{t.landing.modes.train.name}</h2>
          <p>{t.landing.modes.train.text}</p>
          <span className="hub-cta">{t.play.start}<Icon name="arrow" size={16} /></span>
        </Link>

        <Link className="hub-mode" href={`${base}/streak`}>
          <div className="hub-kicker">
            <span>{t.landing.modes.streak.name}</span>
            <span className="hub-side">{format(t.play.bestStreak, { n: me?.participant.best_streak ?? 0 })}</span>
          </div>
          <h2>{t.landing.modes.streak.name}</h2>
          <p>{t.landing.modes.streak.text}</p>
          <span className="hub-cta">{t.play.start}<Icon name="arrow" size={16} /></span>
        </Link>
      </div>

      <div className="player-line">
        <span>{t.ages[profile.ageBand]} · {profile.interests.map((i) => t.topics[i as keyof typeof t.topics]).slice(0, 3).join(', ')}</span>
        <Link className="link" href={`/${locale}/start`}>{t.play.editProfile}</Link>
      </div>
    </AppShell>
  );
}
