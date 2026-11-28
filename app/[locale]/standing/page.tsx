import type { Metadata } from 'next';
import { isLocale } from '@/lib/domain';
import { getDict } from '@/lib/i18n';
import { Standing } from './Standing';

export async function generateMetadata({ params }: PageProps<'/[locale]/standing'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDict(locale).standing.eyebrow } : {};
}

export default function StandingPage() {
  return <Standing />;
}
