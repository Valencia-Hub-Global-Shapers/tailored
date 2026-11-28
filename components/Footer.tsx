import Link from 'next/link';
import type { Locale } from '@/lib/domain';
import type { Dict } from '@/lib/i18n/en';
import { Wordmark } from './Wordmark';
import { WithHubLink } from './HubLink';
import { hubUrl } from '@/lib/site';

export function Footer({ locale, t }: { locale: Locale; t: Dict }) {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Wordmark href={`/${locale}`} />
            <p style={{ marginTop: 12, maxWidth: '30rem' }}><WithHubLink text={t.footer.project} locale={locale} /></p>
            <div className="footer-brand">
              <a href={hubUrl(locale)} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/gs-logo-white.png" alt="Global Shapers Community Valencia" />
              </a>
            </div>
          </div>
          <div className="footer-links">
            <Link href={`/${locale}/play`}>{t.nav.play}</Link>
            <Link href={`/${locale}/standing`}>{t.nav.boards}</Link>
            <Link href={`/${locale}#science`}>{t.nav.science}</Link>
            <Link href={`/${locale}/privacy`}>{t.footer.privacy}</Link>
            <a href="https://aiwareness.vercel.app" target="_blank" rel="noreferrer">{t.footer.aiwareness}</a>
            <a href={hubUrl(locale)} target="_blank" rel="noreferrer">Global Shapers Valencia</a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>{t.footer.gs}</span>
          <span>{t.footer.rights}</span>
        </div>
      </div>
    </footer>
  );
}
