'use client';

import { useCallback, useEffect, useState } from 'react';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { ColumnChart, DataTable, Heatmap, LineChart, type Point } from '@/components/admin/Charts';
import { ChartCard, Kpi, Login } from '@/components/admin/Panel';
import { format, useI18n } from '@/lib/client/I18n';
import { AGE_BANDS, NO_PROFILE_VALUE, TECHNIQUES, type AgeBand, type Mode, type Technique } from '@/lib/domain';
import { countryName, flag } from '@/lib/geo';
import type { Metrics } from '@/lib/admin';

type Period = '7' | '30' | '90' | '365' | 'all';

export function Dashboard() {
  const { locale, t } = useI18n();
  const A = t.admin;
  const [session, setSession] = useState<{ enabled: boolean; signedIn: boolean } | null>(null);
  const [period, setPeriod] = useState<Period>('30');
  const [country, setCountry] = useState('');
  const [loaded, setLoaded] = useState<{ key: string; data: Metrics } | null>(null);
  const [nonce, setNonce] = useState(0);

  const checkSession = useCallback(() => {
    fetch('/api/admin/session', { cache: 'no-store' }).then((r) => r.json()).then(setSession);
  }, []);

  useEffect(() => { checkSession(); }, [checkSession]);

  const query = new URLSearchParams({
    ...(period !== 'all' ? { days: period } : {}),
    ...(country ? { country } : {}),
  }).toString();

  const key = `${query}#${nonce}`;
  const data = loaded?.data ?? null;
  const loading = loaded?.key !== key;
  const signedIn = Boolean(session?.signedIn);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    fetch(`/api/admin/metrics?${query}${nonce ? '&fresh=1' : ''}`, { cache: 'no-store' })
      .then((r) => {
        if (r.status === 401) {
          setSession((s) => (s ? { ...s, signedIn: false } : s));
          return null;
        }
        return r.json();
      })
      .then((d) => { if (alive && d) setLoaded({ key, data: d }); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [signedIn, query, key, nonce]);

  async function logout() {
    await fetch('/api/admin/session', { method: 'DELETE' });
    setLoaded(null);
    checkSession();
  }

  if (!session) return <><Header tabs={false} /><main className="admin" /></>;
  if (!session.signedIn) {
    return <><Header tabs={false} /><main className="admin"><Login enabled={session.enabled} onDone={checkSession} /></main></>;
  }

  const n = (v: number | null | undefined) => (v === null || v === undefined ? '·' : v.toLocaleString(locale));
  const p = (v: number | null | undefined) => (v === null || v === undefined ? '·' : `${v.toLocaleString(locale)}%`);
  const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const series = (key: 'players' | 'new_players' | 'answers'): Point[] =>
    (data?.daily ?? []).map((d) => ({ label: shortDay(d.day), value: d[key] }));
  const dayTable = (key: 'players' | 'new_players' | 'answers', label: string) => (
    <DataTable
      columns={[{ key: 'day', label: '' }, { key: 'v', label, align: 'right' }]}
      rows={(data?.daily ?? []).map((d) => ({ day: d.day, v: n(d[key]) }))}
    />
  );
  const curve = data?.learning.curve ?? [];
  const roundLabel = (r: number) => (r >= 10 ? '10+' : String(r));
  const techCell = (tech: string, age: string) => {
    const c = data?.techniques.find((x) => x.technique === tech && x.age_band === age);
    return c && c.fooled !== null ? { v: c.fooled, n: c.answers } : null;
  };
  const usage = (data?.ai.usage ?? []).map((u) => ({ label: shortDay(u.day), value: u.calls }));
  const fakes = (data?.content ?? []).map((c) => ({ label: shortDay(c.day), value: c.fakes }));
  const empty = data && data.overview.answers === 0;

  return (
    <>
      <Header tabs={false} />
      <main className="admin">
        <div className="admin-head">
          <div>
            <div className="eyebrow"><span>TAIlored</span></div>
            <h1 className="page-title">{A.title}</h1>
            <p className="page-lead">{A.lead}</p>
          </div>
          <button className="btn btn-ghost" onClick={() => void logout()}>{A.logout}</button>
        </div>

        <div className="filters">
          <div className="segmented" role="group">
            {(['7', '30', '90', '365', 'all'] as Period[]).map((k) => (
              <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>
                {A.period[k as keyof typeof A.period]}
              </button>
            ))}
          </div>
          <select className="select" value={country} onChange={(e) => setCountry(e.target.value)} aria-label={A.table.country}>
            <option value="">{A.allCountries}</option>
            {(data?.countryList ?? []).map((c) => (
              <option key={c} value={c}>{flag(c)} {countryName(c, locale)}</option>
            ))}
          </select>
          <button className="btn btn-ghost" onClick={() => setNonce((x) => x + 1)} disabled={loading}>{A.refresh}</button>
          {data && (
            <span className="updated">
              {format(A.updated, { time: new Date(data.generatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
            </span>
          )}
        </div>

        {!data ? (
          <div className="skeleton" style={{ marginTop: 24 }}><span /><span /><span /></div>
        ) : empty ? (
          <p className="empty">{A.empty}</p>
        ) : (
          <>
            <section className="admin-section">
              <h2>{A.sections.reach}</h2>
              <div className="kpis">
                <Kpi label={A.kpi.players} value={n(data.overview.players)} />
                <Kpi label={A.kpi.answers} value={n(data.overview.answers)} />
                <Kpi label={A.kpi.rounds} value={n(data.overview.rounds)} />
                <Kpi label={A.kpi.countries} value={n(data.overview.countries)} />
                <Kpi label={A.kpi.accuracy} value={p(data.overview.accuracy)} />
                <Kpi label={A.kpi.fakeDetection} value={p(data.overview.fakeDetection)} />
                <Kpi label={A.kpi.realTrust} value={p(data.overview.realTrust)} />
                <Kpi label={A.kpi.overconfident} value={p(data.overview.overconfident)} />
                <Kpi label={A.kpi.roundsPerPlayer} value={n(data.engagement.roundsPerPlayer)} />
                <Kpi label={A.kpi.returning} value={p(data.engagement.returning)} />
                <Kpi label={A.kpi.weeklyHabit} value={p(data.engagement.weeklyHabit)} />
                <Kpi label={A.kpi.medianSeconds} value={data.overview.medianSeconds === null ? '·' : `${data.overview.medianSeconds.toLocaleString(locale)} s`} />
              </div>
            </section>

            <section className="admin-section">
              <h2>{A.sections.activity}</h2>
              <div className="chart-grid">
                <ChartCard title={A.charts.playersPerDay} table={dayTable('players', A.table.players)}>
                  <ColumnChart data={series('players')} format={(v) => n(Math.round(v))} />
                </ChartCard>
                <ChartCard title={A.charts.newPlayers} table={dayTable('new_players', A.table.players)}>
                  <ColumnChart data={series('new_players')} format={(v) => n(Math.round(v))} />
                </ChartCard>
                <ChartCard title={A.charts.answersPerDay} table={dayTable('answers', A.table.answers)}>
                  <ColumnChart data={series('answers')} format={(v) => n(Math.round(v))} />
                </ChartCard>
              </div>
            </section>

            <section className="admin-section">
              <h2>{A.sections.learning}</h2>
              <p className="block-help">{A.sections.learningLead}</p>
              <p className="headline-stat">
                {format(A.sections.firstVsLater, {
                  a: data.learning.firstRound === null ? '·' : data.learning.firstRound.toLocaleString(locale),
                  b: data.learning.fifthPlus === null ? '·' : data.learning.fifthPlus.toLocaleString(locale),
                })}
              </p>
              <div className="chart-grid two">
                <ChartCard
                  title={A.charts.accuracyByRound}
                  table={<DataTable
                    columns={[{ key: 'r', label: A.charts.round }, { key: 'v', label: A.table.accuracy, align: 'right' }, { key: 'n', label: A.table.players, align: 'right' }]}
                    rows={curve.map((c) => ({ r: roundLabel(c.round), v: p(c.accuracy), n: n(c.players) }))}
                  />}
                >
                  <LineChart data={curve.map((c) => ({ label: roundLabel(c.round), value: c.accuracy }))} />
                </ChartCard>
                <ChartCard
                  title={A.charts.overconfidentByRound}
                  table={<DataTable
                    columns={[{ key: 'r', label: A.charts.round }, { key: 'v', label: A.table.overconfident, align: 'right' }]}
                    rows={curve.map((c) => ({ r: roundLabel(c.round), v: p(c.overconfident) }))}
                  />}
                >
                  <LineChart
                    data={curve.map((c) => ({ label: roundLabel(c.round), value: c.overconfident }))}
                    max={Math.max(20, Math.ceil(Math.max(...curve.map((c) => c.overconfident ?? 0)) / 10) * 10)}
                  />
                </ChartCard>
              </div>
            </section>

            <section className="admin-section">
              <h2>{A.sections.techniques}</h2>
              <p className="block-help">{A.sections.techniquesLead}</p>
              <Heatmap
                rows={[...TECHNIQUES]}
                cols={[...AGE_BANDS]}
                value={techCell}
                rowLabel={(r) => t.techniques[r as Technique].name}
                colLabel={(c) => t.ages[c as AgeBand]}
              />
            </section>

            <section className="admin-section">
              <div className="chart-grid two">
                <div>
                  <h2>{A.sections.countries}</h2>
                  <DataTable
                    columns={[
                      { key: 'c', label: A.table.country },
                      { key: 'p', label: A.table.players, align: 'right' },
                      { key: 'a', label: A.table.accuracy, align: 'right' },
                      { key: 'f', label: A.table.fooled, align: 'right' },
                    ]}
                    rows={data.countries.map((c) => ({
                      c: <>{flag(c.country)} {countryName(c.country, locale)}</>,
                      p: n(c.players), a: p(c.accuracy), f: p(c.fooled),
                    }))}
                  />
                </div>
                <div>
                  <h2>{A.sections.ages}</h2>
                  <DataTable
                    columns={[
                      { key: 'g', label: A.table.ageBand },
                      { key: 'p', label: A.table.players, align: 'right' },
                      { key: 'a', label: A.table.accuracy, align: 'right' },
                      { key: 'o', label: A.table.overconfident, align: 'right' },
                    ]}
                    rows={AGE_BANDS.map((g) => data.ages.find((x) => x.age_band === g))
                      .filter((x): x is NonNullable<typeof x> => Boolean(x))
                      .map((x) => ({
                        g: t.ages[x.age_band as AgeBand], p: n(x.players), a: p(x.accuracy), o: p(x.overconfident),
                      }))}
                  />
                  <h2 style={{ marginTop: 28 }}>{A.sections.modes}</h2>
                  <DataTable
                    columns={[
                      { key: 'm', label: A.table.mode },
                      { key: 'r', label: A.table.rounds, align: 'right' },
                      { key: 'p', label: A.table.players, align: 'right' },
                      { key: 'c', label: A.table.avgCorrect, align: 'right' },
                    ]}
                    rows={data.modes.map((m) => ({
                      m: t.landing.modes[m.mode as Mode].name, r: n(m.rounds), p: n(m.players), c: n(m.avg_correct),
                    }))}
                  />
                </div>
              </div>
            </section>

            <section className="admin-section">
              <h2>{A.sections.profile}</h2>
              <p className="block-help">{A.sections.profileLead}</p>
              <div className="chart-grid two">
                <div>
                  <h3>{A.sections.sources}</h3>
                  <DataTable
                    columns={[
                      { key: 'v', label: A.table.source },
                      { key: 'p', label: A.table.players, align: 'right' },
                      { key: 'a', label: A.table.accuracy, align: 'right' },
                      { key: 'f', label: A.table.fooled, align: 'right' },
                    ]}
                    rows={data.sources.map((r) => ({
                      v: r.value === NO_PROFILE_VALUE ? A.table.none : t.sources[r.value as keyof typeof t.sources] ?? r.value,
                      p: n(r.players), a: p(r.accuracy), f: p(r.fooled),
                    }))}
                  />
                </div>
                <div>
                  <h3>{A.sections.interests}</h3>
                  <DataTable
                    columns={[
                      { key: 'v', label: A.table.topic },
                      { key: 'p', label: A.table.players, align: 'right' },
                      { key: 'a', label: A.table.accuracy, align: 'right' },
                      { key: 'f', label: A.table.fooled, align: 'right' },
                    ]}
                    rows={data.interests.map((r) => ({
                      v: r.value === NO_PROFILE_VALUE ? A.table.none : t.topics[r.value as keyof typeof t.topics] ?? r.value,
                      p: n(r.players), a: p(r.accuracy), f: p(r.fooled),
                    }))}
                  />
                </div>
              </div>
            </section>

            <section className="admin-section">
              <h2>{A.sections.content}</h2>
              <p className="block-help">{A.sections.contentLead}</p>
              <div className="chart-grid two">
                <ChartCard
                  title={A.charts.callsPerDay}
                  table={<DataTable columns={[{ key: 'd', label: '' }, { key: 'v', label: A.charts.callsPerDay, align: 'right' }]} rows={(data.ai.usage).map((u) => ({ d: u.day, v: n(u.calls) }))} />}
                >
                  <ColumnChart data={usage} reference={data.ai.budget} referenceLabel={`${A.charts.budget} · ${data.ai.budget}`} format={(v) => n(Math.round(v))} />
                </ChartCard>
                <ChartCard
                  title={A.charts.fakesPerDay}
                  table={<DataTable columns={[{ key: 'd', label: '' }, { key: 'v', label: A.charts.fakesPerDay, align: 'right' }]} rows={data.content.map((c) => ({ d: c.day, v: n(c.fakes) }))} />}
                >
                  <ColumnChart data={fakes} format={(v) => n(Math.round(v))} />
                </ChartCard>
              </div>
            </section>
          </>
        )}

        {data && (
          <section className="admin-section">
            <h2>{A.sections.problems}</h2>
            <p className="block-help">{A.sections.problemsLead}</p>
            {data.ai.problems.length ? (
              <DataTable
                columns={[{ key: 'at', label: '' }, { key: 'segment', label: '' }, { key: 'what', label: '' }]}
                rows={data.ai.problems.map((r) => ({
                  at: r.at, segment: r.segment, what: <><b>{r.stage}</b><br />{r.detail}</>,
                }))}
              />
            ) : (
              <p className="block-help">{A.sections.noProblems}</p>
            )}
            {data.ai.retries.length > 0 && (
              <>
                <h3>{A.sections.retries}</h3>
                <p className="block-help">{A.sections.retriesLead}</p>
                <DataTable
                  columns={[{ key: 'key', label: '' }, { key: 'what', label: '' }]}
                  rows={data.ai.retries.map((r) => ({
                    key: r.key,
                    what: <><b>{r.topics}</b><br />{format(A.sections.retryLine, { n: String(r.attempts), at: r.next_at })}</>,
                  }))}
                />
              </>
            )}
          </section>
        )}

        <section className="admin-section export">
          <h2>{A.export.title}</h2>
          <p className="block-help">{A.export.help}</p>
          <div className="export-row">
            <a className="btn" href={`/api/admin/export?type=summary&${query}`}>
              <Icon name="download" size={16} />{A.export.summary}
            </a>
            <a className="btn" href={`/api/admin/export?type=profiles&${query}`}>
              <Icon name="download" size={16} />{A.export.profiles}
            </a>
            <a className="btn btn-ghost" href={`/api/admin/export?type=answers&${query}`}>
              <Icon name="download" size={16} />{A.export.answers}
            </a>
          </div>
        </section>
      </main>
    </>
  );
}
