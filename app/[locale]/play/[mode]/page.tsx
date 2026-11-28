import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MODES, isLocale, type Mode } from '@/lib/domain';
import { getDict } from '@/lib/i18n';
import { Game } from './Game';

export function generateStaticParams() {
  return MODES.map((mode) => ({ mode }));
}

export async function generateMetadata({ params }: PageProps<'/[locale]/play/[mode]'>): Promise<Metadata> {
  const { locale, mode } = await params;
  if (!isLocale(locale) || !MODES.includes(mode as Mode)) return {};
  return { title: getDict(locale).landing.modes[mode as Mode].name, robots: { index: false } };
}

export default async function GamePage({ params }: PageProps<'/[locale]/play/[mode]'>) {
  const { mode } = await params;
  if (!MODES.includes(mode as Mode)) notFound();
  return <Game mode={mode as Mode} />;
}
