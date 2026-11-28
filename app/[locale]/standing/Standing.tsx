'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { PercentileTile, type ScopeStanding } from '@/components/Percentile';
import { format, useI18n } from '@/lib/client/I18n';
import { playerApi, useHydrated } from '@/lib/client/useProfile';
import { loadProfile } from '@/lib/client/store';
import type { AgeBand, Technique } from '@/lib/domain';
import { flag } from '@/lib/geo';

type Metric = 'daily' | 'streak' | 'accuracy';
type Scope = 'global' | 'country' | 'generation';

interface MetricStanding {
  value: number | null;
  scopes: Record<Scope, ScopeStanding>;
}

interface TechniqueRow { technique: Technique; fooled: number; players: number }

interface Data {
  country?: string;
  ageBand?: AgeBand;
  standing: Record<Metric, MetricStanding> | null;
  techniques: { global: TechniqueRow[]; local: TechniqueRow[] };
}

const METRICS: Metric[] = ['daily', 'streak', 'accuracy'];
const PLAY_HREF: Record<Metric, string> = { daily: 'daily', streak: 'streak', accuracy: 'train' };

export function Standing() {
  const { locale, t } = useI18n();
  const hydrated = useHydrated();
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    const hasProfile = Boolean(loadProfile());
    const request = hasProfile ? playerApi<Data>('/api/standing') : fetch('/api/standing').then((r) => r.json());
    request.then(setData).catch(() => setData({ standing: null, techniques: { global: [], local: [] } }));
  }, [hydrated]);

  const scopeLabel = (scope: Scope) => {
    if (scope === 'country' && data?.country) return <>{flag(data.country)} {t.standing.scopes.country}</>;
    if (scope === 'generation' && data?.ageBand) return <>{t.standing.scopes.generation} · {t.ages[data.ageBand]}</>;
    return t.standing.scopes[scope];
  };

  const local = new Map(data?.techniques.local.map((r) => [r.technique, r.fooled]) ?? []);

  return (
    <AppShell>
      <div className="eyebrow"><span>{t.standing.eyebrow}</span></div>
      <h1 className="page-title">{t.standing.title}</h1>
      <p className="page-lead">{t.standing.lead}</p>

      {!data ? (
        <div className="skeleton" style={{ marginTop: 28 }}><span /><span /><span /><span /></div>
      ) : (
        <>
          {METRICS.map((metric) => {
            const m = data.standing?.[metric];
            return (
              <section className="metric" key={metric}>
                <div className="metric-head">
                  <h2>{t.standing.metrics[metric]}</h2>
                  {m?.value !== null && m?.value !== undefined && (
                    <span className="pts">{format(t.standing.value[metric], { v: m.value })}</span>
                  )}
                </div>
                {m && m.value !== null ? (
                  <div className="pct-grid">
                    {(['global', 'country', 'generation'] as Scope[]).map((scope) => (
                      <PercentileTile key={scope} label={scopeLabel(scope)} data={m.scopes[scope]} />
                    ))}
                  </div>
                ) : (
                  <div className="metric-empty">
                    <p>{format(t.standing.notYet[metric], { n: 10 })}</p>
                    <Link className="btn btn-ghost" href={`/${locale}/play/${PLAY_HREF[metric]}`}>
                      {t.standing.play}
                      <Icon name="arrow" size={16} className="arrow" />
                    </Link>
                  </div>
                )}
              </section>
            );
          })}

          <section className="metric">
            <div className="metric-head"><h2>{t.standing.techniquesTitle}</h2></div>
            <p className="block-help">{t.standing.techniquesLead}</p>
            {data.techniques.global.length ? (
              <div className="tech-bars">
                {data.techniques.local.length > 0 && (
                  <div className="tech-legend">
                    <span><i className="g" />{t.standing.world}</span>
                    <span><i className="l" />{t.standing.yourCountry}</span>
                  </div>
                )}
                {data.techniques.global.map((r) => (
                  <div className="tech-bar" key={r.technique}>
                    <div className="tech-bar-head">
                      <span>{t.techniques[r.technique].name}</span>
                      <span className="tnum">{r.fooled}%</span>
                    </div>
                    <div className="bar"><i style={{ width: `${r.fooled}%`, background: 'var(--accent)' }} /></div>
                    {local.has(r.technique) && (
                      <div className="bar thin"><i style={{ width: `${local.get(r.technique)}%`, background: 'var(--blue)' }} /></div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty">{t.standing.empty}</p>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}
