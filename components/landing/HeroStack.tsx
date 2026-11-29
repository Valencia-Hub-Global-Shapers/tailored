'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/client/I18n';
import type { Locale } from '@/lib/domain';

interface Sample {
  kicker: string;
  headline: string;
  time: string;
  kind: 'real' | 'fake';
  tag: string;
  why: string;
}

const HERO_SAMPLES: Record<Locale, Sample[]> = {
  en: [
    {
      kicker: 'Housing', time: '3 h ago', kind: 'fake', tag: 'Invented numbers',
      headline: 'Landlords to gain right to raise rent by 23% mid-contract under new rules',
      why: 'Built for renters aged 25 to 34 who follow housing news.',
    },
    {
      kicker: 'Health', time: '5 h ago', kind: 'fake', tag: 'Borrowed authority',
      headline: 'Doctors quietly advised to stop recommending winter booster for over-50s, memo shows',
      why: 'Built for people over 50 who read health news on WhatsApp.',
    },
    {
      kicker: 'Money', time: '1 h ago', kind: 'fake', tag: 'False urgency',
      headline: 'Banks given until Friday to freeze savings accounts above 50,000 under emergency plan',
      why: 'Built for savers who get their news from Facebook.',
    },
  ],
  es: [
    {
      kicker: 'Vivienda', time: 'hace 3 h', kind: 'fake', tag: 'Cifras inventadas',
      headline: 'Los caseros podrán subir un 23% el alquiler a mitad de contrato con la nueva ley',
      why: 'Hecho para inquilinos de 25 a 34 años que siguen la actualidad de vivienda.',
    },
    {
      kicker: 'Salud', time: 'hace 5 h', kind: 'fake', tag: 'Autoridad prestada',
      headline: 'Sanidad pide dejar de recomendar el refuerzo de invierno a mayores de 50, según un documento interno',
      why: 'Hecho para mayores de 50 que se informan por WhatsApp.',
    },
    {
      kicker: 'Dinero', time: 'hace 1 h', kind: 'fake', tag: 'Falsa urgencia',
      headline: 'Los bancos tendrán hasta el viernes para congelar las cuentas de ahorro de más de 50.000 euros',
      why: 'Hecho para ahorradores que se informan por Facebook.',
    },
  ],
};

export function HeroStack() {
  const { locale, t } = useI18n();
  const reduce = useReducedMotion();
  const samples = HERO_SAMPLES[locale];
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (reduce) return;
    const reveal = setTimeout(() => setRevealed(true), 2200);
    const next = setTimeout(() => {
      setRevealed(false);
      setIndex((i) => (i + 1) % samples.length);
    }, 5600);
    return () => {
      clearTimeout(reveal);
      clearTimeout(next);
    };
  }, [index, reduce, samples.length]);

  const s = samples[index];
  const shown = revealed || Boolean(reduce);
  return (
    <div className="stack" aria-hidden="true">
      <div className="stack-card behind-2"><div className="news" style={{ height: 300 }} /></div>
      <div className="stack-card behind-1"><div className="news" style={{ height: 300 }} /></div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={index}
          className="stack-card"
          initial={{ opacity: 0, y: 24, rotate: 0 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          exit={{ opacity: 0, x: -260, rotate: -14, transition: { duration: 0.45 } }}
          transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <article className="news" style={{ minHeight: 300 }}>
            {shown && <div className="watermark" />}
            <div className="news-meta">
              <span className="news-kicker">{s.kicker}</span>
              {shown ? (
                <motion.span
                  className="stamp fake"
                  initial={{ scale: 1.8, opacity: 0, rotate: -18 }}
                  animate={{ scale: 1, opacity: 1, rotate: -6 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                >
                  {t.game.stamp}
                </motion.span>
              ) : (
                <span className="news-time">{s.time}</span>
              )}
            </div>
            <h2 className="news-headline" style={{ fontSize: 'clamp(1.45rem, 5vw, 1.85rem)' }}>
              {s.headline}
            </h2>
            <div className="news-source">
              {shown ? (
                <span>
                  <b style={{ color: 'var(--accent-ink)' }}>{s.tag}.</b> {s.why}
                </span>
              ) : (
                <>
                  <span className="redact" />
                  <span>{t.game.sourceHidden}</span>
                </>
              )}
            </div>
          </article>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
