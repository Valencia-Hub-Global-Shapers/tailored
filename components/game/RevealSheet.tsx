'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Icon } from '@/components/Icon';
import { useI18n } from '@/lib/client/I18n';
import type { Reveal } from './types';

// The bottom sheet that explains each answer: technique, why it was aimed
// at the player and what gave it away, or the real outlet and a link.
export function RevealSheet({ reveal, last, onNext }: {
  reveal: Reveal | null;
  last: boolean;
  onNext: () => void;
}) {
  const { t } = useI18n();
  const title = reveal
    ? reveal.correct
      ? (reveal.kind === 'fake' ? t.game.correctFake : t.game.correctReal)
      : (reveal.kind === 'fake' ? t.game.wrongFake : t.game.wrongReal)
    : '';

  return (
    <AnimatePresence>
      {reveal && (
        <>
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onNext}
          />
          <motion.section
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
          >
            <div className="sheet-inner">
              <div className="sheet-grip" />
              <div className="verdict-line">
                <h2 className={reveal.correct ? 'ok' : 'ko'}>{title}</h2>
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
                <button className="btn btn-lg btn-block" onClick={onNext} autoFocus>
                  {last ? t.common.continue : t.common.next}
                  <Icon name="arrow" size={18} className="arrow" />
                </button>
              </div>
            </div>
          </motion.section>
        </>
      )}
    </AnimatePresence>
  );
}
