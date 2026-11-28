import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { isLocale } from '@/lib/domain';
import { getDict } from '@/lib/i18n';

export async function generateMetadata({ params }: PageProps<'/[locale]/privacy'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).privacy.title } : {};
}

export default async function PrivacyPage({ params }: PageProps<'/[locale]/privacy'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale);
  return (
    <>
      <Header landing />
      <main className="section">
        <div className="wrap prose">
          <div className="eyebrow"><span>TAIlored</span></div>
          <h1 className="page-title">{t.privacy.title}</h1>
          {t.privacy.body.map((p) => <p key={p}>{p}</p>)}
        </div>
      </main>
      <Footer locale={locale} t={t} />
    </>
  );
}
