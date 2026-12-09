import Link from 'next/link';
import type { Locale } from '@/lib/domain';
import type { Dict } from '@/lib/i18n/en';
import { hubUrl } from '@/lib/site';
import { WithHubLink } from './HubLink';
import { Wordmark } from './Wordmark';

export function Footer({ locale, t }: { locale: Locale; t: Dict }) {
  return (
    <footer className="site-footer">
      <div className="wrap footer-main">
        <div className="footer-id">
          <Wordmark href={`/${locale}`} />
          <p><WithHubLink text={t.footer.project} locale={locale} /></p>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link href={`/${locale}/play`}>{t.nav.play}</Link>
          <Link href={`/${locale}/standing`}>{t.nav.boards}</Link>
          <Link href={`/${locale}/guide`}>{t.nav.guide}</Link>
          <Link href={`/${locale}#science`}>{t.nav.science}</Link>
          <Link href={`/${locale}/privacy`}>{t.footer.privacy}</Link>
          <a href="https://aiwareness.vercel.app" target="_blank" rel="noreferrer">{t.footer.aiwareness}</a>
        </nav>
        <a className="footer-logo" href={hubUrl(locale)} target="_blank" rel="noreferrer" aria-label="Global Shapers Valencia">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/gs-logo-white.png" alt="Global Shapers Community Valencia" />
        </a>
      </div>
      <div className="wrap footer-bottom">
        <span>{t.footer.gs}</span>
        <a href="https://compactif.ai" target="_blank" rel="noreferrer">{t.footer.ai}</a>
        <span>{t.footer.rights}</span>
      </div>
    </footer>
  );
}
