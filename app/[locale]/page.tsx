import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLocale } from '@/lib/domain';
import { getDict } from '@/lib/i18n';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Icon } from '@/components/Icon';
import { WithHubLink } from '@/components/HubLink';
import { HeroStack } from '@/components/landing/HeroStack';
import { LiveStats } from '@/components/landing/LiveStats';

const MODE_ORDER = ['daily', 'train', 'streak'] as const;

function Eyebrow({ no, children, dark }: { no?: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`eyebrow${dark ? ' on-dark' : ''}`}>
      {no && <span className="no">{no}</span>}
      <span>{children}</span>
    </div>
  );
}

export default async function Landing({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale);
  const L = t.landing;
  const ticker = [...L.ticker, ...L.ticker];

  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <div className="eyebrow"><span><WithHubLink text={L.eyebrow} locale={locale} /></span></div>
              <h1>
                <span className="l1">{L.title1}</span>{' '}
                <span className="l2">{L.title2}</span>
              </h1>
              <p className="hero-sub">{L.title3}</p>
              <p className="hero-lead">{L.lead}</p>
              <nav className="hero-pick" aria-labelledby="hero-pick-label">
                <p className="hero-pick-label" id="hero-pick-label">{L.pickLabel}</p>
                {MODE_ORDER.map((m) => (
                  <Link
                    key={m}
                    className={`pick${m === 'daily' ? ' featured' : ''}`}
                    href={`/${locale}/play/${m}`}
                  >
                    <span className="pick-body">
                      <span className="pick-name">{L.modes[m].name}</span>
                      <span className="pick-text">{L.pick[m]}</span>
                    </span>
                    <Icon name="arrow" size={20} className="arrow" />
                  </Link>
                ))}
              </nav>
              <p className="hero-facts">
                <span>{L.facts}</span>
                <a className="link" href="#how">{L.ctaHow}</a>
              </p>
            </div>
            <HeroStack />
          </div>
          <div className="ticker" aria-hidden="true">
            <div className="ticker-track">
              {ticker.map((item, i) => (
                <span key={i}>{item} <i>·</i></span>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="wrap">
            <div className="section-head">
              <Eyebrow no="01">{L.howEyebrow}</Eyebrow>
              <h2>{L.howTitle}</h2>
            </div>
            <div className="steps">
              {L.steps.map((s, i) => (
                <div className="step" key={s.title}>
                  <div className="step-no">{String(i + 1).padStart(2, '0')}</div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <div className="step-visual">
                    {i === 0 && (
                      <div className="mini">
                        <div className="chips">
                          <span className="chip on">{t.ages['25-34']}</span>
                          <span className="chip on">{t.topics.housing}</span>
                          <span className="chip">{t.topics.sports}</span>
                          <span className="chip on">{t.topics.money}</span>
                          <span className="chip">{t.sources.tv}</span>
                          <span className="chip on">{t.sources.instagram}</span>
                        </div>
                      </div>
                    )}
                    {i === 1 && (
                      <div className="mini" style={{ display: 'grid', gap: 10 }}>
                        <div className="news-meta">
                          <span className="news-kicker">{t.topics.housing}</span>
                          <span className="news-time">{L.demoCard.time}</span>
                        </div>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, lineHeight: 1.2, color: 'var(--ink)' }}>
                          {L.demoCard.headline}
                        </div>
                        <div className="verdict-btns">
                          <span className="verdict fake" style={{ minHeight: 40, fontSize: 14 }}>{t.common.fake}</span>
                          <span className="verdict real" style={{ minHeight: 40, fontSize: 14 }}>{t.common.real}</span>
                        </div>
                      </div>
                    )}
                    {i === 2 && (
                      <div className="mini" style={{ display: 'grid', gap: 8 }}>
                        <div className="reveal-label">{t.game.technique}</div>
                        <div className="technique-name" style={{ fontSize: 20 }}>{L.demoCard.tag}</div>
                        <p style={{ fontSize: 14 }}>{L.demoCard.why}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <Link className="guide-teaser" href={`/${locale}/guide`}>
              <span>
                <b>{t.guideTeaser.title}</b>
                {t.guideTeaser.text}
              </span>
              <Icon name="arrow" size={20} className="arrow" />
            </Link>
          </div>
        </section>

        <section className="section" id="modes">
          <div className="wrap">
            <div className="section-head">
              <Eyebrow no="02">{L.modesEyebrow}</Eyebrow>
              <h2>{L.modesTitle}</h2>
              <p>{L.modesLead}</p>
            </div>
            <div className="modes">
              {MODE_ORDER.map((m) => (
                <Link className="mode" key={m} href={`/${locale}/play/${m}`}>
                  <h3>{L.modes[m].name}</h3>
                  <p>{L.modes[m].text}</p>
                  <div className="mode-meta">
                    <b>{m === 'daily' ? '5' : m === 'train' ? '5' : '∞'}</b>
                    {L.modeUnits[m]}
                  </div>
                  <span className="mode-cta">
                    {t.play.start}
                    <Icon name="arrow" size={16} className="arrow" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="why">
          <div className="wrap">
            <div className="section-head">
              <Eyebrow no="03">{L.whyEyebrow}</Eyebrow>
              <h2>{L.whyTitle}</h2>
              <p>{L.whyLead}</p>
            </div>
            <div className="stats">
              {L.stats.map((s) => (
                <div className="stat" key={s.figure}>
                  <div className="stat-figure">{s.figure}</div>
                  <p className="stat-text">{s.text}</p>
                  <p className="stat-cite">{s.cite}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="ai">
          <div className="wrap partner">
            <div>
              <div className="section-head">
                <Eyebrow no="04">{L.aiEyebrow}</Eyebrow>
                <h2>{L.aiTitle}</h2>
                <p>{L.aiLead}</p>
              </div>
              <ul className="partner-points">
                {L.aiPoints.map((pt) => (
                  <li key={pt.title}>
                    <h3>{pt.title}</h3>
                    <p>{pt.text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <a className="partner-card" href="https://compactif.ai" target="_blank" rel="noreferrer">
              <span className="partner-label">{L.aiCardLabel}</span>
              <span className="partner-name">CompactifAI</span>
              <span className="partner-by">{L.aiCardBy}</span>
              <span className="partner-text">{L.aiCardText}</span>
              <span className="partner-cta">
                {L.aiCardLink}
                <Icon name="arrow" size={16} className="arrow" />
              </span>
            </a>
          </div>
        </section>

        <section className="section science-band" id="science">
          <div className="wrap">
            <div className="section-head">
              <Eyebrow no="05" dark>{L.scienceEyebrow}</Eyebrow>
              <h2>{L.scienceTitle}</h2>
              <p>{L.scienceLead}</p>
            </div>
            <p className="claim">{L.scienceClaim}</p>
            <ol className="refs">
              {L.references.map((r) => (
                <li key={r.url}>
                  <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
                  <span className="meta">{r.authors} ({r.year}). <i>{r.venue}</i>.</span>
                  <span className="note">{r.note}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <LiveStats>
          <div className="section-head">
            <Eyebrow>{L.liveEyebrow}</Eyebrow>
            <h2>{L.liveTitle}</h2>
          </div>
        </LiveStats>

        <section className="section" id="rules">
          <div className="wrap">
            <div className="section-head">
              <Eyebrow no="06">{L.rulesEyebrow}</Eyebrow>
              <h2>{L.rulesTitle}</h2>
            </div>
            <div className="rules">
              {L.rules.map((r, i) => (
                <div className="rule-item" key={r.title}>
                  <Icon name={(['shield', 'lock', 'eye', 'link', 'scale'] as const)[i]} size={20} />
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="origin">
          <div className="wrap origin">
            <div className="section-head">
              <Eyebrow no="07">{L.originEyebrow}</Eyebrow>
              <h2>{L.originTitle}</h2>
              <p><WithHubLink text={L.originText} locale={locale} /></p>
              <p style={{ marginTop: 22 }}>
                <a className="link" href="https://aiwareness.vercel.app" target="_blank" rel="noreferrer">
                  {L.originLink}
                </a>
              </p>
            </div>
            <div className="origin-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/valencia-hub-logo.png" alt="Global Shapers Community Valencia" style={{ width: 168, height: 'auto' }} />
              <div className="rule" />
              <div className="label">AIwareness → TAIlored</div>
              <div className="name"><WithHubLink text={t.footer.project} locale={locale} /></div>
              <p style={{ fontSize: 14, color: 'var(--muted)' }}>{L.gsNote}</p>
            </div>
          </div>
        </section>

        <section className="section" id="faq">
          <div className="wrap">
            <div className="section-head">
              <Eyebrow no="08">{L.faqEyebrow}</Eyebrow>
              <h2>{L.faqTitle}</h2>
            </div>
            <div className="faq">
              {L.faq.map((f) => (
                <details key={f.q}>
                  <summary>
                    {f.q}
                    <Icon name="plus" size={20} />
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="final">
          <div className="wrap">
            <h2>{L.finalTitle}</h2>
            <Link className="btn btn-light btn-lg" href={`/${locale}/play`}>
              {L.finalCta}
              <Icon name="arrow" size={18} className="arrow" />
            </Link>
          </div>
        </section>
      </main>
      <Footer locale={locale} t={t} />
    </>
  );
}
