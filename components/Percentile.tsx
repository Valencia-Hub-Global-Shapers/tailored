'use client';

import { format, useI18n } from '@/lib/client/I18n';

export interface ScopeStanding {
  percentile: number | null;
  players: number;
}

// One percentile reading: a big figure plus a 0 to 100 track with a marker,
// like a reading on a ruler. No names, no table.
export function PercentileTile({ label, data, compact = false }: {
  label: React.ReactNode;
  data: ScopeStanding;
  compact?: boolean;
}) {
  const { locale, t } = useI18n();
  const p = data.percentile;
  return (
    <div className={`pct${compact ? ' compact' : ''}`}>
      <div className="pct-label">{label}</div>
      {p === null ? (
        <div className="pct-first">{t.standing.first}</div>
      ) : (
        <>
          <div className="pct-figure tnum">
            {p}
            <span>%</span>
          </div>
          <div className="pct-track" aria-hidden="true">
            <i style={{ width: `${p}%` }} />
            <b style={{ left: `${p}%` }} />
          </div>
          <div className="pct-caption">{format(t.standing.better, { p })}</div>
        </>
      )}
      <div className="pct-players tnum">
        {data.players === 1 ? t.standing.playersOne : format(t.standing.players, { n: data.players.toLocaleString(locale) })}
      </div>
    </div>
  );
}
