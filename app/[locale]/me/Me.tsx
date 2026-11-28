'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { format, useI18n } from '@/lib/client/I18n';
import {
  api, clearProfile, loadGeminiKey, loadProfile, saveGeminiKey, type LocalProfile,
} from '@/lib/client/store';
import { playerApi, useHydrated } from '@/lib/client/useProfile';
import { BADGE_THRESHOLD, TECHNIQUES, type Technique } from '@/lib/domain';
import { countryName, flag, regionName } from '@/lib/geo';

interface MeData {
  participant: { daily_streak: number; best_streak: number };
  stats: {
    answers: number;
    accuracy: number;
    caught: Partial<Record<Technique, number>>;
    fooled: Partial<Record<Technique, number>>;
  };
}

export function Me() {
  const hydrated = useHydrated();
  if (!hydrated) return <AppShell><div style={{ minHeight: '60dvh' }} /></AppShell>;
  return <MeInner />;
}

function MeInner() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [profile] = useState<LocalProfile | null>(loadProfile);
  const [data, setData] = useState<MeData | null>(null);
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(() => Boolean(loadGeminiKey()));
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!profile) return;
    playerApi<MeData>('/api/me').then(setData).catch(() => undefined);
  }, [profile]);

  function saveKey() {
    const trimmed = key.trim();
    if (!trimmed) return;
    saveGeminiKey(trimmed);
    setKey('');
    setHasKey(true);
  }

  async function deleteAll() {
    try {
      await api('/api/profile', { method: 'DELETE' });
    } finally {
      clearProfile();
      router.push(`/${locale}`);
    }
  }

  if (!profile) {
    return (
      <AppShell>
        <div className="eyebrow"><span>{t.me.eyebrow}</span></div>
        <h1 className="page-title">{t.me.noProfile}</h1>
        <Link className="btn btn-accent btn-lg" style={{ marginTop: 24 }} href={`/${locale}/start`}>
          {t.landing.finalCta}<Icon name="arrow" size={18} className="arrow" />
        </Link>
      </AppShell>
    );
  }

  const stats = data?.stats;
  const weak = stats
    ? (Object.entries(stats.fooled) as [Technique, number][]).sort((a, b) => b[1] - a[1])[0]
    : undefined;

  return (
    <AppShell>
      <div className="eyebrow"><span>{t.me.eyebrow}</span></div>
      <h1 className="page-title">{t.me.title}</h1>

      <div className="kv">
        <div><b>{stats?.answers ?? '·'}</b><span>{t.me.stats.played}</span></div>
        <div><b>{stats ? `${stats.accuracy}%` : '·'}</b><span>{t.me.stats.accuracy}</span></div>
        <div><b>{data?.participant.daily_streak ?? '·'}</b><span>{t.me.stats.daily}</span></div>
        <div><b>{data?.participant.best_streak ?? '·'}</b><span>{t.me.stats.best}</span></div>
      </div>

      {weak && weak[1] > 0 && (
        <div className="block">
          <h3>{t.me.weakSpot}</h3>
          <div className="tech-list">
            <div className="tech-pill">
              <b>{t.techniques[weak[0]].name}</b>
              <span>{t.techniques[weak[0]].short}</span>
            </div>
          </div>
        </div>
      )}

      <div className="block">
        <h3>{t.me.badges}</h3>
        <p className="block-help">{format(t.me.badgesHelp, { n: BADGE_THRESHOLD })}</p>
        <div className="badges">
          {TECHNIQUES.map((tech) => {
            const caught = stats?.caught[tech] ?? 0;
            const won = caught >= BADGE_THRESHOLD;
            return (
              <div key={tech} className={`badge ${won ? 'won' : 'locked'}`}>
                <span className="t">{t.techniques[tech].name}</span>
                <div className="pbar"><i style={{ width: `${Math.min(100, (caught / BADGE_THRESHOLD) * 100)}%` }} /></div>
                <span className="p">{Math.min(caught, BADGE_THRESHOLD)}/{BADGE_THRESHOLD}</span>
              </div>
            );
          })}
        </div>
      </div>

      <section className="panel">
        <h3>{t.me.profile}</h3>
        <div className="chips" style={{ marginTop: 12 }}>
          <span className="chip on">{t.ages[profile.ageBand]}</span>
          <span className="chip on">
            {flag(profile.country)} {profile.region ? regionName(profile.country, profile.region) : countryName(profile.country, locale)}
          </span>
          {profile.interests.map((i) => (
            <span className="chip" key={i}>{t.topics[i as keyof typeof t.topics]}</span>
          ))}
          {profile.sources.map((s) => (
            <span className="chip" key={s}>{t.sources[s as keyof typeof t.sources]}</span>
          ))}
        </div>
        <div className="row">
          <Link className="btn btn-ghost" href={`/${locale}/start`}>{t.common.edit}</Link>
        </div>
      </section>

      <section className="panel">
        <h3>{t.me.byok.title}</h3>
        <p>{t.me.byok.text}</p>
        {hasKey ? (
          <>
            <p className="ok-note"><Icon name="check" size={14} /> {t.me.byok.saved}</p>
            <div className="row">
              <button className="btn btn-ghost" onClick={() => { saveGeminiKey(null); setHasKey(false); }}>
                {t.me.byok.remove}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="row">
              <input
                className="input" type="password" autoComplete="off" spellCheck={false}
                placeholder={t.me.byok.placeholder} value={key} onChange={(e) => setKey(e.target.value)}
                aria-label={t.me.byok.placeholder}
              />
              <button className="btn" onClick={saveKey}>{t.common.save}</button>
            </div>
            <p style={{ marginTop: 10, fontSize: 14 }}>
              <a className="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">{t.me.byok.get}</a>
            </p>
          </>
        )}
      </section>

      <section className="panel danger">
        <h3>{t.me.delete.title}</h3>
        <p>{t.me.delete.text}</p>
        <div className="row">
          {confirmDelete ? (
            <button className="btn btn-accent" onClick={() => void deleteAll()}>{t.me.delete.confirm}</button>
          ) : (
            <button className="btn btn-ghost" onClick={() => setConfirmDelete(true)}>{t.me.delete.title}</button>
          )}
        </div>
      </section>
    </AppShell>
  );
}
