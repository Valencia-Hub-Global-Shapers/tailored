'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useHydrated } from '@/lib/client/useProfile';
import { COMPACT_MAX } from '@/components/LanguageSwitch';
import { localeConfig } from '@/lib/locales';
import { Icon } from '@/components/Icon';
import { SimpleToggle } from '@/components/SimpleToggle';
import { Wordmark } from '@/components/Wordmark';
import { format, useI18n } from '@/lib/client/I18n';
import {
  ApiError, loadProfile, newId, saveProfile, syncProfile, type LocalProfile,
} from '@/lib/client/store';
import {
  AGE_BANDS, LOCALES, NEWS_SOURCES, TOPICS, type AgeBand, type Locale,
} from '@/lib/domain';
import { COUNTRY_CODES, countryName, flag, regionsOf } from '@/lib/geo';

const STEPS = ['age', 'place', 'interests', 'sources'] as const;
type Step = (typeof STEPS)[number];

function guessCountry(): string | null {
  const tag = typeof navigator !== 'undefined' ? navigator.language : '';
  const region = tag.split('-')[1]?.toUpperCase();
  return region && COUNTRY_CODES.includes(region) ? region : null;
}

export function Onboarding() {
  const hydrated = useHydrated();
  if (!hydrated) return <div className="onb" />;
  return <OnboardingForm initial={loadProfile()} />;
}

function OnboardingForm({ initial }: { initial: LocalProfile | null }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');

  const [step, setStep] = useState<Step>('age');
  const [ageBand, setAgeBand] = useState<AgeBand | null>(initial?.ageBand ?? null);
  const [country, setCountry] = useState<string>(initial?.country ?? guessCountry() ?? '');
  const [region, setRegion] = useState<string>(initial?.region ?? '');
  const [playLocale, setPlayLocale] = useState<Locale>(locale);
  const [interests, setInterests] = useState<string[]>(initial?.interests ?? []);
  const [sources, setSources] = useState<string[]>(initial?.sources ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initial) return;
    fetch('/api/geo').then((r) => r.json()).then((g: { country: string | null; region: string | null }) => {
      if (g.country) {
        setCountry(g.country);
        setRegion(g.region ?? '');
      }
    }).catch(() => undefined);
  }, [initial]);

  const countries = useMemo(() => COUNTRY_CODES
    .map((c) => ({ code: c, name: countryName(c, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale)), [locale]);
  const regions = country ? regionsOf(country) : null;

  const index = STEPS.indexOf(step);
  const canNext = step === 'age' ? Boolean(ageBand)
    : step === 'place' ? Boolean(country)
      : step === 'interests' ? interests.length >= 3
        : true;

  const toggle = (list: string[], set: (v: string[]) => void, value: string) => {
    set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  async function finish() {
    setBusy(true);
    setError(null);
    const profile: LocalProfile = {
      id: initial?.id ?? newId(),
      locale: playLocale,
      country,
      region: region || null,
      ageBand: ageBand!,
      interests,
      sources,
    };
    saveProfile(profile);
    try {
      await syncProfile(profile);
      const localePattern = LOCALES.join('|');
      const target = next && new RegExp(`^/(${localePattern})/[a-z/]*$`).test(next) ? next : `/${playLocale}/play`;
      router.push(target.replace(new RegExp(`^/(${localePattern})`), `/${playLocale}`));
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'rate_limited' ? t.common.tooMany : t.common.error);
      setBusy(false);
    }
  }

  function goNext() {
    if (step === 'sources') {
      void finish();
      return;
    }
    setStep(STEPS[index + 1]);
    window.scrollTo({ top: 0 });
  }

  const titles: Record<Step, { title: string; help: string }> = {
    age: t.onboarding.age,
    place: t.onboarding.place,
    interests: t.onboarding.interests,
    sources: t.onboarding.sources,
  };

  return (
    <div className="onb">
      <div className="onb-top">
        <Wordmark href={`/${locale}`} />
        <div className="header-actions">
          <SimpleToggle />
          {index > 0 && (
            <button className="icon-btn" onClick={() => setStep(STEPS[index - 1])} aria-label={t.common.back}>
              <Icon name="arrow" size={18} className="flip" />
              <span className="simple-only">{t.common.back}</span>
            </button>
          )}
        </div>
      </div>
      <div className="progress-bars" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={i <= index ? 'on' : ''} />)}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className="onb-body"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <div className="onb-step-label">
            {format(t.onboarding.stepOf, { n: index + 1, total: STEPS.length })}
          </div>
          <h1>{titles[step].title}</h1>
          <p className="onb-help">{titles[step].help}</p>

          {step === 'age' && (
            <div className="options two">
              {AGE_BANDS.map((a) => (
                <button
                  key={a} className="option" aria-pressed={ageBand === a}
                  onClick={() => { setAgeBand(a); }}
                >
                  <span>
                    {t.ages[a]}
                    <br />
                    <small>{t.generations[a]}</small>
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 'place' && (
            <>
              <div className="field">
                <label htmlFor="country">{t.onboarding.place.country}</label>
                <select
                  id="country" className="select" value={country}
                  onChange={(e) => { setCountry(e.target.value); setRegion(''); }}
                >
                  <option value="" disabled>·</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{flag(c.code)} {c.name}</option>
                  ))}
                </select>
              </div>
              {regions && (
                <div className="field">
                  <label htmlFor="region">{t.onboarding.place.region}</label>
                  <select id="region" className="select" value={region} onChange={(e) => setRegion(e.target.value)}>
                    <option value="">{t.onboarding.place.noRegion}</option>
                    {Object.entries(regions).map(([code, name]) => (
                      <option key={code} value={code}>{name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="field">
                <label>{t.onboarding.place.language}</label>
                {LOCALES.length > COMPACT_MAX ? (
                  <select className="select" value={playLocale} onChange={(e) => setPlayLocale(e.target.value as Locale)}>
                    {LOCALES.map((l) => <option key={l} value={l}>{localeConfig(l).label}</option>)}
                  </select>
                ) : (
                  <div className="segmented" role="group">
                    {LOCALES.map((l) => (
                      <button key={l} aria-pressed={playLocale === l} onClick={() => setPlayLocale(l)}>
                        {localeConfig(l).label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {step === 'interests' && (
            <div className="options two">
              {TOPICS.map((topic) => (
                <button
                  key={topic} className="option" aria-pressed={interests.includes(topic)}
                  onClick={() => toggle(interests, setInterests, topic)}
                >
                  <span>{t.topics[topic]}</span>
                  <Icon name="check" size={18} className="tick" />
                </button>
              ))}
            </div>
          )}

          {step === 'sources' && (
            <div className="options two">
              {NEWS_SOURCES.map((s) => (
                <button
                  key={s} className="option" aria-pressed={sources.includes(s)}
                  onClick={() => toggle(sources, setSources, s)}
                >
                  <span>{t.sources[s]}</span>
                  <Icon name="check" size={18} className="tick" />
                </button>
              ))}
            </div>
          )}

          {error && <p className="err-note">{error}</p>}
        </motion.div>
      </AnimatePresence>

      <div className="onb-foot">
        <button className="btn btn-lg btn-block" disabled={!canNext || busy} onClick={goNext}>
          {busy ? t.common.loading : step === 'sources' ? t.nav.play : t.common.continue}
          <Icon name="arrow" size={18} className="arrow" />
        </button>
      </div>
    </div>
  );
}
