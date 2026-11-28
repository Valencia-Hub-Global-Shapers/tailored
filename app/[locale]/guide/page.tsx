import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { NewsCard } from '@/components/NewsCard';
import { TECHNIQUES, isLocale } from '@/lib/domain';
import { getDict } from '@/lib/i18n';
import { getGuide } from '@/lib/i18n/guide';

export async function generateMetadata({ params }: PageProps<'/[locale]/guide'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const g = getGuide(locale);
  return { title: g.eyebrow, description: g.meta, alternates: { canonical: `/${locale}/guide` } };
}

export default async function GuidePage({ params }: PageProps<'/[locale]/guide'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale);
  const g = getGuide(locale);

  return (
    <>
      <Header landing />
      <main>
        <section className="guide-intro">
          <div className="wrap">
            <div className="eyebrow"><span>{g.eyebrow}</span></div>
            <h1>{g.title}</h1>
            <p className="guide-lead">{g.lead}</p>
            <nav className="guide-jump" aria-label={g.jump}>
              {TECHNIQUES.map((tech, i) => (
                <a key={tech} href={`#${tech}`}>
                  <span className="no">{String(i + 1).padStart(2, '0')}</span>
                  {t.techniques[tech].name}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {TECHNIQUES.map((tech, i) => {
          const c = g.techniques[tech];
          return (
            <section className="guide-tech" id={tech} key={tech}>
              <div className="wrap guide-grid">
                <div className="guide-text">
                  <div className="guide-no">{String(i + 1).padStart(2, '0')}</div>
                  <h2>{t.techniques[tech].name}</h2>
                  <p className="guide-short">{t.techniques[tech].short}</p>
                  <h3>{g.labels.what}</h3>
                  <p>{c.what}</p>
                  <h3>{g.labels.why}</h3>
                  <p>{c.why}</p>
                </div>
                <div className="guide-side">
                  <div className="guide-example">
                    <div className="guide-example-label">
                      <span>{g.labels.example}</span>
                      <span>{g.exampleNote}</span>
                    </div>
                    <NewsCard
                      item={{ headline: c.example.headline, topic: 'top', publishedAt: new Date(0).toISOString() }}
                      reveal={{ kind: 'fake', sourceName: null }}
                      timeLabel=""
                      kicker={c.example.kicker}
                    />
                  </div>
                  <div className="guide-signs">
                    <h3>{g.labels.signs}</h3>
                    <ul className="tells">
                      {c.signs.map((s) => <li key={s}>{s}</li>)}
                    </ul>
                  </div>
                  <div className="guide-action">
                    <div className="reveal-label">{g.labels.action}</div>
                    <p>{c.action}</p>
                  </div>
                </div>
              </div>
            </section>
          );
        })}

        <section className="section science-band" id="routine">
          <div className="wrap">
            <div className="section-head">
              <div className="eyebrow on-dark"><span>{g.routine.eyebrow}</span></div>
              <h2>{g.routine.title}</h2>
              <p>{g.routine.lead}</p>
            </div>
            <ol className="routine">
              {g.routine.steps.map((s, i) => (
                <li key={s.title}>
                  <span className="routine-no">{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
            <p className="routine-source">
              <a href={g.routine.sourceUrl} target="_blank" rel="noreferrer">{g.routine.source}</a>
            </p>
          </div>
        </section>

        <section className="section" id="ai">
          <div className="wrap">
            <div className="section-head">
              <div className="eyebrow"><span>{g.ai.eyebrow}</span></div>
              <h2>{g.ai.title}</h2>
              {g.ai.text.map((p) => <p key={p}>{p}</p>)}
            </div>
          </div>
        </section>

        <section className="final">
          <div className="wrap">
            <h2>{g.cta.title}</h2>
            <p className="final-text">{g.cta.text}</p>
            <Link className="btn btn-light btn-lg" href={`/${locale}/play/train`}>
              {g.cta.button}
              <Icon name="arrow" size={18} className="arrow" />
            </Link>
          </div>
        </section>
      </main>
      <Footer locale={locale} t={t} />
    </>
  );
}
