'use client';

import { timeAgo, useI18n } from '@/lib/client/I18n';
import type { Topic } from '@/lib/domain';

export interface CardData {
  headline: string;
  topic: string;
  publishedAt: string;
}

export interface CardReveal {
  kind: 'real' | 'fake';
  sourceName: string | null;
}

export function NewsCard({ item, reveal, timeLabel, kicker }: {
  item: CardData;
  reveal?: CardReveal | null;
  timeLabel?: string;
  kicker?: string;
}) {
  const { t } = useI18n();
  const topic = (item.topic in t.topics ? item.topic : 'top') as Topic | 'top';
  return (
    <article className="news" aria-live="polite">
      {reveal?.kind === 'fake' && <div className="watermark" aria-hidden="true" />}
      <div className="news-meta">
        <span className="news-kicker">{kicker ?? t.topics[topic]}</span>
        {reveal ? (
          <span className={`stamp ${reveal.kind}`}>
            {reveal.kind === 'fake' ? t.game.stamp : t.common.real}
          </span>
        ) : (
          <span className="news-time">{timeLabel ?? timeAgo(item.publishedAt, t)}</span>
        )}
      </div>
      <h2 className="news-headline">{item.headline}</h2>
      <div className="news-source">
        {reveal ? (
          reveal.kind === 'real' ? (
            <span>{t.game.source} <span className="outlet">{reveal.sourceName ?? ''}</span></span>
          ) : (
            <span>{t.game.stampNote}</span>
          )
        ) : (
          <>
            <span className="redact" aria-hidden="true" />
            <span>{t.game.sourceHidden}</span>
          </>
        )}
      </div>
    </article>
  );
}
