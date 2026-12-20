'use client';

import { useI18n } from '@/lib/client/I18n';
import { setSimpleMode, useSimpleMode } from '@/lib/client/simple';

/** The compact "Aa" switch shown in the header of every page. */
export function SimpleToggle() {
  const { t } = useI18n();
  const on = useSimpleMode();
  return (
    <button
      type="button"
      className="simple-toggle"
      aria-pressed={on}
      aria-label={t.simple.title}
      title={on ? t.simple.disable : t.simple.enable}
      onClick={() => setSimpleMode(!on)}
    >
      <span className="simple-glyph" aria-hidden="true">Aa</span>
    </button>
  );
}

/** A larger card that explains easy mode, for the "You" page. */
export function SimplePanel() {
  const { t } = useI18n();
  const on = useSimpleMode();
  return (
    <section className="panel simple-panel">
      <h3>{t.simple.title}</h3>
      <p>{t.simple.text}</p>
      <div className="row">
        <button
          type="button"
          className={on ? 'btn btn-ghost' : 'btn btn-accent'}
          aria-pressed={on}
          onClick={() => setSimpleMode(!on)}
        >
          {on ? t.simple.disable : t.simple.enable}
        </button>
      </div>
    </section>
  );
}
