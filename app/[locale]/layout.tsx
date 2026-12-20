import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { Analytics } from '@vercel/analytics/next';
import { LOCALES, isLocale } from '@/lib/domain';
import { localeConfig } from '@/lib/locales';
import { getDict } from '@/lib/i18n';
import { I18nProvider } from '@/lib/client/I18n';
import { siteUrl } from '@/lib/site';
import { SIMPLE_BOOT_SCRIPT } from '@/lib/simple';
import '../globals.css';

const newsreader = localFont({
  variable: '--font-newsreader',
  display: 'swap',
  src: [
    { path: '../fonts/newsreader-latin-opsz-normal.woff2', style: 'normal', weight: '200 800' },
    { path: '../fonts/newsreader-latin-ext-opsz-normal.woff2', style: 'normal', weight: '200 800' },
    { path: '../fonts/newsreader-latin-opsz-italic.woff2', style: 'italic', weight: '200 800' },
    { path: '../fonts/newsreader-latin-ext-opsz-italic.woff2', style: 'italic', weight: '200 800' },
  ],
  fallback: ['Georgia', 'Times New Roman', 'serif'],
});

const workSans = localFont({
  variable: '--font-work-sans',
  display: 'swap',
  src: [
    { path: '../fonts/work-sans-latin-wght-normal.woff2', style: 'normal', weight: '100 900' },
    { path: '../fonts/work-sans-latin-ext-wght-normal.woff2', style: 'normal', weight: '100 900' },
  ],
  fallback: ['Segoe UI', 'system-ui', 'sans-serif'],
});

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDict(locale);
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t.meta.title, template: '%s · TAIlored' },
    description: t.meta.description,
    applicationName: 'TAIlored',
    alternates: {
      canonical: `/${locale}`,
      languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])),
    },
    openGraph: {
      type: 'website',
      siteName: 'TAIlored',
      title: t.meta.title,
      description: t.meta.description,
      locale: localeConfig(locale).openGraph,
      images: [{ url: `/api/og?l=${locale}`, width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', title: t.meta.title, description: t.meta.description },
    appleWebApp: { capable: true, title: 'TAIlored', statusBarStyle: 'default' },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf7f0' },
    { media: '(prefers-color-scheme: dark)', color: '#0d1621' },
  ],
};

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={localeConfig(locale).dir} className={`${newsreader.variable} ${workSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies easy mode before the first paint (see lib/simple.ts). */}
        <script dangerouslySetInnerHTML={{ __html: SIMPLE_BOOT_SCRIPT }} />
      </head>
      <body>
        <I18nProvider locale={locale} dict={getDict(locale)}>
          {children}
        </I18nProvider>
        <Analytics />
      </body>
    </html>
  );
}
