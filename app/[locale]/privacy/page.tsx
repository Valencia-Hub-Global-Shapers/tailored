import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { isLocale } from '@/lib/domain';
import { getDict } from '@/lib/i18n';
import { hubUrl } from '@/lib/site';

export async function generateMetadata({ params }: PageProps<'/[locale]/privacy'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).privacy.title } : {};
}

export default async function PrivacyPage({ params }: PageProps<'/[locale]/privacy'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale);
  const P = t.privacy;
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <>
      <Header landing />
      <main className="section">
        <div className="wrap prose privacy">
          <div className="eyebrow"><span>TAIlored</span></div>
          <h1 className="page-title">{P.title}</h1>
          <p className="privacy-updated">{P.updated}</p>
          <p className="page-lead">{P.intro}</p>
          {P.sections.map((s) => (
            <section key={s.h}>
              <h2>{s.h}</h2>
              {s.p.map((text) => <p key={text}>{text}</p>)}
            </section>
          ))}
          <section>
            <h2>{P.contact}</h2>
            <p>
              {email ? (
                <a className="link" href={`mailto:${email}`}>{email}</a>
              ) : (
                <a className="link" href={hubUrl(locale)} target="_blank" rel="noreferrer">{P.contactFallback}</a>
              )}
            </p>
          </section>
        </div>
      </main>
      <Footer locale={locale} t={t} />
    </>
  );
}
