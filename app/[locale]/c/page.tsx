import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { isLocale } from '@/lib/domain';
import { fmt, getDict } from '@/lib/i18n';

function read(sp: Record<string, string | string[] | undefined>) {
  const n = Math.max(0, Math.min(999, Number(sp.n) || 0));
  return { n };
}

export async function generateMetadata({ params, searchParams }: PageProps<'/[locale]/c'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDict(locale);
  const { n } = read(await searchParams);
  const title = fmt(t.share.challengeTitle, { n });
  const image = `/api/og?l=${locale}&m=streak&s=${n}`;
  return {
    title,
    description: t.share.challengeLead,
    openGraph: { title, description: t.share.challengeLead, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description: t.share.challengeLead, images: [image] },
    robots: { index: false },
  };
}

export default async function ChallengePage({ params, searchParams }: PageProps<'/[locale]/c'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale);
  const { n } = read(await searchParams);
  return (
    <>
      <Header landing />
      <main className="section">
        <div className="wrap" style={{ maxWidth: 640 }}>
          <div className="eyebrow"><span>{t.landing.modes.streak.name}</span></div>
          <div className="challenge">
            <b className="tnum">{n}</b>
            <h1>{fmt(t.share.challengeTitle, { n })}</h1>
            <p style={{ marginTop: 8 }}>{t.share.challengeLead}</p>
          </div>
          <div className="actions">
            <Link className="btn btn-accent btn-lg btn-block" href={`/${locale}/play/streak`}>
              {t.share.challengeCta}
              <Icon name="arrow" size={18} className="arrow" />
            </Link>
            <Link className="btn btn-ghost btn-lg btn-block" href={`/${locale}`}>{t.nav.how}</Link>
          </div>
        </div>
      </main>
      <Footer locale={locale} t={t} />
    </>
  );
}
