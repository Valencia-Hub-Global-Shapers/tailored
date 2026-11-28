'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/client/I18n';
import type { Technique } from '@/lib/domain';

interface Stats {
  players: number;
  answers: number;
  accuracy: number;
  countries: number;
  topTechnique: { technique: Technique; fooled: number } | null;
}

// Hidden until there is enough activity to be worth showing.
const MIN_ANSWERS = 50;

export function LiveStats({ children }: { children: React.ReactNode }) {
  const { locale, t } = useI18n();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  if (!stats || stats.answers < MIN_ANSWERS) return null;
  const n = (v: number) => v.toLocaleString(locale);
  const top = stats.topTechnique;
  return (
    <section className="section" id="live">
      <div className="wrap">
        {children}
        <div className="live">
          <div>
            <b className="tnum">{n(stats.players)}</b>
            <span>{t.landing.live.players}</span>
          </div>
          <div>
            <b className="tnum">{n(stats.answers)}</b>
            <span>{t.landing.live.answers}</span>
          </div>
          <div>
            <b className="tnum">{`${stats.accuracy}%`}</b>
            <span>{t.landing.live.accuracy}</span>
          </div>
          <div>
            <b className="tnum">{n(stats.countries)}</b>
            <span>{t.landing.live.countries}</span>
          </div>
          <div className="wide">
            <b>{top ? t.techniques[top.technique].name : '·'}</b>
            <span>
              {t.landing.live.fooledBy}
              {top ? ` · ${top.fooled}%` : ''}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
