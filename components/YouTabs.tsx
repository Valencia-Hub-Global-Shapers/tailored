'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/client/I18n';

/** Switch between the two views of the "You" section: personal record and standing. */
export function YouTabs({ active }: { active: 'record' | 'standing' }) {
  const { locale, t } = useI18n();
  const tabs = [
    { id: 'record', href: `/${locale}/me`, label: t.me.tabs.record },
    { id: 'standing', href: `/${locale}/standing`, label: t.me.tabs.standing },
  ] as const;
  return (
    <nav className="you-tabs" aria-label={t.nav.me}>
      {tabs.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={tab.id === active ? 'page' : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
