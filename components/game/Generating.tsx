'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/client/I18n';

// Shown while the server prepares (and possibly generates) a round.
export function Generating() {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, t.game.generating.length - 1)), 1600);
    return () => clearInterval(id);
  }, [t.game.generating.length]);
  return (
    <div className="generating" role="status" aria-live="polite">
      <div className="skeleton" aria-hidden="true">
        <span style={{ width: '30%' }} />
        <span style={{ width: '92%', height: 22 }} />
        <span style={{ width: '78%', height: 22 }} />
        <span style={{ width: '50%' }} />
      </div>
      <ol className="gen-steps">
        {t.game.generating.map((label, i) => (
          <li key={label} className={i < step ? 'done' : i === step ? 'now' : ''}>
            <span className="gen-dot" />
            {label}
          </li>
        ))}
      </ol>
    </div>
  );
}
