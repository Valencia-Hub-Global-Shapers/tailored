import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/domain';
import { fmt, getDict } from '@/lib/i18n';

export const runtime = 'nodejs';

const C = {
  paper: '#faf7f0',
  ink: '#1b1a17',
  soft: '#46433d',
  muted: '#6b6559',
  line: '#e4ddce',
  blue: '#054985',
  deep: '#04365f',
  accent: '#d6521d',
  gold: '#e3b23c',
};

let fontsPromise: Promise<{ name: string; data: Buffer; weight: 400 | 500 | 600; style: 'normal' | 'italic' }[]> | null = null;

function fonts() {
  if (!fontsPromise) {
    const dir = path.join(process.cwd(), 'lib/og/fonts');
    const load = (f: string) => readFile(path.join(dir, f));
    fontsPromise = Promise.all([
      load('newsreader-latin-500-normal.woff'),
      load('newsreader-latin-400-italic.woff'),
      load('work-sans-latin-400-normal.woff'),
      load('work-sans-latin-600-normal.woff'),
    ]).then(([serif, serifItalic, sans, sansBold]) => [
      { name: 'Newsreader', data: serif, weight: 400, style: 'normal' },
      { name: 'Newsreader', data: serif, weight: 500, style: 'normal' },
      { name: 'Newsreader', data: serifItalic, weight: 400, style: 'italic' },
      { name: 'Work Sans', data: sans, weight: 400, style: 'normal' },
      { name: 'Work Sans', data: sansBold, weight: 600, style: 'normal' },
    ]);
  }
  return fontsPromise;
}

function Wordmark({ size, onDark = false }: { size: number; onDark?: boolean }) {
  return (
    <div style={{ display: 'flex', fontFamily: 'Newsreader', fontSize: size, color: onDark ? '#fff' : C.ink, letterSpacing: -1 }}>
      T<span style={{ color: onDark ? C.gold : C.accent }}>AI</span>lored
    </div>
  );
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const l = url.searchParams.get('l') ?? DEFAULT_LOCALE;
  const locale: Locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const t = getDict(locale);
  const mode = url.searchParams.get('m');
  const story = url.searchParams.get('f') === 'story';
  const score = Math.max(0, Math.min(999, Number(url.searchParams.get('s')) || 0));
  const total = Math.max(0, Math.min(99, Number(url.searchParams.get('t')) || 0));
  const grid = (url.searchParams.get('g') ?? '').replace(/[^01]/g, '').slice(0, 12);
  const issue = Number(url.searchParams.get('i')) || null;

  const width = story ? 1080 : 1200;
  const height = story ? 1920 : 630;
  const pad = story ? 96 : 72;

  let eyebrow = t.landing.facts;
  let big: React.ReactNode;
  let sub = t.share.tagline;

  if (mode === 'streak') {
    eyebrow = t.landing.modes.streak.name;
    big = <span style={{ fontSize: story ? 400 : 210, lineHeight: 0.9, color: C.ink }}>{score}</span>;
    sub = fmt(t.share.streak, { n: score });
  } else if (mode === 'daily' || mode === 'train') {
    eyebrow = mode === 'daily' && issue
      ? `${t.landing.modes.daily.name} · ${fmt(t.play.issue, { n: issue })}`
      : t.landing.modes.train.name;
    big = (
      <div style={{ display: 'flex', alignItems: 'baseline' }}>
        <span style={{ fontSize: story ? 380 : 230, lineHeight: 0.9, color: C.ink }}>{score}</span>
        <span style={{ fontSize: story ? 120 : 80, color: C.muted, marginLeft: 16 }}>/{total}</span>
      </div>
    );
  } else {
    big = (
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: story ? 120 : 88, lineHeight: 1, letterSpacing: -2, color: C.ink }}>
        <span>{t.landing.title1}</span>
        <span style={{ fontFamily: 'Newsreader', fontStyle: 'italic', fontWeight: 400, color: C.accent }}>{t.landing.title2}</span>
      </div>
    );
    sub = t.landing.title3;
  }

  const squares = grid.split('').map((c, i) => (
    <div
      key={i}
      style={{
        width: story ? 96 : 56, height: story ? 96 : 56, borderRadius: 6, marginRight: story ? 16 : 12,
        background: c === '1' ? C.blue : C.accent,
      }}
    />
  ));

  return new ImageResponse(
    (
      <div
        style={{
          width, height, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
          background: C.paper, padding: pad, fontFamily: 'Work Sans', color: C.soft,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Wordmark size={story ? 80 : 56} />
          <div style={{ display: 'flex', fontSize: story ? 26 : 20, letterSpacing: 4, textTransform: 'uppercase', color: C.blue, fontWeight: 600 }}>
            {eyebrow}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', fontFamily: 'Newsreader' }}>
          {big}
          {squares.length > 0 && <div style={{ display: 'flex', marginTop: story ? 56 : 28 }}>{squares}</div>}
          <div style={{ display: 'flex', marginTop: story ? 56 : 28, fontFamily: 'Newsreader', fontSize: story ? 58 : 38, lineHeight: 1.15, color: C.ink, maxWidth: story ? 880 : 980 }}>
            {sub}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: `2px solid ${C.ink}`, paddingTop: story ? 32 : 22, fontSize: story ? 26 : 20, letterSpacing: 3, textTransform: 'uppercase', color: C.muted }}>
          <span>{t.footer.project}</span>
          <span style={{ color: C.accent, fontWeight: 600 }}>{t.nav.play} →</span>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: await fonts(),
      headers: { 'cache-control': 'public, max-age=86400, immutable' },
    },
  );
}
